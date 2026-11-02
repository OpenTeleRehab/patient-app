import { useTheme } from '@rneui/themed';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { CallButton } from '@/components/call/call-button';
import { Spacing } from '@/constants/theme';

type CallControlsProps = {
  isAudioOn: boolean;
  isVideoOn: boolean;
  isSpeakerOn: boolean;
  showCaptions: boolean;
  canShowCaptions: boolean;
  onToggleAudio: () => void;
  onToggleVideo: () => void;
  onToggleSpeaker: () => void;
  onToggleCaptions: () => void;
  onEnd: () => void;
};

export function CallControls({
  isAudioOn,
  isVideoOn,
  isSpeakerOn,
  showCaptions,
  canShowCaptions,
  onToggleAudio,
  onToggleVideo,
  onToggleSpeaker,
  onToggleCaptions,
  onEnd,
}: CallControlsProps) {
  const { theme } = useTheme();
  const { t } = useTranslation();

  return (
    <>
      <View style={styles.controls}>
        <CallButton
          color={isAudioOn ? 'rgba(255,255,255,0.2)' : theme.colors.errorAccent}
          icon={isAudioOn ? 'mic' : 'mic-off'}
          label={t(isAudioOn ? 'unmute' : 'mute')}
          name={t('call.microphone')}
          selected={isAudioOn}
          style={styles.control}
          onPress={onToggleAudio}
        />
        <CallButton
          color={isVideoOn ? 'rgba(255,255,255,0.2)' : theme.colors.errorAccent}
          icon={isVideoOn ? 'videocam' : 'videocam-off'}
          label={t(isVideoOn ? 'video_on' : 'video_off')}
          name={t('call.camera')}
          selected={isVideoOn}
          style={styles.control}
          onPress={onToggleVideo}
        />
        <CallButton
          color={isSpeakerOn ? 'rgba(255,255,255,0.2)' : 'rgba(255,255,255,0.08)'}
          icon={isSpeakerOn ? 'volume-up' : 'volume-off'}
          label={t(isSpeakerOn ? 'speaker_on' : 'speaker_off')}
          name={t('call.speaker')}
          selected={isSpeakerOn}
          style={styles.control}
          onPress={onToggleSpeaker}
        />
        {canShowCaptions ? (
          <CallButton
            color={showCaptions ? 'rgba(255,255,255,0.2)' : 'rgba(255,255,255,0.08)'}
            icon={showCaptions ? 'closed-caption' : 'closed-caption-disabled'}
            label={t('call.captions')}
            selected={showCaptions}
            style={styles.control}
            onPress={onToggleCaptions}
          />
        ) : null}
      </View>
      <CallButton color={theme.colors.errorAccent} icon="call-end" label={t('end_call')} size="large" onPress={onEnd} />
    </>
  );
}

const styles = StyleSheet.create({
  // One row on every width: four 84 px buttons need 360 px, more than a 360 dp phone has inside the padding, so
  // they share the width instead of wrapping (at 320 dp each still has 66 px for its 56 px circle)
  controls: {
    alignSelf: 'stretch',
    flexDirection: 'row',
    gap: Spacing.two,
    justifyContent: 'center',
  },
  control: {
    flexBasis: 0,
    flexGrow: 1,
    maxWidth: 84,
  },
});
