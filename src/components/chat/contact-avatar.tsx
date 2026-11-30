import { Text } from '@rneui/themed';
import { View } from 'react-native';

import { type ContactPresence, ONLINE_COLOR } from '@/components/chat/presence';
import { FontWeight } from '@/constants/theme';
import { makeStyles } from '@/theme/make-styles';

type ContactAvatarProps = {
  name: string;
  // Left out where presence means nothing (a call: the caller is online, a callee may still be rung by push) or
  // isn't known (offline, chat server down)
  presence?: ContactPresence;
  size?: number;
  // On the blue header bar: a white circle with blue initials
  onPrimary?: boolean;
};

function initialsOf(name: string) {
  const words = name.trim().split(/\s+/).filter(Boolean);
  const letters = words.length > 1 ? [words[0], words[words.length - 1]] : words.slice(0, 1);

  return letters.map((word) => Array.from(word)[0]?.toUpperCase() ?? '').join('');
}

// Decorative: the row or screen's own label says the name and whether the contact is online
export function ContactAvatar({ name, presence, size = 44, onPrimary = false }: ContactAvatarProps) {
  const styles = useStyles();
  const badgeSize = Math.max(12, Math.round(size * 0.32));

  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[
        styles.avatar,
        onPrimary && styles.avatarOnPrimary,
        { borderRadius: size / 2, height: size, width: size },
      ]}
    >
      {/* Fixed circle, so the initials don't scale with the font size */}
      <Text
        maxFontSizeMultiplier={1}
        style={[styles.initials, onPrimary && styles.initialsOnPrimary, { fontSize: Math.round(size * 0.36) }]}
      >
        {initialsOf(name)}
      </Text>
      {/* Green or grey only: where it's shown, the status is also written beside it */}
      {presence ? (
        <View
          style={[
            styles.badge,
            onPrimary && styles.badgeOnPrimary,
            presence === 'online' ? styles.online : styles.offline,
            { borderRadius: badgeSize / 2, height: badgeSize, width: badgeSize },
          ]}
        />
      ) : null}
    </View>
  );
}

const useStyles = makeStyles((theme) => ({
  avatar: {
    alignItems: 'center',
    backgroundColor: theme.colors.primary,
    justifyContent: 'center',
  },
  avatarOnPrimary: {
    backgroundColor: theme.colors.white,
  },
  initials: {
    color: theme.colors.white,
    fontWeight: FontWeight.semibold,
  },
  initialsOnPrimary: {
    color: theme.colors.primary,
  },
  // On the avatar's corner with a ring in the background colour, so it stands out from the avatar
  badge: {
    borderColor: theme.colors.white,
    borderWidth: 2,
    bottom: -2,
    position: 'absolute',
    right: -2,
  },
  // The ring takes the bar's blue, so the badge reads as cut out of the white circle
  badgeOnPrimary: {
    borderColor: theme.colors.primary,
  },
  online: {
    backgroundColor: ONLINE_COLOR,
  },
  offline: {
    backgroundColor: theme.colors.grey,
  },
}));
