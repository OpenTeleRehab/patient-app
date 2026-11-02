import { Icon } from '@rneui/themed';
import { useNavigation } from 'expo-router';
import { DrawerActions } from 'expo-router/react-navigation';
import { useTranslation } from 'react-i18next';
import { StyleSheet } from 'react-native';

export function DrawerButton() {
  const { t } = useTranslation();
  const navigation = useNavigation();

  return (
    <Icon
      accessibilityLabel={t('common.go.to.settings')}
      accessibilityRole="button"
      color="#FFFFFF"
      containerStyle={styles.button}
      name="settings"
      size={24}
      type="simple-line-icon"
      onPress={() => navigation.dispatch(DrawerActions.toggleDrawer())}
    />
  );
}

const styles = StyleSheet.create({
  // 44×44 touch target
  button: {
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 44,
    minWidth: 44,
  },
});
