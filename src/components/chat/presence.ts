import type { ChatUserStatus } from '@/types/chat';

export type ContactPresence = 'online' | 'offline';

// 4.6:1 on white, so it also serves as the colour of the status text
export const ONLINE_COLOR = '#228739';

// Unknown (undefined) while the device is offline or the chat server is down: presence isn't updated then, and
// showing everyone as offline would tell a patient their therapist is away when we simply don't know
export function contactPresence(status: ChatUserStatus, isKnown: boolean): ContactPresence | undefined {
  if (!isKnown) return undefined;

  return status === 'online' ? 'online' : 'offline';
}

// Not common.offline: that's the connection banner's sentence ("You are working offline!")
export function presenceLabelKey(presence: ContactPresence) {
  return presence === 'online' ? 'chat_message.online' : 'chat_message.offline';
}
