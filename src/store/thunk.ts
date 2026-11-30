import { createAsyncThunk } from '@reduxjs/toolkit';

import type { AppDispatch, RootState } from '@/store';
import type { ApiError } from '@/store/api/base-query';

// Import types only from '@/store' to avoid import cycles
export const createAppAsyncThunk = createAsyncThunk.withTypes<{
  state: RootState;
  dispatch: AppDispatch;
}>();

// Thunks that fail on an API call reject with its `ApiError` (`await dispatch(thunk()).unwrap()` throws it): an
// error thrown in a thunk reaches `.unwrap()` only as a plain copy (Redux Toolkit serializes it), losing its class
// and fields. Other errors (bugs, secure storage failing) are rethrown as they are.
export type RejectsWithApiError = { rejectValue: ApiError };
