import type { PropsWithChildren, ReactNode } from 'react';

import { HeaderBar } from '@/components/header-bar';
import { ScreenLayout } from '@/components/screen-layout';

type AuthScreenProps = PropsWithChildren<{
  title?: string;
  onBack?: () => void;
  banner?: ReactNode;
  centered?: boolean;
}>;

export function AuthScreen({ title, onBack, banner, centered, children }: AuthScreenProps) {
  return (
    <ScreenLayout centered={centered} header={banner ?? <HeaderBar title={title} onBack={onBack} />}>
      {children}
    </ScreenLayout>
  );
}
