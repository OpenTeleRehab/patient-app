import { Stack } from 'expo-router';

import { routes } from '@/navigation/routes';
import { useAppSelector } from '@/store/hooks';
import { selectIsTermsAcceptanceRequired } from '@/store/session-slice';

export default function AuthLayout() {
  // A login that's waiting for the latest terms and privacy policy can only reach the terms screens
  const isTermsAcceptanceRequired = useAppSelector(selectIsTermsAcceptanceRequired);

  return (
    <Stack screenOptions={{ headerShown: false, gestureEnabled: false }}>
      <Stack.Protected guard={!isTermsAcceptanceRequired} redirectTo={routes.termsOfService}>
        <Stack.Screen name="register" />
        <Stack.Screen name="login" />
        <Stack.Screen name="verify-phone" />
        <Stack.Screen name="setup-pin" />
        <Stack.Screen name="forgot-password" />
      </Stack.Protected>

      <Stack.Screen name="terms-of-service" />
      <Stack.Screen name="terms-of-service-detail" />
      <Stack.Screen name="privacy-policy-detail" />
    </Stack>
  );
}
