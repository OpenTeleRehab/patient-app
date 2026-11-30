import { useAppDispatch } from '@/store/hooks';
import { loadingFinished, loadingStarted } from '@/store/loading-slice';

// API endpoints don't need this: pass `extraOptions: { showLoading: true }` instead
export function useLoading() {
  const dispatch = useAppDispatch();

  const track = async <T>(work: Promise<T>): Promise<T> => {
    dispatch(loadingStarted());
    try {
      return await work;
    } finally {
      dispatch(loadingFinished());
    }
  };

  return { track };
}
