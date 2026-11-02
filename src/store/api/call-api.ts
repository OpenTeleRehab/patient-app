import type { RootState } from '@/store';
import { api } from '@/store/api';
import { selectIsHealthWorker } from '@/store/session-slice';

// The Twilio access token for a call's room (the caller's chat user id). The answer is `{ success, token }`, without
// `data`. Health workers ask the therapist API (`patient` target switches to it), patients the patient API.
export const callApi = api.injectEndpoints({
  endpoints: (build) => ({
    getCallAccessToken: build.mutation<string, string>({
      queryFn: async (roomId, { getState }, _extraOptions, baseQuery) => {
        const path = selectIsHealthWorker(getState() as RootState) ? '/therapist' : '/patient';
        const result = await baseQuery({ url: `${path}/get-call-access-token`, params: { room_id: roomId } });

        if (result.error) {
          return { error: result.error };
        }

        const token = (result.data as { token?: string } | undefined)?.token;

        return token
          ? { data: token }
          : { error: { kind: 'rejected', status: 'REJECTED', message: 'No call access token' } };
      },
    }),
  }),
});
