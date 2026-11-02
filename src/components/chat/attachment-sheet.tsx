import {
  BottomSheetBackdrop,
  type BottomSheetBackdropProps,
  BottomSheetModal,
  BottomSheetView,
} from '@gorhom/bottom-sheet';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Icon, Text, useTheme } from '@rneui/themed';
import * as ImagePicker from 'expo-image-picker';
import { type RefObject, useEffect, useEffectEvent, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Platform, Pressable } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { MAX_UPLOAD_SIZE_MB } from '@/chat/rocketchat-api';
import { alert } from '@/confirm';
import { Spacing } from '@/constants/theme';
import { reportError } from '@/errors/report-error';
import { useCloseOnBack } from '@/hooks/use-close-on-back';
import { requestMediaLibraryPermission, requestPhotoCameraPermission } from '@/permissions';
import { makeStyles } from '@/theme/make-styles';
import type { ChatFileKind } from '@/types/chat';

export type PickedFile = { uri: string; mimeType: string; name: string; kind: ChatFileKind };

const renderBackdrop = (props: BottomSheetBackdropProps) => (
  <BottomSheetBackdrop {...props} appearsOnIndex={0} disappearsOnIndex={-1} pressBehavior="close" />
);

const toPickedFile = (asset: ImagePicker.ImagePickerAsset): PickedFile => {
  const kind: ChatFileKind = asset.type === 'video' ? 'video' : 'image';

  return {
    uri: asset.uri,
    mimeType: asset.mimeType ?? (kind === 'video' ? 'video/mp4' : 'image/jpeg'),
    name: asset.fileName ?? asset.uri.replace(/^.*[\\/]/, ''),
    kind,
  };
};

// Android may destroy the app's activity while the camera or the gallery is open (low memory), and the result never
// comes back to the call that opened it. The room it was for is remembered, so the picture is still sent when that
// chat is opened again shortly after (`getPendingResultAsync`).
const PENDING_PICK_KEY = '@patient-app:chatPendingPick';
const PENDING_PICK_MAX_AGE = 10 * 60_000;

// Recordings are capped so they have a chance to fit the upload limit; Android's camera apps may ignore it, and
// the size check still applies
const MAX_VIDEO_SECONDS = 60;

type AttachmentSheetProps = {
  roomId: string;
  sheetRef: RefObject<BottomSheetModal | null>;
  onPicked: (files: PickedFile[]) => void;
};

export function AttachmentSheet({ roomId, sheetRef, onPicked }: AttachmentSheetProps) {
  const [isOpen, setIsOpen] = useState(false);

  useCloseOnBack(isOpen, () => sheetRef.current?.dismiss());
  const styles = useStyles();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();

  const handleResult = (result: ImagePicker.ImagePickerResult) => {
    if (result.canceled || !result.assets.length) {
      return;
    }

    // The limit is per file: the ones that fit are sent, and the user is told when any was left out
    const fitting = result.assets.filter((asset) => (asset.fileSize ?? 0) / 1024 ** 2 <= MAX_UPLOAD_SIZE_MB);

    if (fitting.length < result.assets.length) {
      alert({
        variant: 'error',
        title: t('common.error_title_invalid_file_size'),
        message: t('common.error_message_invalid_file_size', { size: MAX_UPLOAD_SIZE_MB }),
      });
    }

    if (fitting.length) {
      onPicked(fitting.map(toPickedFile));
    }
  };

  const pick = async (launch: () => Promise<ImagePicker.ImagePickerResult>) => {
    if (Platform.OS === 'android') {
      await AsyncStorage.setItem(PENDING_PICK_KEY, JSON.stringify({ roomId, at: Date.now() })).catch(() => {});
    }

    try {
      handleResult(await launch());
    } finally {
      AsyncStorage.removeItem(PENDING_PICK_KEY).catch(() => {});
    }
  };

  const recoverPendingPick = useEffectEvent(async () => {
    const saved = await AsyncStorage.getItem(PENDING_PICK_KEY);

    if (!saved) {
      return;
    }

    await AsyncStorage.removeItem(PENDING_PICK_KEY);

    const pending = JSON.parse(saved) as { roomId?: string; at?: number };

    if (pending.roomId !== roomId || Date.now() - (pending.at ?? 0) > PENDING_PICK_MAX_AGE) {
      return;
    }

    const result = await ImagePicker.getPendingResultAsync();

    if (result && 'assets' in result) {
      handleResult(result);
    }
  });

  useEffect(() => {
    if (Platform.OS === 'android') {
      recoverPendingPick().catch((error) => reportError(error, { source: 'chat-pending-pick' }));
    }
  }, [roomId]);

  const launchCamera = async (mediaType: 'images' | 'videos') => {
    sheetRef.current?.dismiss();
    if (await requestPhotoCameraPermission()) {
      await pick(() =>
        ImagePicker.launchCameraAsync({
          mediaTypes: [mediaType],
          videoMaxDuration: MAX_VIDEO_SECONDS,
          // iOS records at the highest quality by default, which passes the upload limit within seconds
          videoQuality: ImagePicker.UIImagePickerControllerQualityType.Medium,
        }),
      );
    }
  };

  const launchLibrary = async () => {
    sheetRef.current?.dismiss();
    if (await requestMediaLibraryPermission()) {
      await pick(() =>
        ImagePicker.launchImageLibraryAsync({
          mediaTypes: ['images', 'videos'],
          allowsMultipleSelection: true,
          selectionLimit: 10,
        }),
      );
    }
  };

  return (
    // `accessible={false}`: the library otherwise makes the whole sheet one element, hiding the options from screen
    // readers
    <BottomSheetModal
      ref={sheetRef}
      accessible={false}
      backdropComponent={renderBackdrop}
      onChange={(index) => setIsOpen(index >= 0)}
      onDismiss={() => setIsOpen(false)}
    >
      <BottomSheetView accessibilityViewIsModal style={[styles.sheet, { paddingBottom: insets.bottom + Spacing.two }]}>
        <AttachmentOption icon="photo-camera" label={t('common.take_photo')} onPress={() => launchCamera('images')} />
        <AttachmentOption icon="videocam" label={t('common.record_video')} onPress={() => launchCamera('videos')} />
        <AttachmentOption icon="photo-library" label={t('common.choose_from_library')} onPress={launchLibrary} />
      </BottomSheetView>
    </BottomSheetModal>
  );
}

function AttachmentOption({ icon, label, onPress }: { icon: string; label: string; onPress: () => void }) {
  const styles = useStyles();
  const { theme } = useTheme();

  return (
    <Pressable
      accessibilityRole="button"
      style={({ pressed }) => [styles.option, pressed && styles.pressed]}
      onPress={onPress}
    >
      <Icon
        reverse
        color={theme.colors.inputBackground}
        name={icon}
        reverseColor={theme.colors.black}
        size={20}
        type="material"
      />
      <Text style={styles.label}>{label}</Text>
    </Pressable>
  );
}

const useStyles = makeStyles((theme) => ({
  sheet: {
    paddingHorizontal: Spacing.two,
  },
  option: {
    alignItems: 'center',
    borderRadius: 8,
    flexDirection: 'row',
    gap: Spacing.two,
    minHeight: 56,
    paddingHorizontal: Spacing.two,
  },
  pressed: {
    backgroundColor: theme.colors.fieldBackground,
  },
  label: {
    color: theme.colors.text,
    fontSize: 16,
  },
}));
