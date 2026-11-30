import type { ChatRoom } from '@/types/chat';

// Newest conversation first; rooms without messages after them, in the order they came (the sort is stable)
export function byLastMessage<T extends Pick<ChatRoom, 'lastMessage'>>(rooms: readonly T[]): T[] {
  return [...rooms].sort((a, b) => (b.lastMessage?.createdAt ?? 0) - (a.lastMessage?.createdAt ?? 0));
}
