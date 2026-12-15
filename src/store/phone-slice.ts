import { createSlice, type PayloadAction } from '@reduxjs/toolkit';

import { accountDeleted } from '@/store/account-slice';
import type { PhoneLookup } from '@/types/phone';

// Saved only when the registration completes (until then the lookup waits in `register`), so an abandoned
// registration can't move the account to another server. Persisted so the URLs survive restarts.
type PhoneState = {
  patientApiUrl: string | null;
  therapistApiUrl: string | null;
  adminApiUrl: string | null;
  chatApiUrl: string | null;
  chatWebsocketUrl: string | null;
  phoneNumber: string | null;
  clinicId: number | null;
  organization: string | null;
};

const initialState: PhoneState = {
  patientApiUrl: null,
  therapistApiUrl: null,
  adminApiUrl: null,
  chatApiUrl: null,
  chatWebsocketUrl: null,
  phoneNumber: null,
  clinicId: null,
  organization: null,
};

export const phoneSlice = createSlice({
  name: 'phone',
  initialState,
  reducers: {
    phoneLookupSaved(state, { payload }: PayloadAction<PhoneLookup>) {
      state.patientApiUrl = payload.patient_api_url;
      state.therapistApiUrl = payload.therapist_api_url;
      state.adminApiUrl = payload.admin_api_url;
      state.chatApiUrl = payload.chat_api_url;
      state.chatWebsocketUrl = payload.chat_websocket_url;
      state.phoneNumber = payload.phone;
      state.clinicId = payload.clinic_id;
      state.organization = payload.sub_domain;
    },
  },
  extraReducers: (builder) => {
    builder.addCase(accountDeleted, () => initialState);
  },
  selectors: {
    selectPhone: (state) => state,
  },
});

export const { phoneLookupSaved } = phoneSlice.actions;
export const { selectPhone } = phoneSlice.selectors;
