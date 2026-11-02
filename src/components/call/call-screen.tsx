import { Icon, Text, useTheme } from '@rneui/themed';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AccessibilityInfo, Modal, Pressable, Vibration, View } from 'react-native';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';

import { isCallingSupported } from '@/call/native';
import { startRingtone, stopRingtone } from '@/call/ringtone';
import { ActiveCall, CALL_BACKGROUND } from '@/components/call/active-call';
import { ContactAvatar } from '@/components/chat/contact-avatar';
import { FontWeight, Spacing } from '@/constants/theme';
import { type Call, callOptionsChanged, selectCall } from '@/store/call-slice';
import { acceptCall, declineCall, endCall } from '@/store/call-thunks';
import { useAppDispatch, useAppSelector } from '@/store/hooks';
import { makeStyles } from '@/theme/make-styles';
import { missedCallStatus } from '@/types/chat';

// Only while ringing in the app: the system call screen vibrates on its own
const RING_PATTERN = [0, 800, 1200];

// Long enough for the video views' removal to reach the screen before the modal's window goes, also when leaving the
// room holds Android's UI thread for a moment (stopping the camera)
const VIDEO_RELEASE_DELAY = 300;

const isRingingPhase = (call: Call) => call.phase === 'incoming' || call.phase === 'outgoing';

const CallColors = {
  background: '#E9EAF2',
  // 4.8:1 on the background (the old app's #3392D3 was 2.8:1)
  calling: '#0069B0',
  on: '#000000',
  off: '#858585',
};

type OptionProps = {
  icon: string;
  label: string;
  // The visible label is the state ("Video off"); screen readers get this name with on / off
  name: string;
  isOn: boolean;
  onPress: () => void;
};

function CallOption({ icon, label, name, isOn, onPress }: OptionProps) {
  const styles = useStyles();
  const { theme } = useTheme();

  return (
    <Pressable
      accessibilityLabel={name}
      accessibilityRole="switch"
      accessibilityState={{ checked: isOn }}
      style={({ pressed }) => [styles.option, pressed && styles.pressed]}
      onPress={onPress}
    >
      <View style={[styles.optionCircle, { backgroundColor: isOn ? CallColors.on : CallColors.off }]}>
        <Icon color={theme.colors.white} name={icon} size={24} type="feather" />
      </View>
      <Text maxFontSizeMultiplier={1.2} style={styles.optionLabel}>
        {label}
      </Text>
    </Pressable>
  );
}

type ActionProps = {
  icon: string;
  label: string;
  color: string;
  disabled?: boolean;
  onPress: () => void;
};

function CallAction({ icon, label, color, disabled, onPress }: ActionProps) {
  const styles = useStyles();
  const { theme } = useTheme();

  return (
    <Pressable
      accessibilityLabel={label}
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      disabled={disabled}
      style={({ pressed }) => [styles.action, (pressed || disabled) && styles.pressed]}
      onPress={onPress}
    >
      <View style={[styles.actionCircle, { backgroundColor: color }]}>
        <Icon color={theme.colors.white} name={icon} size={38} type="material" />
      </View>
      <Text maxFontSizeMultiplier={1.2} style={[styles.actionLabel, { color }]}>
        {label}
      </Text>
    </Pressable>
  );
}

function RingingCall({ call }: { call: Call }) {
  const styles = useStyles();
  const { theme } = useTheme();
  const { t } = useTranslation();
  const dispatch = useAppDispatch();
  const insets = useSafeAreaInsets();
  const isIncoming = call.phase === 'incoming';
  const { isVideoOn, isMuted, isSpeakerOn } = call.options;

  const unanswered = call.unanswered;
  const unansweredText = unanswered
    ? t(unanswered === 'busy' ? 'jitsi_call_busy' : missedCallStatus(call.isVideo))
    : undefined;

  useEffect(() => {
    if (unansweredText) {
      AccessibilityInfo.announceForAccessibility(`${call.peerName}, ${unansweredText}`);
      return;
    }

    AccessibilityInfo.announceForAccessibility(`${call.peerName}, ${t('video_call_starting')}`);
    startRingtone(isIncoming ? 'incoming' : 'outgoing');
    if (isIncoming) {
      Vibration.vibrate(RING_PATTERN, true);
    }

    return () => {
      stopRingtone();
      Vibration.cancel();
    };
  }, [call.peerName, isIncoming, t, unansweredText]);

  return (
    <View
      accessibilityViewIsModal
      style={[
        styles.ringing,
        {
          paddingBottom: insets.bottom,
          paddingLeft: insets.left,
          paddingRight: insets.right,
          paddingTop: insets.top + Spacing.five,
        },
      ]}
    >
      <View accessible style={[styles.section, styles.caller]}>
        <ContactAvatar name={call.peerName} size={112} />
        <Text
          adjustsFontSizeToFit
          accessibilityRole="header"
          maxFontSizeMultiplier={1.2}
          numberOfLines={2}
          style={styles.name}
        >
          {call.peerName}
        </Text>
        {unansweredText ? (
          <View style={styles.busy}>
            <Icon
              color={theme.colors.errorAccent}
              name={unanswered === 'busy' ? 'phone-disabled' : 'phone-missed'}
              size={22}
              type="material"
            />
            <Text style={styles.busyText}>{unansweredText}</Text>
          </View>
        ) : (
          <Text style={styles.calling}>{t('video_call_starting')}</Text>
        )}
      </View>

      <View style={[styles.section, styles.optionsSection]}>
        <View style={styles.options}>
          <CallOption
            icon={isVideoOn ? 'video' : 'video-off'}
            isOn={isVideoOn}
            label={t(isVideoOn ? 'video_on' : 'video_off')}
            name={t('call.camera')}
            onPress={() => dispatch(callOptionsChanged({ isVideoOn: !isVideoOn }))}
          />
          <CallOption
            icon={isSpeakerOn ? 'volume-2' : 'volume-x'}
            isOn={isSpeakerOn}
            label={t(isSpeakerOn ? 'speaker_on' : 'speaker_off')}
            name={t('call.speaker')}
            onPress={() => dispatch(callOptionsChanged({ isSpeakerOn: !isSpeakerOn }))}
          />
          <CallOption
            icon={isMuted ? 'mic-off' : 'mic'}
            isOn={!isMuted}
            label={t(isMuted ? 'mute' : 'unmute')}
            name={t('call.microphone')}
            onPress={() => dispatch(callOptionsChanged({ isMuted: !isMuted }))}
          />
        </View>
        {isIncoming && !isCallingSupported ? (
          <Text style={styles.devHint}>
            {"Expo Go can't join calls: use a development build (npx expo run:android)"}
          </Text>
        ) : null}
      </View>

      <View style={[styles.section, styles.actions]}>
        <CallAction
          color={theme.colors.errorAccent}
          icon="call-end"
          label={t(isIncoming ? 'decline_call' : 'end_call')}
          onPress={() => dispatch(isIncoming ? declineCall() : endCall())}
        />
        {isIncoming ? (
          <CallAction
            color={theme.colors.primary}
            disabled={!isCallingSupported}
            icon="call"
            label={t('accept_call')}
            onPress={() => dispatch(acceptCall())}
          />
        ) : null}
      </View>
    </View>
  );
}

export function CallScreen() {
  const styles = useStyles();
  const dispatch = useAppDispatch();
  const call = useAppSelector(selectCall);
  const isRinging = !!call && isRingingPhase(call);
  const [previousCall, setPreviousCall] = useState(call);
  const [isReleasingVideo, setIsReleasingVideo] = useState(false);

  // Android: closing the modal in the same frame as its Twilio video views (SurfaceViews) sometimes left the call's
  // last frame on screen over the app. A joined call's views are removed first, with the modal still up, then it closes.
  if (call !== previousCall) {
    setPreviousCall(call);
    setIsReleasingVideo(!call && !!previousCall && !isRingingPhase(previousCall));
  }

  useEffect(() => {
    if (!isReleasingVideo) {
      return;
    }

    const timer = setTimeout(() => setIsReleasingVideo(false), VIDEO_RELEASE_DELAY);

    return () => clearTimeout(timer);
  }, [isReleasingVideo]);

  // A modal gets Android's back button itself (`BackHandler` listeners don't run): set by `ActiveCall` while its
  // invite panel is open, so back closes the panel
  const closeOverlay = useRef<(() => void) | undefined>(undefined);
  const setCloseOverlay = (close: (() => void) | undefined) => {
    closeOverlay.current = close;
  };

  return (
    // Drawn under the status and navigation bars, with its own safe area: the app's insets don't fit a modal over
    // everything (offline, the connection bar sets the top inset to 0, which put the call under the status bar)
    <Modal
      navigationBarTranslucent
      statusBarTranslucent
      animationType="fade"
      supportedOrientations={['portrait']}
      visible={!!call || isReleasingVideo}
      onRequestClose={() => {
        if (call?.phase === 'incoming') {
          dispatch(declineCall());
        } else {
          closeOverlay.current?.();
        }
      }}
    >
      <SafeAreaProvider>
        {call ? (
          isRinging ? (
            <RingingCall call={call} />
          ) : (
            <ActiveCall call={call} onOverlayChange={setCloseOverlay} />
          )
        ) : isReleasingVideo ? (
          <View importantForAccessibility="no-hide-descendants" style={styles.released} />
        ) : null}
      </SafeAreaProvider>
    </Modal>
  );
}

const useStyles = makeStyles((theme) => ({
  released: {
    backgroundColor: CALL_BACKGROUND,
    flex: 1,
  },
  ringing: {
    backgroundColor: CallColors.background,
    flex: 1,
  },
  section: {
    alignItems: 'center',
    flex: 1,
    paddingHorizontal: Spacing.three,
  },
  caller: {
    gap: Spacing.three,
    justifyContent: 'center',
  },
  name: {
    color: theme.colors.text,
    fontSize: 48,
    paddingBottom: 10,
    textAlign: 'center',
  },
  calling: {
    color: CallColors.calling,
    fontSize: 20,
    paddingBottom: 10,
    textAlign: 'center',
  },
  busy: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: Spacing.one,
    paddingBottom: 10,
  },
  busyText: {
    color: theme.colors.error,
    fontSize: 20,
    fontWeight: FontWeight.bold,
  },
  // The caller block is centred in its third and, with a long name, runs past its bottom edge onto the options
  optionsSection: {
    paddingTop: Spacing.five,
  },
  options: {
    flexDirection: 'row',
  },
  option: {
    alignItems: 'center',
    gap: Spacing.one,
    width: 100,
  },
  optionCircle: {
    alignItems: 'center',
    borderRadius: 26,
    height: 52,
    justifyContent: 'center',
    width: 52,
  },
  optionLabel: {
    color: theme.colors.text,
    textAlign: 'center',
  },
  devHint: {
    color: theme.colors.text,
    fontSize: 14,
    marginTop: Spacing.three,
    textAlign: 'center',
  },
  actions: {
    flexDirection: 'row',
    justifyContent: 'center',
  },
  action: {
    alignItems: 'center',
    gap: Spacing.one,
    paddingHorizontal: 30,
  },
  actionCircle: {
    alignItems: 'center',
    borderRadius: 40,
    height: 80,
    justifyContent: 'center',
    width: 80,
  },
  // Bold from 18.7 px counts as large text: the red and blue labels are 3.8:1 / 3.9:1 on the grey background
  actionLabel: {
    fontSize: 19,
    fontWeight: FontWeight.bold,
    textAlign: 'center',
  },
  pressed: {
    opacity: 0.6,
  },
}));
