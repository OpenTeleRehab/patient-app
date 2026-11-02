import AsyncStorage from '@react-native-async-storage/async-storage';
import type { PermissionResponse } from 'expo';
import { Camera } from 'expo-camera';
import * as ImagePicker from 'expo-image-picker';
import { Linking, Platform } from 'react-native';

import { confirm } from '@/confirm';
import { reportError } from '@/errors/report-error';
import i18n from '@/i18n';
import { requestGalleryPermission } from '@/modules/downloads';
import { loadNotifications } from '@/notifications/native-modules';
import { isExactAlarmAskDue } from '@/utils/reminders';

// Also FCM's default channel for data-less messages
export const DEFAULT_NOTIFICATION_CHANNEL = 'default';

type NotificationsModule = typeof import('expo-notifications');

// Android needs the channel to exist. Also created before showing each notification, as a push can arrive headless
// before the app has ever started. Creating an existing channel changes nothing.
export async function ensureDefaultChannel(Notifications: NotificationsModule) {
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync(DEFAULT_NOTIFICATION_CHANNEL, {
      name: 'Default',
      importance: Notifications.AndroidImportance.HIGH,
    });
  }
}

type Request = () => Promise<PermissionResponse>;

// Once denied for good the system won't ask again, so explain why it's needed and offer the app's settings
async function ensurePermission(name: string, request: Request, settingsMessage: string): Promise<boolean> {
  try {
    const { granted, canAskAgain } = await request();

    if (granted) {
      return true;
    }

    if (!canAskAgain) {
      const openSettings = await confirm({
        title: i18n.t('app.permission.setting.title'),
        message: settingsMessage,
        confirmText: i18n.t('common.go.to.settings'),
        cancelText: i18n.t('common.cancel'),
        icon: 'settings',
      });

      if (openSettings) {
        await Linking.openSettings();
      }
    }

    return false;
  } catch (error) {
    reportError(error, { permission: name });
    return false;
  }
}

// Android 13+ needs a channel before it shows the system prompt. A refusal isn't followed up with Settings.
// In Expo Go on Android expo-notifications isn't available and this resolves false.
export async function requestNotificationPermission(): Promise<boolean> {
  try {
    const Notifications = await loadNotifications();

    if (!Notifications) {
      return false;
    }

    await ensureDefaultChannel(Notifications);

    const current = await Notifications.getPermissionsAsync();

    if (current.granted || !current.canAskAgain) {
      return current.granted;
    }

    const { granted } = await Notifications.requestPermissionsAsync();

    return granted;
  } catch (error) {
    reportError(error, { permission: 'notifications' });
    return false;
  }
}

const EXACT_ALARM_DECLINED_KEY = '@patient-app:exactAlarmDeclinedAt';

// Without it, Android 12+ treats scheduled notifications as inexact and may hold them back well past their time (an
// appointment reminder due at 10 minutes before was seen held back past the start). Android 14+ denies it by default
// and there's no prompt: the user allows it on a settings screen, so the dialog says why first. Reminders already
// scheduled become exact only when scheduled again, so callers rebuild them on a grant (`allowExactAppointmentReminders`).
export async function requestExactAlarmPermission(): Promise<boolean> {
  if (Platform.OS !== 'android') {
    return true;
  }

  try {
    const Notifications = await loadNotifications();

    if (!Notifications) {
      return false;
    }

    const current = await Notifications.getExactAlarmPermissionsAsync();

    if (current.granted || !current.canAskAgain) {
      return current.granted;
    }

    // Asked after every accept and request: without this, someone who said no would get the dialog each time
    if (!isExactAlarmAskDue(await AsyncStorage.getItem(EXACT_ALARM_DECLINED_KEY))) {
      return false;
    }

    const openSettings = await confirm({
      title: i18n.t('appointment.reminder.permission.title'),
      message: i18n.t('appointment.reminder.permission.message'),
      confirmText: i18n.t('common.go.to.settings'),
      cancelText: i18n.t('common.cancel'),
      icon: 'alarm',
    });

    const granted = openSettings && (await Notifications.requestExactAlarmPermissionsAsync()).granted;

    // Also when the settings screen was left without allowing it
    if (!granted) {
      await AsyncStorage.setItem(EXACT_ALARM_DECLINED_KEY, new Date().toISOString());
    }

    return granted;
  } catch (error) {
    reportError(error, { permission: 'exactAlarm' });
    return false;
  }
}

export const requestCameraPermission = () =>
  ensurePermission('camera', Camera.requestCameraPermissionsAsync, i18n.t('common.permissions.video.message'));

export const requestMicrophonePermission = () =>
  ensurePermission('microphone', Camera.requestMicrophonePermissionsAsync, i18n.t('common.permissions.audio.message'));

// After sign-in, so a call can be answered without a prompt in the way. Only the system prompt, while the answer is
// still open: a refusal is followed up with Settings when a call needs the microphone, not on every sign-in.
export async function requestMicrophonePermissionEarly(): Promise<boolean> {
  try {
    const current = await Camera.getMicrophonePermissionsAsync();

    if (current.granted || !current.canAskAgain) {
      return current.granted;
    }

    return (await Camera.requestMicrophonePermissionsAsync()).granted;
  } catch (error) {
    reportError(error, { permission: 'microphone' });
    return false;
  }
}

// Without asking: for a call answered on the lock screen, where no prompt can show
export async function hasMicrophonePermission(): Promise<boolean> {
  try {
    return (await Camera.getMicrophonePermissionsAsync()).granted;
  } catch (error) {
    reportError(error, { permission: 'microphone' });
    return false;
  }
}

// Asked one after the other so each prompt explains itself
export async function requestVideoCallPermissions(): Promise<boolean> {
  return (await requestMicrophonePermission()) && (await requestCameraPermission());
}

export const requestPhotoCameraPermission = () =>
  ensurePermission(
    'photoCamera',
    ImagePicker.requestCameraPermissionsAsync,
    i18n.t('common.permissions.camera.message'),
  );

export const requestMediaLibraryPermission = () =>
  ensurePermission(
    'mediaLibrary',
    () => ImagePicker.requestMediaLibraryPermissionsAsync(),
    i18n.t('common.permissions.photos.message'),
  );

// Add-only access to Photos on iOS, to save chat pictures and videos; Android needs none
export const requestGallerySavePermission = () =>
  ensurePermission('gallerySave', requestGalleryPermission, i18n.t('common.permissions.photos.message'));
