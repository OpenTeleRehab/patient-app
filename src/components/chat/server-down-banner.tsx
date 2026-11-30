import { Button, Icon, Text } from '@rneui/themed';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { FontWeight, Spacing } from '@/constants/theme';
import { selectIsRetryingChat } from '@/store/chat-connection-slice';
import { retryChatConnection } from '@/store/chat-thunks';
import { useAppDispatch, useAppSelector } from '@/store/hooks';
import { makeStyles } from '@/theme/make-styles';

// A soft red card: the darker red text keeps WCAG contrast on its tint (about 6:1)
const BannerColors = {
  background: '#FEF3F2',
  border: '#FECDCA',
  text: '#B42318',
  iconBackground: '#FEE4E2',
};

export function ServerDownBanner() {
  const { t } = useTranslation();
  const dispatch = useAppDispatch();
  const isRetrying = useAppSelector(selectIsRetryingChat);
  const styles = useStyles();

  return (
    <View style={styles.wrap}>
      <View style={styles.card}>
        <View style={styles.iconCircle}>
          <Icon color={BannerColors.text} name="cloud-off" size={20} type="material" />
        </View>
        <Text accessibilityRole="alert" style={styles.text}>
          {t('chat_message.server_down')}
        </Text>
        <Button
          accessibilityLabel={t('common.retry')}
          accessibilityState={{ busy: isRetrying, disabled: isRetrying }}
          buttonStyle={styles.retry}
          disabled={isRetrying}
          disabledStyle={styles.retry}
          // Small, with its touch area kept at 44 high
          hitSlop={{ top: 8, bottom: 8, left: 4, right: 4 }}
          icon={{ type: 'material', name: 'refresh', color: BannerColors.text, size: 16 }}
          loading={isRetrying}
          loadingProps={{ color: BannerColors.text, size: 'small' }}
          size="sm"
          title={t('common.retry')}
          titleStyle={styles.retryTitle}
          type="outline"
          onPress={() => dispatch(retryChatConnection())}
        />
      </View>
    </View>
  );
}

const useStyles = makeStyles((theme) => ({
  wrap: {
    backgroundColor: theme.colors.fieldBackground,
    paddingHorizontal: Spacing.three,
    paddingVertical: 12,
  },
  card: {
    alignItems: 'center',
    backgroundColor: BannerColors.background,
    borderColor: BannerColors.border,
    borderRadius: 12,
    borderWidth: 1,
    flexDirection: 'row',
    gap: Spacing.two,
    paddingHorizontal: Spacing.three,
    paddingVertical: 10,
  },
  iconCircle: {
    alignItems: 'center',
    backgroundColor: BannerColors.iconBackground,
    borderRadius: 18,
    height: 36,
    justifyContent: 'center',
    width: 36,
  },
  text: {
    color: BannerColors.text,
    flex: 1,
    fontSize: 14,
    fontWeight: FontWeight.semibold,
  },
  retry: {
    backgroundColor: theme.colors.white,
    borderColor: BannerColors.text,
    borderRadius: 16,
    borderWidth: 1,
    minHeight: 32,
    minWidth: 84,
    paddingHorizontal: 10,
    paddingVertical: Spacing.one,
  },
  retryTitle: {
    color: BannerColors.text,
    fontSize: 13,
    fontWeight: FontWeight.semibold,
    marginLeft: Spacing.one,
  },
}));
