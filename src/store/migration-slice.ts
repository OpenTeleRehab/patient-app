import { createSlice, type PayloadAction } from '@reduxjs/toolkit';

type MigrationState = {
  // Last legacy migration step that ran (`src/migration/migrate-legacy-data.ts`), so each step runs once
  legacyVersion: number;
};

const initialState: MigrationState = {
  legacyVersion: 0,
};

export const migrationSlice = createSlice({
  name: 'migration',
  initialState,
  reducers: {
    legacyMigrationCompleted(state, action: PayloadAction<number>) {
      state.legacyVersion = action.payload;
    },
  },
  selectors: {
    selectLegacyMigrationVersion: (state) => state.legacyVersion,
  },
});

export const { legacyMigrationCompleted } = migrationSlice.actions;
export const { selectLegacyMigrationVersion } = migrationSlice.selectors;
