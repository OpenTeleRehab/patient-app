import type { PropsWithChildren, ReactNode } from 'react';

import { type HeaderAction, HeaderBar } from '@/components/header-bar';
import { ScreenLayout } from '@/components/screen-layout';

type MainScreenProps = PropsWithChildren<{
  title?: string;
  onBack?: () => void;
  headerAction?: HeaderAction;
  headerRight?: ReactNode;
  centered?: boolean;
  footer?: ReactNode;
}>;

export function MainScreen({ title, onBack, headerAction, headerRight, centered, footer, children }: MainScreenProps) {
  return (
    <ScreenLayout
      centered={centered}
      footer={footer}
      header={<HeaderBar action={headerAction} right={headerRight} title={title} onBack={onBack} />}
    >
      {children}
    </ScreenLayout>
  );
}
