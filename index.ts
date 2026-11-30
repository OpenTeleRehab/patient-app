// Set up before anything else runs, also when launched headless for a push: our error handler first, then
// Crashlytics, which wraps it, then the background push handler, iOS's VoIP calls (already on the CallKit screen when
// iOS launched the app for one) and the end of a call when the app is swiped away. Session recovery too: a push saying
// the account was disabled checks it by logging in again, also before (or without) the root layout loading.
import { registerAppClosedHandler } from '@/call/app-closed';
import { registerBackgroundMessageHandler } from '@/call/background-messages';
import { waitForCallScreenClosed } from '@/call/call-screen-closed';
import { registerVoipCallHandler } from '@/call/voip-calls';
import { startCrashlytics } from '@/errors/crashlytics';
import { installGlobalErrorHandler } from '@/errors/global-error-handler';
import { setAccountDialogWait } from '@/session/account-unavailable';
import { store } from '@/store';
import { setSessionRecoverer } from '@/store/api/session-recovery';
import { relogin } from '@/store/auth-thunks';
import 'expo-router/entry';

void startCrashlytics(); // Not awaited: start-up mustn't wait for the module to load (it never rejects)

installGlobalErrorHandler();
setSessionRecoverer(() => store.dispatch(relogin()));
setAccountDialogWait(waitForCallScreenClosed);
registerBackgroundMessageHandler();
registerVoipCallHandler();
registerAppClosedHandler();
