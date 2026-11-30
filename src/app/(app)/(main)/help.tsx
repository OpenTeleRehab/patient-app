import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { HelpContacts } from '@/components/help-contacts';
import { MainScreen } from '@/components/main-screen';
import { useSession } from '@/session/use-session';

export default function HelpScreen() {
  const { t } = useTranslation();
  const { session } = useSession();

  return (
    <MainScreen centered title={t('menu.help')} onBack={() => router.back()}>
      <HelpContacts userType={session?.userType} />
    </MainScreen>
  );
}
