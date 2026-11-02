import { requireOptionalNativeModule } from 'expo';
import type { EventSubscription } from 'expo-modules-core';

type SmsRetrieverModule = {
  getAppHash(): string | null;
  start(): Promise<boolean>;
  stop(): void;
  addListener(event: 'onSmsReceived', listener: (event: { message: string }) => void): EventSubscription;
};

// Android only; null on iOS (the keyboard offers the code from Messages: `textContentType="oneTimeCode"`) and in
// Expo Go
const SmsRetriever = requireOptionalNativeModule<SmsRetrieverModule>('SmsRetriever');

// The app's hash for the registration request: the server ends the SMS with it so Android hands it to this app
export function getSmsAppHash(): string | undefined {
  return SmsRetriever?.getAppHash() ?? undefined;
}

// SMS Retriever listens for up to 5 minutes and needs no SMS permission
export function listenForCodeSms(onMessage: (message: string) => void): () => void {
  if (!SmsRetriever) {
    return () => undefined;
  }

  const subscription = SmsRetriever.addListener('onSmsReceived', ({ message }) => onMessage(message));

  SmsRetriever.start().catch(() => undefined);
  return () => {
    subscription.remove();
    SmsRetriever.stop();
  };
}
