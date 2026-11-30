import { createSlice, type PayloadAction } from '@reduxjs/toolkit';

// Not persisted
type IndicatorState = {
  hasAppointment: boolean;
  hasTransfer: boolean;
};

const initialState: IndicatorState = {
  hasAppointment: false,
  hasTransfer: false,
};

export const indicatorSlice = createSlice({
  name: 'indicator',
  initialState,
  reducers: {
    indicatorsChanged(state, action: PayloadAction<Partial<IndicatorState>>) {
      Object.assign(state, action.payload);
    },
  },
  selectors: {
    selectHasAppointment: (state) => state.hasAppointment,
  },
});

export const { indicatorsChanged } = indicatorSlice.actions;
export const { selectHasAppointment } = indicatorSlice.selectors;
