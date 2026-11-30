import { Icon } from '@rneui/themed';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import { isCallingSupported } from '@/call/native';
import { useCanSync } from '@/session/use-session';
import { selectCall } from '@/store/call-slice';
import { startCall } from '@/store/call-thunks';
import { selectChatAuth } from '@/store/chat-connection-slice';
import { useAppDispatch, useAppSelector } from '@/store/hooks';

export function CallHeaderButtons({ rid }: { rid: string }) {
  const { t } = useTranslation();
  const dispatch = useAppDispatch();
  const canSync = useCanSync();
  const isChatLoggedIn = !!useAppSelector(selectChatAuth);
  const hasCall = !!useAppSelector(selectCall);
  const isDisabled = !canSync || !isChatLoggedIn || hasCall;

  if (!isCallingSupported) {
    return null;
  }

  const button = (isVideo: boolean) => (
    <Pressable
      accessibilityLabel={t(isVideo ? 'chat_message.video_call' : 'chat_message.audio_call')}
      accessibilityRole="button"
      accessibilityState={{ disabled: isDisabled }}
      disabled={isDisabled}
      style={[styles.button, isDisabled && styles.disabled]}
      onPress={() => dispatch(startCall({ rid, isVideo }))}
    >
      <Icon color="#FFFFFF" name={isVideo ? 'videocam' : 'call'} size={26} type="material" />
    </Pressable>
  );

  return (
    <View style={styles.row}>
      {button(false)}
      {button(true)}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
  },
  button: {
    alignItems: 'center',
    height: 44,
    justifyContent: 'center',
    width: 44,
  },
  disabled: {
    opacity: 0.5,
  },
});
