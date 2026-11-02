import { Stack } from 'expo-router';
import { useTranslation } from 'react-i18next';

// The screens draw their own header; these titles reach screen readers and iOS's back menu
export default function InterviewsLayout() {
  const { t } = useTranslation();

  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Screen name="index" options={{ title: t('phc.interview_list') }} />
      <Stack.Screen name="new" options={{ title: t('phc.interview') }} />
      <Stack.Screen name="history/[questionnaireId]" options={{ title: t('phc.interview_history_list') }} />
      <Stack.Screen name="detail" options={{ title: t('phc.interview_detail') }} />
    </Stack>
  );
}
