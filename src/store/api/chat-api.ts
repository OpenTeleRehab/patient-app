import { api } from '@/store/api';
import type { ApiResponse } from '@/store/api/base-query';
import type { ChatContact } from '@/types/chat';

// Push notification for a chat message sent to a patient (the app isn't connected to the chat while closed)
type ChatPushNotification = {
  _id: string;
  rid: string;
  // The recipient's identity
  identity: string;
  // Sender's name
  title: string;
  // The message, or a translation key with `translatable` (attachments)
  body: string;
  translatable?: boolean;
};

// Background calls: no loading overlay, and a failure keeps the saved rooms
export const chatApi = api.injectEndpoints({
  endpoints: (build) => ({
    getChatPatients: build.query<ChatContact[], void>({
      query: () => '/patient/list-for-chatroom',
      transformResponse: (response: ApiResponse<ChatContact[]>) => response.data,
    }),
    getChatTherapists: build.query<ChatContact[], void>({
      query: () => '/chat/therapists',
      transformResponse: (response: ApiResponse<ChatContact[]>) => response.data,
    }),
    getChatPhcWorkers: build.query<ChatContact[], void>({
      query: () => '/chat/phc-workers',
      transformResponse: (response: ApiResponse<ChatContact[]>) => response.data,
    }),
    // Patient: their therapists and health workers, both from `/therapist/by-ids`
    getChatCareTeam: build.query<ChatContact[], number[]>({
      query: (ids) => ({ url: '/therapist/by-ids', params: { ids: JSON.stringify(ids) } }),
      transformResponse: (response: ApiResponse<ChatContact[]>) => response.data,
    }),
    // The backend takes it as a GET with query parameters
    sendChatPushNotification: build.mutation<void, ChatPushNotification>({
      query: ({ translatable, ...notification }) => ({
        url: '/push-notification',
        params: { ...notification, ...(translatable && { translatable: true }) },
      }),
    }),
  }),
});
