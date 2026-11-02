import { Dialog, Icon, Text, useTheme } from '@rneui/themed';
import * as Application from 'expo-application';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Linking, Platform, StyleSheet, View } from 'react-native';

import { DialogButtons } from '@/components/dialog-buttons';
import { STORE_URL } from '@/constants/app';
import { Spacing } from '@/constants/theme';
import { useGetRequiredAppVersionQuery } from '@/store/api/app-settings-api';
import { selectSkippedBuildNumber, updateSkipped } from '@/store/app-update-slice';
import { useAppDispatch, useAppSelector } from '@/store/hooks';

const installedBuildNumber = parseInt(Application.nativeBuildVersion ?? '', 10);

// Off in development: Expo Go and dev builds don't carry the real store build number
export function VersionChecker() {
  const { t } = useTranslation();
  const dispatch = useAppDispatch();
  const { theme } = useTheme();
  const skippedBuildNumber = useAppSelector(selectSkippedBuildNumber);
  const [isDismissed, setIsDismissed] = useState(false);
  const { data: required } = useGetRequiredAppVersionQuery(Platform.OS === 'ios' ? 'ios' : 'android', {
    skip: __DEV__ || Number.isNaN(installedBuildNumber),
  });

  const isOutdated = !!required && installedBuildNumber < required.buildNumber;
  const isVisible = isOutdated && (required.isForced || (!isDismissed && skippedBuildNumber !== required.buildNumber));

  if (!isVisible) {
    return null;
  }

  const handleSkip = () => {
    setIsDismissed(true);
    dispatch(updateSkipped(required.buildNumber));
  };

  return (
    <Dialog
      isVisible
      onBackdropPress={required.isForced ? undefined : handleSkip}
      onRequestClose={required.isForced ? () => {} : handleSkip}
    >
      <View style={styles.header}>
        <Icon
          accessibilityElementsHidden
          color={theme.colors.primary}
          importantForAccessibility="no-hide-descendants"
          name="update"
          size={48}
          type="material"
        />
        <Dialog.Title
          title={t('app.update.title')}
          titleProps={{ accessibilityRole: 'header' }}
          titleStyle={styles.title}
        />
      </View>
      <Text style={styles.message}>{t(required.isForced ? 'app.update.message.force' : 'app.update.message')}</Text>
      <DialogButtons
        cancel={required.isForced ? undefined : { title: t('common.no'), onPress: handleSkip }}
        confirm={{ title: t('common.yes'), onPress: () => Linking.openURL(STORE_URL) }}
      />
    </Dialog>
  );
}

const styles = StyleSheet.create({
  header: {
    alignItems: 'center',
    gap: Spacing.two,
  },
  title: {
    textAlign: 'center',
  },
  message: {
    marginBottom: Spacing.four,
    marginTop: Spacing.three,
    textAlign: 'center',
  },
});
