import { useTheme } from '@rneui/themed';
import { Image, type ImageSource } from 'expo-image';
import { router } from 'expo-router';
import { Tabs } from 'expo-router/js-tabs';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { DrawerButton } from '@/components/navigation/drawer-button';
import { FontWeight } from '@/constants/theme';
import { useTabBadges } from '@/hooks/use-tab-badges';
import { routes } from '@/navigation/routes';
import { useSession } from '@/session/use-session';
import { selectChatRooms } from '@/store/chat-slice';
import { useAppSelector } from '@/store/hooks';
import { makeStyles } from '@/theme/make-styles';

const icons = {
  home: [require('@/assets/images/tabs/home-icon.png'), require('@/assets/images/tabs/home-active-icon.png')],
  activity: [
    require('@/assets/images/tabs/activity-icon.png'),
    require('@/assets/images/tabs/activity-active-icon.png'),
  ],
  appointment: [
    require('@/assets/images/tabs/appointment-icon.png'),
    require('@/assets/images/tabs/appointment-active-icon.png'),
  ],
  patient: [require('@/assets/images/tabs/patient-icon.png'), require('@/assets/images/tabs/patient-active-icon.png')],
  transfer: [
    require('@/assets/images/tabs/transfer-icon.png'),
    require('@/assets/images/tabs/transfer-active-icon.png'),
  ],
  message: [require('@/assets/images/tabs/message-icon.png'), require('@/assets/images/tabs/message-active-icon.png')],
} satisfies Record<string, [ImageSource, ImageSource]>;

// Drawn here rather than with `tabBarBadge`, whose empty text badge doesn't reliably show as a dot
function TabIcon({ icon, focused, dot }: { icon: keyof typeof icons; focused: boolean; dot?: boolean }) {
  const styles = useStyles();

  return (
    <View>
      <Image source={icons[icon][focused ? 1 : 0]} style={styles.icon} />
      {dot ? <View style={styles.dot} /> : null}
    </View>
  );
}

export default function TabsLayout() {
  const { t } = useTranslation();
  const styles = useStyles();
  const { theme } = useTheme();
  const { isPatient, isHealthWorker } = useSession();
  const badges = useTabBadges();
  const rooms = useAppSelector(selectChatRooms);
  // With a single conversation, the Messages tab opens it straight away, also offline or with the chat
  // server down: the saved history reads and messages queue.
  const onlyRoom = rooms.length === 1 ? rooms[0] : undefined;

  // Screen readers hear "<tab>, New" instead of a colour
  const dot = (show: boolean, title: string) =>
    show ? { tabBarAccessibilityLabel: `${title}, ${t('common.new')}` } : {};

  return (
    <Tabs
      screenOptions={{
        headerStyle: styles.header,
        headerTintColor: theme.colors.white,
        headerTitleAlign: 'left',
        headerTitleStyle: styles.headerTitle,
        headerShadowVisible: false,
        headerRight: () => <DrawerButton />,
        tabBarActiveTintColor: theme.colors.primary,
        tabBarInactiveTintColor: theme.colors.textSecondary,
        tabBarHideOnKeyboard: true,
        tabBarLabelStyle: styles.label,
        tabBarAllowFontScaling: false,
      }}
    >
      <Tabs.Protected guard={isPatient} redirectTo={routes.patients}>
        <Tabs.Screen
          name="index"
          options={{
            title: t('tab.home'),
            headerShown: false,
            tabBarIcon: ({ focused }) => <TabIcon focused={focused} icon="home" />,
          }}
        />
        <Tabs.Screen
          name="activities"
          options={{
            ...dot(badges.hasActivity, t('tab.activities')),
            title: t('tab.activities'),
            tabBarIcon: ({ focused }) => <TabIcon dot={badges.hasActivity} focused={focused} icon="activity" />,
          }}
        />
        <Tabs.Screen
          name="appointments"
          options={{
            ...dot(badges.hasAppointment, t('tab.appointments')),
            title: t('tab.appointments'),
            headerRight: () => null,
            tabBarIcon: ({ focused }) => <TabIcon dot={badges.hasAppointment} focused={focused} icon="appointment" />,
          }}
        />
      </Tabs.Protected>

      <Tabs.Protected guard={isHealthWorker}>
        <Tabs.Screen
          name="patients"
          options={{
            title: t('tab.patient'),
            tabBarIcon: ({ focused }) => <TabIcon focused={focused} icon="patient" />,
          }}
        />
        <Tabs.Screen
          name="transfers"
          options={{
            ...dot(badges.hasTransfer, t('tab.transfer')),
            title: t('tab.transfer'),
            tabBarIcon: ({ focused }) => <TabIcon dot={badges.hasTransfer} focused={focused} icon="transfer" />,
          }}
        />
        <Tabs.Screen
          name="phc-appointments"
          options={{
            ...dot(badges.hasAppointment, t('tab.appointments')),
            title: t('tab.appointments'),
            tabBarIcon: ({ focused }) => <TabIcon dot={badges.hasAppointment} focused={focused} icon="appointment" />,
          }}
        />
      </Tabs.Protected>

      <Tabs.Screen
        listeners={{
          tabPress: (event) => {
            if (onlyRoom) {
              event.preventDefault();
              router.push(routes.chatRoom(onlyRoom.rid));
            }
          },
        }}
        name="messages"
        options={{
          ...dot(badges.unreadMessages > 0, t('tab.messages')),
          title: t('tab.messages'),
          headerRight: () => null,
          tabBarIcon: ({ focused }) => <TabIcon dot={badges.unreadMessages > 0} focused={focused} icon="message" />,
        }}
      />
    </Tabs>
  );
}

const useStyles = makeStyles((theme) => ({
  header: {
    backgroundColor: theme.colors.primary,
  },
  headerTitle: {
    fontSize: 24,
    fontWeight: FontWeight.bold,
  },
  icon: {
    height: 26,
    width: 26,
  },
  label: {
    fontSize: 12,
  },
  dot: {
    backgroundColor: theme.colors.errorAccent,
    borderColor: theme.colors.white,
    borderRadius: 6,
    borderWidth: 1.5,
    height: 12,
    position: 'absolute',
    right: -4,
    top: -2,
    width: 12,
  },
}));
