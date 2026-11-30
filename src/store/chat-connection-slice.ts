import { createSlice, type PayloadAction } from '@reduxjs/toolkit';

import type { ChatAuth } from '@/chat/rocketchat-api';

// The chat connection of this session (`chatSocket`). Not persisted: the login token stays in memory, and
// flags saved mid-request would be wrong after a restart.
type ChatConnectionState = {
  // Set by the socket's login reply, cleared whenever the socket (re)connects: until then nothing can be sent
  auth: ChatAuth | null;
  isConnected: boolean;
  // The chat server can't be reached or refused the login, while the device is online
  isServerDown: boolean;
  // Retry was pressed after the server was down: still shown as down (the notice stays, with the button loading)
  // until the chat logs in or the server is found down again, and for at least a moment (`retryChatConnection`)
  isRetrying: boolean;
  isLoadingRooms: boolean;
  loadingEarlierRoomId: string | null;
  // With the app in the foreground, this room's new messages are read as they arrive
  activeRoomId: string | null;
};

const initialState: ChatConnectionState = {
  auth: null,
  isConnected: false,
  isServerDown: false,
  isRetrying: false,
  isLoadingRooms: false,
  loadingEarlierRoomId: null,
  activeRoomId: null,
};

export const chatConnectionSlice = createSlice({
  name: 'chatConnection',
  initialState,
  reducers: {
    chatConnectionChanged(
      state,
      action: PayloadAction<Partial<Pick<ChatConnectionState, 'auth' | 'isConnected' | 'isServerDown'>>>,
    ) {
      Object.assign(state, action.payload);
    },
    chatRetryChanged(state, action: PayloadAction<boolean>) {
      state.isRetrying = action.payload;
    },
    roomsLoading(state, action: PayloadAction<boolean>) {
      state.isLoadingRooms = action.payload;
    },
    loadingEarlierChanged(state, action: PayloadAction<string | null>) {
      state.loadingEarlierRoomId = action.payload;
    },
    activeRoomChanged(state, action: PayloadAction<string | null>) {
      state.activeRoomId = action.payload;
    },
  },
  selectors: {
    selectChatAuth: (state) => state.auth,
    selectIsChatConnected: (state) => state.isConnected,
    selectIsChatServerDown: (state) => state.isServerDown || state.isRetrying,
    selectIsRetryingChat: (state) => state.isRetrying,
    selectIsLoadingChatRooms: (state) => state.isLoadingRooms,
    selectLoadingEarlierRoomId: (state) => state.loadingEarlierRoomId,
    selectActiveChatRoomId: (state) => state.activeRoomId,
  },
});

export const { chatConnectionChanged, chatRetryChanged, roomsLoading, loadingEarlierChanged, activeRoomChanged } =
  chatConnectionSlice.actions;
export const {
  selectChatAuth,
  selectIsChatConnected,
  selectIsChatServerDown,
  selectIsRetryingChat,
  selectIsLoadingChatRooms,
  selectLoadingEarlierRoomId,
  selectActiveChatRoomId,
} = chatConnectionSlice.selectors;
