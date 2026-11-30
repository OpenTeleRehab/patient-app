import { Keyboard } from 'react-native';

import i18n from '@/i18n';

export type ConfirmOptions = {
  title: string;
  message?: string;
  // `cancelText: null` shows the confirm button only
  confirmText?: string;
  cancelText?: string | null;
  // Material icon name; defaults to the variant's icon
  icon?: string;
  variant?: 'error' | 'success' | 'info';
  destructive?: boolean;
  // false: the backdrop and Android back button don't answer "no"
  dismissible?: boolean;
};

export type ConfirmRequest = ConfirmOptions & {
  id: number;
  resolve: (confirmed: boolean) => void;
};

type ConfirmListener = (request: ConfirmRequest) => void;

let listener: ConfirmListener | null = null;
let nextId = 1;

export function confirm(options: ConfirmOptions): Promise<boolean> {
  // The dialog fades in while the keyboard slides down: it's centred on the whole screen, so it doesn't move
  Keyboard.dismiss();

  return new Promise((resolve) => {
    if (!listener) {
      // Host not mounted: treat it as cancelled rather than hang
      resolve(false);
      return;
    }

    listener({ ...options, id: nextId++, resolve });
  });
}

type AlertOptions = Omit<ConfirmOptions, 'cancelText' | 'destructive'>;

export async function alert({ confirmText, dismissible = false, ...options }: AlertOptions): Promise<void> {
  await confirm({ ...options, confirmText: confirmText ?? i18n.t('common.ok'), cancelText: null, dismissible });
}

export function subscribeToConfirms(newListener: ConfirmListener) {
  listener = newListener;

  return () => {
    if (listener === newListener) {
      listener = null;
    }
  };
}
