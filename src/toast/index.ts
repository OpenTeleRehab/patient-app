export type ToastType = 'success' | 'error' | 'info';

type ToastOptions = {
  // ms
  duration?: number;
};

export type Toast = {
  id: number;
  message: string;
  type: ToastType;
  duration: number;
};

type ToastListener = (toast: Toast) => void;

const DEFAULT_DURATION = 3000;

// The newest host shows the toasts: one inside a full-screen modal (the media viewer) takes over from the app's,
// which is hidden under it, until it unmounts
const listeners: ToastListener[] = [];
let nextId = 1;

const show = (message: string, type: ToastType, { duration = DEFAULT_DURATION }: ToastOptions = {}) => {
  listeners.at(-1)?.({ id: nextId++, message, type, duration });
};

export const toast = {
  success: (message: string, options?: ToastOptions) => show(message, 'success', options),
  error: (message: string, options?: ToastOptions) => show(message, 'error', options),
  info: (message: string, options?: ToastOptions) => show(message, 'info', options),
};

export function subscribeToToasts(listener: ToastListener) {
  listeners.push(listener);

  return () => {
    const index = listeners.lastIndexOf(listener);

    if (index >= 0) {
      listeners.splice(index, 1);
    }
  };
}
