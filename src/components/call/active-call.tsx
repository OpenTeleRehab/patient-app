import { Icon, Text, useTheme } from '@rneui/themed';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AccessibilityInfo, ActivityIndicator, Platform, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { getTwilio } from '@/call/native';
import { CallControls } from '@/components/call/call-controls';
import { InvitePanel } from '@/components/call/invite-panel';
import { ParticipantTiles } from '@/components/call/participant-tiles';
import { AUTO_END_HINT_BEFORE, displayName, hasVideo, useTwilioRoom } from '@/components/call/use-twilio-room';
import { ContactAvatar } from '@/components/chat/contact-avatar';
import { FontWeight, Spacing } from '@/constants/theme';
import type { Call } from '@/store/call-slice';
import { endCall } from '@/store/call-thunks';
import { selectIsChatConnected } from '@/store/chat-connection-slice';
import { useAppDispatch, useAppSelector } from '@/store/hooks';
import { selectIsHealthWorker } from '@/store/session-slice';
import { makeStyles } from '@/theme/make-styles';
import { pad } from '@/utils/pad';

export const CALL_BACKGROUND = '#11181C';

// Amber reads as "attention, not failure" on the dark stage; non-text, so 3:1 is enough (it's 9:1 on the backdrop)
const RECONNECTING_ACCENT = '#FFB020';
// The chat socket drops briefly when the network switches or NetInfo re-checks; only a lasting loss is worth showing
const RECONNECTING_NOTICE_DELAY = 2000;

const formatDuration = (seconds: number) =>
  [Math.floor(seconds / 3600), Math.floor((seconds % 3600) / 60), seconds % 60].map(pad).join(':');

type ActiveCallProps = {
  call: Call;
  // Gives the call screen what its back button closes (undefined: nothing open)
  onOverlayChange: (close: (() => void) | undefined) => void;
};

export function ActiveCall({ call, onOverlayChange }: ActiveCallProps) {
  const styles = useStyles();
  const { theme } = useTheme();
  const { t } = useTranslation();
  const dispatch = useAppDispatch();
  const insets = useSafeAreaInsets();
  const isHealthWorker = useAppSelector(selectIsHealthWorker);
  const isChatConnected = useAppSelector(selectIsChatConnected);
  const {
    twilio,
    roomEvents,
    remotes,
    isConnected,
    isInviting,
    clock,
    caption,
    isAudioOn,
    isVideoOn,
    isSpeakerOn,
    toggleAudio,
    toggleVideo,
    toggleSpeaker,
  } = useTwilioRoom(call);
  const [showCaptions, setShowCaptions] = useState(false);
  const [isInviteOpen, setIsInviteOpen] = useState(false);
  const [isReconnectingShown, setIsReconnectingShown] = useState(false);
  const Twilio = getTwilio();

  useEffect(() => {
    onOverlayChange(isInviteOpen ? () => setIsInviteOpen(false) : undefined);

    return () => onOverlayChange(undefined);
  }, [isInviteOpen, onOverlayChange]);

  useEffect(() => {
    if (isChatConnected) {
      return;
    }

    const timer = setTimeout(() => setIsReconnectingShown(true), RECONNECTING_NOTICE_DELAY);

    return () => {
      clearTimeout(timer);
      setIsReconnectingShown(false);
    };
  }, [isChatConnected]);

  // Android announces the notice through its live region; iOS has none
  useEffect(() => {
    if (isReconnectingShown && Platform.OS === 'ios') {
      AccessibilityInfo.announceForAccessibility(t('call_message.trying_to_reconnect'));
    }
  }, [isReconnectingShown, t]);

  if (!Twilio) {
    return null;
  }

  // While the invite panel is open, screen readers read only it (iOS gets this from its accessibilityViewIsModal)
  const behindPanel = isInviteOpen
    ? { accessibilityElementsHidden: true, importantForAccessibility: 'no-hide-descendants' as const }
    : {};
  const shown = remotes.find(hasVideo) ?? remotes[0];
  const tiles = remotes.filter((remote) => remote !== shown);

  return (
    <View style={styles.container}>
      <View {...behindPanel} style={styles.stage}>
        {shown && hasVideo(shown) ? (
          <Twilio.TwilioVideoParticipantView
            // A new view for a new track, so the module attaches it
            key={shown.videoTrackSid}
            style={StyleSheet.absoluteFill}
            trackIdentifier={{ participantSid: shown.sid, videoTrackSid: shown.videoTrackSid! }}
          />
        ) : (
          <View style={styles.person}>
            <ContactAvatar name={(shown && displayName(shown.identity)) || call.peerName} size={128} />
          </View>
        )}
      </View>

      <View
        {...behindPanel}
        style={[
          styles.top,
          { marginLeft: insets.left, marginRight: insets.right, paddingTop: insets.top + Spacing.three },
        ]}
      >
        {/* The notices below stay separate elements, so their live regions are announced */}
        <View accessible style={styles.heading}>
          <Text accessibilityRole="header" numberOfLines={2} style={styles.name}>
            {(shown && displayName(shown.identity)) || call.peerName}
          </Text>
          {isConnected ? (
            <Text style={styles.status}>{formatDuration(clock.duration)}</Text>
          ) : (
            <ActivityIndicator
              accessibilityLabel={t('common.loading')}
              color={theme.colors.white}
              style={styles.connecting}
            />
          )}
        </View>
        {!!call.notice && (
          <Text accessibilityLiveRegion="polite" style={styles.hint}>
            {call.notice}
          </Text>
        )}
        {isReconnectingShown ? (
          <View accessible accessibilityLiveRegion="polite" style={styles.reconnecting}>
            <ActivityIndicator color={RECONNECTING_ACCENT} size="small" />
            <Text style={styles.reconnectingText}>{t('call_message.trying_to_reconnect')}</Text>
          </View>
        ) : null}
        {isConnected && remotes.length === 0 && !isInviting && clock.endsIn <= AUTO_END_HINT_BEFORE ? (
          <Text accessibilityLiveRegion="polite" style={styles.hint}>
            {t('chat_message.no_participants_auto_end_call')}
          </Text>
        ) : null}
        {/* Accepted, but a patient who answered on the lock screen still has to unlock and enter the PIN */}
        {isConnected && remotes.length === 0 && clock.isWaitingForFirst && clock.endsIn > AUTO_END_HINT_BEFORE ? (
          <Text accessibilityLiveRegion="polite" style={styles.hint}>
            {t('call.waiting_to_join', { name: call.peerName })}
          </Text>
        ) : null}
      </View>

      {call.direction === 'outgoing' && isConnected ? (
        <Pressable
          {...behindPanel}
          accessibilityLabel={t('common.add_participants')}
          accessibilityRole="button"
          style={[styles.add, { right: insets.right + Spacing.two, top: insets.top + Spacing.two }]}
          onPress={() => setIsInviteOpen(true)}
        >
          <Icon color={theme.colors.white} name="person-add-alt-1" size={28} type="material" />
        </Pressable>
      ) : null}

      {isVideoOn ? (
        <View {...behindPanel} style={[styles.preview, { right: insets.right + Spacing.three, top: insets.top + 96 }]}>
          <Twilio.TwilioVideoLocalView applyZOrder enabled style={StyleSheet.absoluteFill} />
        </View>
      ) : null}

      <View
        {...behindPanel}
        style={[
          styles.bottom,
          {
            paddingBottom: insets.bottom + Spacing.four,
            paddingLeft: insets.left + Spacing.three,
            paddingRight: insets.right + Spacing.three,
          },
        ]}
      >
        {tiles.length > 0 && <ParticipantTiles tiles={tiles} />}
        {showCaptions && !!caption ? (
          <Text accessibilityLiveRegion="polite" style={styles.caption}>
            {caption}
          </Text>
        ) : null}
        <CallControls
          canShowCaptions={!isHealthWorker}
          isAudioOn={isAudioOn}
          isSpeakerOn={isSpeakerOn}
          isVideoOn={isVideoOn}
          showCaptions={showCaptions}
          onEnd={() => dispatch(endCall())}
          onToggleAudio={toggleAudio}
          onToggleCaptions={() => setShowCaptions(!showCaptions)}
          onToggleSpeaker={toggleSpeaker}
          onToggleVideo={toggleVideo}
        />
      </View>

      {/* Leaving the room goes through `leaveRoom()`, registered by `useTwilioRoom` while this is mounted */}
      <Twilio.TwilioVideo ref={twilio} {...roomEvents} />
      {isInviteOpen ? (
        <InvitePanel
          call={call}
          inRoom={remotes.map((remote) => remote.identity)}
          isVideo={call.isVideo || isVideoOn}
          onClose={() => setIsInviteOpen(false)}
        />
      ) : null}
    </View>
  );
}

const useStyles = makeStyles((theme) => ({
  container: {
    backgroundColor: CALL_BACKGROUND,
    flex: 1,
  },
  stage: {
    ...StyleSheet.absoluteFill,
  },
  person: {
    alignItems: 'center',
    flex: 1,
    justifyContent: 'center',
  },
  // Clear of the add-participants button in the top right corner, also when the name takes two lines
  top: {
    alignItems: 'center',
    gap: Spacing.one,
    paddingHorizontal: Spacing.six,
  },
  heading: {
    alignItems: 'center',
    gap: Spacing.one,
  },
  name: {
    color: theme.colors.white,
    fontSize: 24,
    textAlign: 'center',
    fontWeight: FontWeight.bold,
  },
  status: {
    color: '#E6E8EA',
    fontSize: 16,
  },
  connecting: {
    marginTop: Spacing.two,
  },
  hint: {
    backgroundColor: 'rgba(0,0,0,0.5)',
    borderRadius: 8,
    color: theme.colors.white,
    fontSize: 14,
    marginTop: Spacing.two,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
    textAlign: 'center',
  },
  reconnecting: {
    alignItems: 'center',
    backgroundColor: 'rgba(17,24,28,0.85)',
    borderColor: RECONNECTING_ACCENT,
    borderRadius: 999,
    borderWidth: 1,
    flexDirection: 'row',
    gap: Spacing.two,
    marginTop: Spacing.two,
    maxWidth: '100%',
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
  },
  reconnectingText: {
    color: theme.colors.white,
    flexShrink: 1,
    fontSize: 14,
    fontWeight: FontWeight.medium,
  },
  add: {
    alignItems: 'center',
    height: 48,
    justifyContent: 'center',
    position: 'absolute',
    width: 48,
  },
  preview: {
    borderColor: theme.colors.white,
    borderRadius: 12,
    borderWidth: 2,
    height: 160,
    overflow: 'hidden',
    position: 'absolute',
    width: 110,
  },
  bottom: {
    alignItems: 'center',
    bottom: 0,
    gap: Spacing.four,
    left: 0,
    position: 'absolute',
    right: 0,
  },
  caption: {
    backgroundColor: 'rgba(0,0,0,0.7)',
    borderRadius: 8,
    color: theme.colors.white,
    fontSize: 18,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
    textAlign: 'center',
  },
}));
