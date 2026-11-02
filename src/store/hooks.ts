import { useDispatch, useSelector, useStore } from 'react-redux';

import type { AppDispatch, AppStore, RootState } from '@/store';

export const useAppDispatch = useDispatch.withTypes<AppDispatch>();
export const useAppSelector = useSelector.withTypes<RootState>();
// For state read after an await (a handler's closure holds the render's values, and the screen may be gone)
export const useAppStore = useStore.withTypes<AppStore>();
