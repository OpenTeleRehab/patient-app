import { useTheme } from '@rneui/themed';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Modal, Platform, StyleSheet, View } from 'react-native';
import Animated, { FadeIn, FadeOut } from 'react-native-reanimated';

import { useAppSelector } from '@/store/hooks';
import { selectIsGlobalLoading } from '@/store/loading-slice';
import { makeStyles } from '@/theme/make-styles';

export function LoadingOverlay() {
  const { t } = useTranslation();
  const { theme } = useTheme();
  const styles = useStyles();
  const isLoading = useAppSelector(selectIsGlobalLoading);

  const content = (
    <View
      accessibilityViewIsModal
      accessible
      accessibilityLabel={t('common.loading')}
      accessibilityRole="progressbar"
      accessibilityState={{ busy: true }}
      style={styles.overlay}
    >
      <ActivityIndicator color={theme.colors.white} size="large" />
    </View>
  );

  // iOS presents one modal at a time from the root view controller: an error dialog opened while this one was still
  // fading out (right after loading ends) was never presented, and its promise never settled. A view over the app
  // blocks touches just as well there; Android keeps the modal, which also holds back the back button
  if (Platform.OS === 'ios') {
    return isLoading ? (
      <Animated.View entering={FadeIn} exiting={FadeOut} style={StyleSheet.absoluteFill}>
        {content}
      </Animated.View>
    ) : null;
  }

  return (
    <Modal
      navigationBarTranslucent
      statusBarTranslucent
      transparent
      animationType="fade"
      visible={isLoading}
      onRequestClose={() => {}}
    >
      {content}
    </Modal>
  );
}

const useStyles = makeStyles((theme) => ({
  overlay: {
    alignItems: 'center',
    backgroundColor: theme.colors.backdrop,
    flex: 1,
    justifyContent: 'center',
  },
}));
