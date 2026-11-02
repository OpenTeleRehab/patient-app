import { Icon, Text, useTheme } from '@rneui/themed';
import { useTranslation } from 'react-i18next';
import { Pressable, SectionList, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ContactAvatar } from '@/components/chat/contact-avatar';
import { contactPresence, ONLINE_COLOR, presenceLabelKey } from '@/components/chat/presence';
import { FontWeight, Spacing } from '@/constants/theme';
import type { Call } from '@/store/call-slice';
import { inviteToCall } from '@/store/call-thunks';
import { selectIsChatServerDown } from '@/store/chat-connection-slice';
import { selectChatRooms } from '@/store/chat-slice';
import { useAppDispatch, useAppSelector } from '@/store/hooks';
import { makeStyles } from '@/theme/make-styles';
import { CHAT_CONTACT_GROUPS, type ChatRoom } from '@/types/chat';

type InvitePanelProps = {
  call: Call;
  // Identities of those in the room now (`<identity>###…`)
  inRoom: string[];
  // Invite to a video call: our camera is on, or the call started as one
  isVideo: boolean;
  onClose: () => void;
};

// Drawn over the call screen rather than as a bottom sheet, which would open behind the call's modal
export function InvitePanel({ call, inRoom, isVideo, onClose }: InvitePanelProps) {
  const styles = useStyles();
  const { theme } = useTheme();
  const { t } = useTranslation();
  const dispatch = useAppDispatch();
  const insets = useSafeAreaInsets();
  const rooms = useAppSelector(selectChatRooms);
  // Presence isn't updated while the chat server is down, so everyone counts as offline then
  const isServerDown = useAppSelector(selectIsChatServerDown);

  // A health worker can have a room per patient: drawn as a list, so only the rows in view are rendered
  const sections = CHAT_CONTACT_GROUPS.map((group) => ({
    group,
    data: rooms.filter((room) => room.group === group),
  })).filter((section) => section.data.length > 0);

  const statusOf = (room: ChatRoom) => {
    if (inRoom.some((identity) => identity.startsWith(`${room.contact.username}###`))) {
      return 'joined';
    }

    return call.invitations.find((item) => item.rid === room.rid)?.status === 'ringing' ? 'inviting' : 'none';
  };

  return (
    <View style={styles.backdrop}>
      {/* Hidden from screen readers: the panel's own Close button does the same */}
      <Pressable
        accessibilityElementsHidden
        accessible={false}
        importantForAccessibility="no-hide-descendants"
        style={styles.dismiss}
        onPress={onClose}
      />
      <View
        accessibilityViewIsModal
        style={[
          styles.sheet,
          {
            paddingBottom: insets.bottom + Spacing.three,
            paddingLeft: insets.left + Spacing.three,
            paddingRight: insets.right + Spacing.three,
          },
        ]}
      >
        <View style={styles.header}>
          <Text accessibilityRole="header" style={styles.title}>
            {t('common.add_participants')}
          </Text>
          <Pressable
            accessibilityLabel={t('common.close')}
            accessibilityRole="button"
            hitSlop={8}
            style={styles.close}
            onPress={onClose}
          >
            <Icon name="close" type="material" />
          </Pressable>
        </View>
        <SectionList
          contentContainerStyle={styles.listContent}
          // The status depends on the call's invitations and who's in the room, not only the rooms
          extraData={[call.invitations, inRoom]}
          keyExtractor={(room) => room.rid}
          renderItem={({ item: room }) => {
            const status = statusOf(room);
            const presence = contactPresence(room.contact.status, !isServerDown);

            return (
              <View style={styles.row}>
                <View
                  accessible
                  accessibilityLabel={presence ? `${room.name}, ${t(presenceLabelKey(presence))}` : room.name}
                  style={styles.person}
                >
                  <ContactAvatar name={room.name} presence={presence} />
                  <View style={styles.personText}>
                    <Text numberOfLines={2} style={styles.name}>
                      {room.name}
                    </Text>
                    {/* The badge is only green or grey, so the status is written too */}
                    {presence ? (
                      <Text style={[styles.presence, presence === 'online' && styles.online]}>
                        {t(presenceLabelKey(presence))}
                      </Text>
                    ) : null}
                  </View>
                </View>
                {status === 'none' ? (
                  <Pressable
                    accessibilityLabel={`${t('invite_call')}, ${room.name}`}
                    accessibilityRole="button"
                    style={styles.invite}
                    onPress={() => dispatch(inviteToCall({ rid: room.rid, isVideo }))}
                  >
                    <Icon color={theme.colors.white} name={isVideo ? 'videocam' : 'call'} size={16} type="material" />
                    <Text style={styles.inviteText}>{t('invite_call')}</Text>
                  </Pressable>
                ) : (
                  <View accessible accessibilityLiveRegion="polite" style={styles.state}>
                    <Icon color={theme.colors.textSecondary} name="phone-in-talk" size={16} type="material" />
                    <Text style={styles.stateText}>{t(status === 'joined' ? 'joined_call' : 'inviting_call')}</Text>
                  </View>
                )}
              </View>
            );
          }}
          renderSectionHeader={({ section }) => (
            <Text accessibilityRole="header" style={styles.group}>
              {t(`common.${section.group}`)}
            </Text>
          )}
          sections={sections}
          stickySectionHeadersEnabled={false}
          style={styles.list}
        />
      </View>
    </View>
  );
}

const useStyles = makeStyles((theme) => ({
  backdrop: {
    ...StyleSheet.absoluteFill,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'flex-end',
  },
  dismiss: {
    flex: 1,
  },
  sheet: {
    backgroundColor: theme.colors.white,
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
    maxHeight: '75%',
  },
  header: {
    alignItems: 'center',
    borderBottomColor: theme.colors.inputBackground,
    borderBottomWidth: StyleSheet.hairlineWidth,
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: Spacing.two,
  },
  title: {
    color: theme.colors.text,
    fontSize: 18,
    fontWeight: FontWeight.bold,
  },
  close: {
    alignItems: 'center',
    height: 44,
    justifyContent: 'center',
    width: 44,
  },
  // Shrinks within the sheet's maximum height, so the list scrolls instead of overflowing
  list: {
    flexShrink: 1,
  },
  listContent: {
    paddingBottom: Spacing.two,
  },
  group: {
    color: theme.colors.primary,
    fontSize: 16,
    fontWeight: FontWeight.bold,
    marginTop: Spacing.three,
  },
  row: {
    alignItems: 'center',
    borderBottomColor: theme.colors.inputBackground,
    borderBottomWidth: StyleSheet.hairlineWidth,
    flexDirection: 'row',
    gap: Spacing.two,
    minHeight: 64,
    paddingVertical: Spacing.two,
  },
  person: {
    alignItems: 'center',
    flex: 1,
    flexDirection: 'row',
    gap: Spacing.two,
  },
  personText: {
    flexShrink: 1,
  },
  name: {
    color: theme.colors.text,
    fontSize: 16,
  },
  presence: {
    color: theme.colors.textSecondary,
    fontSize: 14,
    fontWeight: FontWeight.medium,
  },
  online: {
    color: ONLINE_COLOR,
  },
  invite: {
    alignItems: 'center',
    backgroundColor: theme.colors.primary,
    borderRadius: 8,
    flexDirection: 'row',
    gap: Spacing.one,
    minHeight: 44,
    paddingHorizontal: Spacing.three,
  },
  inviteText: {
    color: theme.colors.white,
    fontWeight: FontWeight.semibold,
  },
  state: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: Spacing.one,
    paddingHorizontal: Spacing.two,
  },
  stateText: {
    color: theme.colors.textSecondary,
  },
}));
