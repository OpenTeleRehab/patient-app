import { BottomSheetModalProvider } from '@gorhom/bottom-sheet';
import { ThemeProvider as RneuiThemeProvider } from '@rneui/themed';
import { DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StyleSheet } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { Provider } from 'react-redux';
import { PersistGate } from 'redux-persist/integration/react';

import '@/navigation/router-guard';
import '@/i18n';
import { CallManager } from '@/call/call-manager';
import { ChatConnection } from '@/chat/chat-connection';
import { AnimatedSplashOverlay, SplashView } from '@/components/animated-icon';
import { ConnectionBanner } from '@/components/connection-banner';
import { LoadingOverlay } from '@/components/loading-overlay';
import { ScreenCover } from '@/components/screen-cover';
import { SurveyHost } from '@/components/survey/survey-host';
import { VersionChecker } from '@/components/version-checker';
import { ConfirmDialogHost } from '@/confirm/confirm-dialog-host';
import { registerRneuiIconTypes, rneuiTheme } from '@/constants/rneui';
import { TranslationsGate } from '@/i18n/translations-gate';
import { LegacyMigrationGate } from '@/migration/legacy-migration-gate';
import { routes } from '@/navigation/routes';
import { ActivityReminders } from '@/notifications/activity-reminders-sync';
import { AppointmentReminders } from '@/notifications/appointment-reminders-sync';
import { FirebaseTokenRegistration } from '@/notifications/firebase-token-registration';
import { ForegroundPushes } from '@/notifications/foreground-pushes';
import { NotificationTaps } from '@/notifications/notification-taps';
import { NotificationPermissionRequest } from '@/permissions/notification-permission-request';
import { DeviceSecurityGate } from '@/security/device-security-gate';
import { useSession } from '@/session/use-session';
import { persistor, store } from '@/store';
import { selectAuthStartRoute } from '@/store/account-slice';
import { useAppSelector } from '@/store/hooks';
import { BackgroundSync } from '@/sync/background-sync';
import { ToastHost } from '@/toast/toast-host';

SplashScreen.preventAutoHideAsync();

registerRneuiIconTypes();

export { ErrorScreen as ErrorBoundary } from '@/errors/error-screen';

function RootNavigator() {
  const { session } = useSession();
  // Registered on this device recently: start on Login, otherwise on Register
  const authStartRoute = useAppSelector(selectAuthStartRoute);

  return (
    <Stack screenOptions={{ headerShown: false, animation: 'fade' }}>
      <Stack.Protected guard={!!session} redirectTo={authStartRoute === 'login' ? routes.login : routes.register}>
        <Stack.Screen name="(app)" />
      </Stack.Protected>

      <Stack.Protected guard={!session} redirectTo={routes.home}>
        <Stack.Screen name="(auth)" />
      </Stack.Protected>
    </Stack>
  );
}

export default function RootLayout() {
  return (
    <GestureHandlerRootView style={styles.root}>
      <Provider store={store}>
        <PersistGate loading={<SplashView />} persistor={persistor}>
          <LegacyMigrationGate>
            <ThemeProvider value={DefaultTheme}>
              <RneuiThemeProvider theme={rneuiTheme}>
                <BottomSheetModalProvider>
                  <TranslationsGate>
                    <AnimatedSplashOverlay />
                    <DeviceSecurityGate>
                      <ConnectionBanner>
                        <RootNavigator />
                      </ConnectionBanner>
                      <ScreenCover />
                      <VersionChecker />
                      <BackgroundSync />
                      <ChatConnection />
                      <CallManager />
                      <NotificationTaps />
                      <ForegroundPushes />
                      <ActivityReminders />
                      <AppointmentReminders />
                      <SurveyHost />
                      <NotificationPermissionRequest />
                      <FirebaseTokenRegistration />
                      <LoadingOverlay />
                    </DeviceSecurityGate>
                  </TranslationsGate>
                  <ConfirmDialogHost />
                  <ToastHost />
                </BottomSheetModalProvider>
              </RneuiThemeProvider>
            </ThemeProvider>
          </LegacyMigrationGate>
        </PersistGate>
      </Provider>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
});
