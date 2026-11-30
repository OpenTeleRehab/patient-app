import { type ChatAuth, chatLogin } from '@/chat/rocketchat-api';
import { CHAT_USER_STATUSES, type ChatUserStatus, type RocketChatMessage } from '@/types/chat';

const HISTORY_PAGE_SIZE = 50;

const MAX_RECONNECT_DELAY = 30_000;

// A method unanswered this long: the connection is taken as dead (it can look open for minutes after the network
// dropped) and replaced, and the call fails so its caller isn't left waiting
const CALL_TIMEOUT = 20_000;

const PING_TIMEOUT = 5_000;

type Credentials = {
  websocketUrl: string;
  apiUrl: string;
  // The profile's `identity` and `chat_password`
  username: string;
  password: string;
};

type ChatSocketHandlers = {
  onStatus: (update: { auth?: ChatAuth | null; isConnected?: boolean; isServerDown?: boolean }) => void;
  onMessage: (message: RocketChatMessage) => void;
  onPresence: (userId: string, status: ChatUserStatus) => void;
};

type DdpMessage = {
  msg?: string;
  id?: string;
  result?: unknown;
  error?: { reason?: string; error?: string };
  collection?: string;
  fields?: { args?: unknown[] };
};

type PendingCall = { resolve: (result: unknown) => void; reject: (error: Error) => void };

class ChatSocket {
  private credentials: Credentials | null = null;
  private handlers: ChatSocketHandlers | null = null;
  private socket: WebSocket | null = null;
  private auth: ChatAuth | null = null;
  private hasLoggedIn = false;
  private isRefused = false;
  private reconnectAttempts = 0;
  private reconnectTimer: ReturnType<typeof setTimeout> | undefined;
  private pingId: string | undefined;
  private pingTimer: ReturnType<typeof setTimeout> | undefined;
  private nextId = 0;
  private calls = new Map<string, PendingCall>();
  // History requests in flight: messages streamed into their room meanwhile (`liveIds`) are newer than the reply
  private historyRequests = new Map<string, { rid: string; liveIds: Set<string> }>();

  // Logged in on an open socket: methods can be called (before the login reply the server answers "Invalid user")
  get isReady() {
    return this.socket?.readyState === WebSocket.OPEN && this.auth !== null;
  }

  start(credentials: Credentials, handlers: ChatSocketHandlers) {
    this.stop();
    this.credentials = credentials;
    this.handlers = handlers;
    this.reconnectAttempts = 0;
    this.connect();
  }

  stop() {
    clearTimeout(this.reconnectTimer);
    this.reconnectTimer = undefined;
    clearTimeout(this.pingTimer);
    this.pingId = undefined;
    const socket = this.socket;

    this.socket = null;
    this.auth = null;
    this.isRefused = false;
    this.failCalls();
    socket?.close();
    this.handlers?.onStatus({ auth: null, isConnected: false });
    this.credentials = null;
    this.handlers = null;
  }

  // A refused login (a deactivated account, say) isn't retried by itself, as Rocket.Chat blocks an address after
  // repeated failures. Once the user is back in the app, the account may be active again.
  retryAfterRefusal() {
    if (this.isRefused) {
      this.reconnect({ force: true });
    }
  }

  // The network came back: a closed connection reconnects now (skipping the backoff); one that still looks open is
  // pinged, and replaced only if the server doesn't answer, since it may have died during the outage. A healthy one
  // is kept, so a brief "no internet" from NetInfo doesn't throw away a working login.
  checkAlive() {
    const socket = this.socket;

    if (!this.credentials) {
      return;
    }

    if (socket?.readyState !== WebSocket.OPEN) {
      this.reconnect();
      return;
    }

    if (this.pingId) {
      return;
    }

    const id = this.newId();

    this.pingId = id;
    this.pingTimer = setTimeout(() => {
      this.pingId = undefined;
      if (socket === this.socket) {
        this.reconnect({ force: true });
      }
    }, PING_TIMEOUT);

    this.send(socket, { msg: 'ping', id });
  }

  // Retry after "server down" passes `force`: a new socket even if this one looks open
  reconnect({ force = false } = {}) {
    if (!this.credentials) {
      return;
    }

    this.reconnectAttempts = 0;
    if (!force && this.socket?.readyState === WebSocket.OPEN) {
      return;
    }

    // Failures while offline say nothing about the server; the next attempt decides
    this.handlers?.onStatus({ isServerDown: false });
    if (!force && this.socket?.readyState === WebSocket.CONNECTING) {
      return;
    }

    clearTimeout(this.reconnectTimer);
    this.reconnectTimer = undefined;
    const previous = this.socket;

    this.connect();
    // Closed after `connect` replaced it, so its close handler is ignored
    previous?.close();
  }

  // `before` (ms): the page older than that, for "load earlier"; omitted, the newest page
  async loadHistory(rid: string, before?: number) {
    const id = this.newId();
    const request = { rid, liveIds: new Set<string>() };

    this.historyRequests.set(id, request);

    try {
      const result = (await this.call(
        'loadHistory',
        [rid, before !== undefined ? { $date: before } : null, HISTORY_PAGE_SIZE, { $date: Date.now() }],
        id,
      )) as { messages?: RocketChatMessage[] } | undefined;
      const messages = result?.messages ?? [];

      // A short page means there's nothing older
      return { messages, liveIds: [...request.liveIds], hasMore: messages.length >= HISTORY_PAGE_SIZE };
    } finally {
      this.historyRequests.delete(id);
    }
  }

  sendMessage(message: { _id: string; rid: string; msg: string }) {
    return this.call('sendMessage', [message]);
  }

  // A call's status lives in its message, edited as the call goes on (accepted, missed, ended, busy)
  updateMessage(message: { _id: string; rid: string; msg: string }) {
    return this.call('updateMessage', [message]);
  }

  private newId() {
    this.nextId += 1;
    return `app-${this.nextId}`;
  }

  private send(socket: WebSocket, message: object) {
    socket.send(JSON.stringify(message));
  }

  private call(method: string, params: unknown[], id = this.newId()) {
    const socket = this.socket;

    if (!socket || !this.isReady) {
      return Promise.reject(new Error('Chat is not connected'));
    }

    return new Promise<unknown>((resolve, reject) => {
      const timer = setTimeout(() => {
        if (this.calls.delete(id)) {
          reject(new Error('Chat method timed out'));
          if (socket === this.socket) {
            this.reconnect({ force: true });
          }
        }
      }, CALL_TIMEOUT);

      this.calls.set(id, {
        resolve: (result) => {
          clearTimeout(timer);
          resolve(result);
        },
        reject: (error) => {
          clearTimeout(timer);
          reject(error);
        },
      });

      this.send(socket, { msg: 'method', method, id, params });
    });
  }

  // Requests sent on a closed socket will never be answered
  private failCalls() {
    this.calls.forEach(({ reject }) => reject(new Error('Chat connection closed')));
    this.calls.clear();
  }

  private connect() {
    const credentials = this.credentials;

    if (!credentials) {
      return;
    }

    // Calls made on the previous connection will never be answered (its close is ignored once replaced), nor will
    // its liveness ping
    this.failCalls();
    clearTimeout(this.pingTimer);
    this.pingId = undefined;
    const socket = new WebSocket(credentials.websocketUrl);

    this.socket = socket;
    // A new socket is logged out until its login reply: sending before it fails
    this.auth = null;
    this.hasLoggedIn = false;
    this.isRefused = false;
    this.handlers?.onStatus({ auth: null });

    // The backoff is reset only by a login (`handleLogin`): a socket that opens but can't log in (REST login
    // unreachable) closes again, and resetting here made it reconnect and log in again with no pause
    socket.onopen = () => {
      this.send(socket, { msg: 'connect', version: '1', support: ['1'] });
    };

    // A socket replaced by a reconnect, or stopped, may still deliver messages until its close completes
    socket.onmessage = (event) => {
      if (socket === this.socket) {
        this.handle(socket, JSON.parse(String(event.data)) as DdpMessage);
      }
    };

    socket.onclose = () => {
      if (socket !== this.socket) {
        return;
      }

      this.socket = null;
      this.auth = null;
      this.failCalls();
      // Closed before logging in, at least twice in a row: the server can't be reached (or can't log us in). The
      // first attempt after the network returns often fails while the connection settles.
      const isServerDown = !this.hasLoggedIn && this.reconnectAttempts > 0;

      this.handlers?.onStatus({ auth: null, isConnected: false, ...(isServerDown && { isServerDown }) });
      this.scheduleReconnect();
    };
  }

  private scheduleReconnect() {
    if (this.reconnectTimer || !this.credentials) {
      return;
    }

    const delay = Math.min(1000 * this.reconnectAttempts, MAX_RECONNECT_DELAY);

    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = undefined;
      this.reconnectAttempts += 1;
      this.connect();
    }, delay);
  }

  private login(socket: WebSocket, credentials: Credentials) {
    chatLogin(credentials.apiUrl, credentials.username, credentials.password).then((result) => {
      if (socket !== this.socket) {
        return;
      }

      if (!result.ok) {
        // Refused: the server is up but won't let us in. Unreachable: close, and the reconnect tries again.
        if (result.network) {
          socket.close();
        } else {
          this.isRefused = true;
          this.handlers?.onStatus({ isServerDown: true });
        }

        return;
      }

      this.send(socket, {
        msg: 'method',
        method: 'login',
        id: 'login',
        params: [{ resume: result.data.data.authToken }],
      });
    });
  }

  private handle(socket: WebSocket, message: DdpMessage) {
    const credentials = this.credentials;

    switch (message.msg) {
      case 'ping':
        this.send(socket, { msg: 'pong' });
        break;

      case 'pong':
        if (message.id && message.id === this.pingId) {
          clearTimeout(this.pingTimer);
          this.pingId = undefined;
        }

        break;

      case 'connected':
        this.handlers?.onStatus({ isConnected: true });
        if (credentials) {
          this.login(socket, credentials);
        }

        break;

      case 'result':
        if (message.id === 'login') {
          this.handleLogin(socket, message);
        } else if (message.id) {
          const call = this.calls.get(message.id);

          this.calls.delete(message.id);
          if (message.error) {
            call?.reject(new Error(message.error.reason ?? message.error.error ?? 'Chat method failed'));
          } else {
            call?.resolve(message.result);
          }
        }

        break;

      case 'changed':
        if (message.collection === 'stream-room-messages') {
          const roomMessage = message.fields?.args?.[0] as RocketChatMessage | undefined;

          if (roomMessage) {
            this.historyRequests.forEach((request) => {
              if (request.rid === roomMessage.rid) {
                request.liveIds.add(roomMessage._id);
              }
            });

            this.handlers?.onMessage(roomMessage);
          }
        } else if (message.collection === 'stream-notify-logged') {
          // [userId, username, status (0–3), ...]
          const [userId, , status] = (message.fields?.args?.[0] ?? []) as [string, string, number];

          if (userId) {
            this.handlers?.onPresence(userId, CHAT_USER_STATUSES[status] ?? 'offline');
          }
        }

        break;

      case 'removed':
        // Logged out by the server (e.g. the account was signed in elsewhere): don't log back in until asked
        if (message.collection === 'users') {
          this.socket = null;
          this.auth = null;
          this.isRefused = true;
          this.failCalls();
          socket.close();
          this.handlers?.onStatus({ auth: null, isConnected: false });
        }

        break;
    }
  }

  private handleLogin(socket: WebSocket, message: DdpMessage) {
    const result = message.result as { id: string; token: string } | undefined;

    if (message.error || !result) {
      this.isRefused = true;
      this.handlers?.onStatus({ isServerDown: true });
      return;
    }

    this.auth = { userId: result.id, token: result.token };
    this.hasLoggedIn = true;
    this.reconnectAttempts = 0;
    this.handlers?.onStatus({ auth: this.auth, isServerDown: false });
    this.send(socket, {
      msg: 'sub',
      id: this.newId(),
      name: 'stream-room-messages',
      params: ['__my_messages__', false],
    });

    this.send(socket, { msg: 'sub', id: this.newId(), name: 'stream-notify-logged', params: ['user-status', false] });
  }
}

export const chatSocket = new ChatSocket();
