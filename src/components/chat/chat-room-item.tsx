import { Icon, Text, useTheme } from '@rneui/themed';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import { ContactAvatar } from '@/components/chat/contact-avatar';
import { describeMessage } from '@/components/chat/message-content';
import { contactPresence, ONLINE_COLOR, presenceLabelKey } from '@/components/chat/presence';
import { FontWeight, Spacing } from '@/constants/theme';
import { makeStyles } from '@/theme/make-styles';
import type { ChatRoom } from '@/types/chat';

type ChatRoomItemProps = {
  room: ChatRoom;
  professionName?: string;
  // Presence is stale offline or with the chat server down, so no status is shown then
  isPresenceKnown: boolean;
  onPress: () => void;
};

const SENDING_COLOR = '#B45309';

export function ChatRoomItem({ room, professionName, isPresenceKnown, onPress }: ChatRoomItemProps) {
  const styles = useStyles();
  const { theme } = useTheme();
  const { t } = useTranslation();
  const presence = contactPresence(room.contact.status, isPresenceKnown);
  const presenceText = presence ? t(presenceLabelKey(presence)) : undefined;
  const last = room.lastMessage;
  const preview = last ? describeMessage(last, t) : undefined;
  const unreads = room.unreads > 99 ? '99+' : String(room.unreads);

  const label = [
    room.name,
    professionName,
    presenceText,
    last?.pending && t('chat_message.sending'),
    preview?.text,
    room.unreads > 0 && t('chat_message.unread', { number: unreads }),
  ]
    .filter(Boolean)
    .join(', ');

  return (
    <Pressable
      accessibilityLabel={label}
      accessibilityRole="button"
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}
      onPress={onPress}
    >
      <ContactAvatar name={room.name} presence={presence} />
      <View style={styles.body}>
        {/* One text, so a long line is cut at the profession's end rather than the name */}
        <Text numberOfLines={1} style={styles.name}>
          {room.name}
          {professionName ? <Text style={styles.profession}> · {professionName}</Text> : null}
        </Text>
        {presence || preview ? (
          <View style={styles.detailRow}>
            {presence ? (
              <Text style={[styles.presence, presence === 'online' && styles.online]}>{presenceText}</Text>
            ) : null}
            {presence && preview ? <Text style={styles.separator}>·</Text> : null}
            {last?.pending ? (
              <>
                <Icon color={SENDING_COLOR} name="schedule" size={14} type="material" />
                <Text style={styles.sending}>{t('chat_message.sending')}</Text>
                {!!preview?.text && <Text style={styles.separator}>·</Text>}
              </>
            ) : null}
            {preview?.icon ? (
              <Icon
                color={preview.isMissed ? theme.colors.errorAccent : theme.colors.primary}
                name={preview.icon}
                size={14}
                type="material"
              />
            ) : null}
            {preview ? (
              <Text numberOfLines={1} style={[styles.preview, preview.isMissed && styles.missed]}>
                {preview.text}
              </Text>
            ) : null}
          </View>
        ) : null}
      </View>
      {room.unreads > 0 && (
        <View style={styles.badge}>
          <Text maxFontSizeMultiplier={1.2} style={styles.badgeText}>
            {unreads}
          </Text>
        </View>
      )}
      <Icon color={theme.colors.grey} name="chevron-right" type="material" />
    </Pressable>
  );
}

const useStyles = makeStyles((theme) => ({
  row: {
    alignItems: 'center',
    backgroundColor: theme.colors.white,
    borderBottomColor: theme.colors.inputBackground,
    borderBottomWidth: StyleSheet.hairlineWidth,
    flexDirection: 'row',
    gap: Spacing.two,
    minHeight: 64,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
  },
  pressed: {
    backgroundColor: theme.colors.fieldBackground,
  },
  body: {
    flex: 1,
    gap: Spacing.one,
  },
  name: {
    color: theme.colors.text,
    fontSize: 16,
    fontWeight: FontWeight.semibold,
  },
  detailRow: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: Spacing.one,
  },
  presence: {
    color: theme.colors.textSecondary,
    fontSize: 14,
    fontWeight: FontWeight.medium,
  },
  online: {
    color: ONLINE_COLOR,
  },
  // Nested in the name's text, so it would inherit the name's weight
  profession: {
    color: theme.colors.textSecondary,
    fontSize: 14,
    fontWeight: FontWeight.regular,
  },
  sending: {
    color: SENDING_COLOR,
    fontSize: 14,
    fontWeight: FontWeight.medium,
  },
  separator: {
    color: theme.colors.grey,
    fontSize: 14,
  },
  preview: {
    color: theme.colors.textSecondary,
    flexShrink: 1,
    fontSize: 14,
  },
  missed: {
    color: theme.colors.error,
  },
  badge: {
    alignItems: 'center',
    backgroundColor: theme.colors.errorAccent,
    borderRadius: 12,
    justifyContent: 'center',
    minWidth: 24,
    paddingHorizontal: Spacing.one,
    paddingVertical: Spacing.half,
  },
  badgeText: {
    color: theme.colors.white,
    fontSize: 12,
    fontWeight: FontWeight.bold,
  },
}));
