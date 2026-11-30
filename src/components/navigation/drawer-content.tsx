import Feather from '@expo/vector-icons/Feather';
import { Button, Text, useTheme } from '@rneui/themed';
import { type Href, router } from 'expo-router';
import { type DrawerContentComponentProps, DrawerContentScrollView } from 'expo-router/drawer';
import { useTranslation } from 'react-i18next';
import { Linking, Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { KidThemePicker } from '@/components/navigation/kid-theme-picker';
import { FontWeight, Spacing } from '@/constants/theme';
import { routes } from '@/navigation/routes';
import { useSession } from '@/session/use-session';
import { makeStyles } from '@/theme/make-styles';

type DrawerMenuItem = {
  labelKey: string;
  href: Href;
  icon: keyof typeof Feather.glyphMap;
};

const menuItems: DrawerMenuItem[] = [
  { labelKey: 'menu.user.profile', href: routes.profile, icon: 'user' },
  { labelKey: 'menu.faq', href: routes.faq, icon: 'help-circle' },
  { labelKey: 'menu.tc', href: routes.termsAndConditions, icon: 'file-text' },
  { labelKey: 'menu.pp', href: routes.privacyPolicy, icon: 'file-text' },
  { labelKey: 'menu.about.app', href: routes.about, icon: 'info' },
  { labelKey: 'menu.help', href: routes.help, icon: 'help-circle' },
];

const webPortalUrl = process.env.EXPO_PUBLIC_THERAPIST_BASE_URL;

export function DrawerContent({ navigation }: DrawerContentComponentProps) {
  const { t } = useTranslation();
  const { theme } = useTheme();
  const styles = useStyles();
  const insets = useSafeAreaInsets();
  const { isPatient, isHealthWorker, signOut } = useSession();
  const handleNavigate = (href: Href) => {
    navigation.closeDrawer();
    router.push(href);
  };

  return (
    <View
      // The theme picker and the footer sit outside the scroll view, so the whole drawer keeps clear of the system
      // bars and, in landscape, the notch on its (right) side
      style={[
        styles.container,
        {
          paddingTop: insets.top + Spacing.three,
          paddingBottom: insets.bottom + Spacing.three,
          paddingRight: insets.right,
        },
      ]}
    >
      {isPatient ? <KidThemePicker /> : null}

      {/* The container handles the safe area; the scroll view would add it again */}
      <DrawerContentScrollView contentContainerStyle={styles.menu}>
        {menuItems.map((item) => (
          <Pressable
            key={item.labelKey}
            accessibilityRole="button"
            style={({ pressed }) => [styles.item, pressed && styles.itemPressed]}
            onPress={() => handleNavigate(item.href)}
          >
            <Feather color={theme.colors.text} name={item.icon} size={24} />
            <Text numberOfLines={2} style={styles.itemLabel}>
              {t(item.labelKey)}
            </Text>
          </Pressable>
        ))}
      </DrawerContentScrollView>

      <View style={styles.footer}>
        {isHealthWorker && webPortalUrl ? (
          <Button
            icon={{ type: 'material', name: 'phonelink', color: theme.colors.white, size: 18 }}
            title={t('common.web_portal')}
            onPress={() => Linking.openURL(webPortalUrl)}
          />
        ) : null}
        <Button
          color={theme.colors.errorAccent}
          icon={{ type: 'material', name: 'logout', color: theme.colors.white, size: 18 }}
          title={t('common.logout')}
          onPress={signOut}
        />
        <Button title={t('common.back')} type="outline" onPress={() => navigation.closeDrawer()} />
      </View>
    </View>
  );
}

const useStyles = makeStyles((theme) => ({
  container: {
    backgroundColor: theme.colors.background,
    flex: 1,
  },
  menu: {
    paddingBottom: Spacing.two,
    paddingHorizontal: Spacing.two,
    paddingTop: Spacing.two,
  },
  // Drawn here rather than with DrawerItem, whose icon sits 16 px inside its highlight: the 8 px around the
  // highlight plus the 8 px inside it line the icons up with the theme picker and the footer (`Spacing.three`)
  item: {
    alignItems: 'center',
    borderRadius: 12,
    flexDirection: 'row',
    gap: Spacing.three,
    minHeight: 48,
    paddingHorizontal: Spacing.two,
    paddingVertical: Spacing.two,
  },
  itemPressed: {
    backgroundColor: theme.colors.fieldBackground,
  },
  itemLabel: {
    color: theme.colors.text,
    flex: 1,
    fontSize: 16,
    fontWeight: FontWeight.medium,
  },
  footer: {
    gap: Spacing.two,
    paddingHorizontal: Spacing.three,
  },
}));
