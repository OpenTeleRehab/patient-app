import { Stack } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { useSession } from '@/session/use-session';

// Titles are translated, with the key each screen's own header uses: the screens draw their header (`HeaderBar`), but
// these still reach screen readers and iOS's back button menu
export default function MainLayout() {
  const { t } = useTranslation();
  const { isPatient, isHealthWorker } = useSession();

  return (
    <Stack screenOptions={{ headerBackButtonDisplayMode: 'minimal' }}>
      <Stack.Screen name="(tabs)" options={{ headerShown: false }} />

      <Stack.Protected guard={isPatient}>
        <Stack.Screen name="activities/exercise/[id]" options={{ title: t('tab.activities') }} />
        <Stack.Screen name="activities/complete-exercise/[id]" options={{ title: t('tab.activities') }} />
        <Stack.Screen name="activities/material/[id]" options={{ title: t('tab.activities') }} />
        <Stack.Screen name="activities/questionnaire/[id]" options={{ title: t('tab.activities') }} />
        <Stack.Screen name="activities/goal/[id]" options={{ title: t('tab.activities') }} />
        <Stack.Screen dangerouslySingular name="appointments/[id]" options={{ title: t('appointment') }} />
        <Stack.Screen name="appointments/request" options={{ title: t('appointment.request_appointment') }} />
      </Stack.Protected>

      <Stack.Protected guard={isHealthWorker}>
        <Stack.Screen name="patients/new" options={{ title: t('phc.patient.create') }} />
        <Stack.Screen name="patients/[patientId]/index" options={{ title: t('phc.patient.detail') }} />
        <Stack.Screen name="patients/[patientId]/edit" options={{ title: t('phc.patient.edit') }} />
        <Stack.Screen name="patients/[patientId]/referral" options={{ title: t('phc.patient.referral') }} />
        <Stack.Screen name="patients/[patientId]/transfer" options={{ title: t('phc.patient.transfer') }} />
        <Stack.Screen name="patients/[patientId]/interviews" options={{ headerShown: false }} />
        <Stack.Screen name="phc-appointments/form" options={{ title: t('phc.appointment.create') }} />
      </Stack.Protected>

      <Stack.Screen dangerouslySingular name="chat/[roomId]" options={{ title: t('tab.messages') }} />
      <Stack.Screen name="profile/index" options={{ title: t('preferences') }} />
      <Stack.Screen name="profile/edit" options={{ title: t('edit.profile.title') }} />
      <Stack.Screen name="profile/change-password" options={{ title: t('password.change') }} />
      <Stack.Screen name="profile/confirm-pin" options={{ title: t('pin.confirmation') }} />
      <Stack.Screen name="profile/change-pin" options={{ title: t('pin.change') }} />
      <Stack.Screen name="achievements" options={{ title: t('common.achievement') }} />
      <Stack.Screen name="faq" options={{ title: t('menu.faq') }} />
      <Stack.Screen name="terms-and-conditions" options={{ title: t('menu.tc') }} />
      <Stack.Screen name="privacy-policy" options={{ title: t('menu.privacy') }} />
      <Stack.Screen name="about" options={{ title: t('menu.about.app') }} />
      <Stack.Screen name="help" options={{ title: t('menu.help') }} />
    </Stack>
  );
}
