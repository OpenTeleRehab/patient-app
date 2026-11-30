import { createAction } from '@reduxjs/toolkit';

import type { RootState } from '@/store';

export type LegacyRestoredState = {
  [Slice in keyof RootState]?: Partial<RootState[Slice]>;
};

// Handled once at the root reducer (src/store/index.ts), not by a slice
export const legacyStateRestored = createAction<LegacyRestoredState>('migration/legacyStateRestored');
