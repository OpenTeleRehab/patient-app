import { Icon, useTheme } from '@rneui/themed';
import { useFocusEffect } from 'expo-router';
import * as Speech from 'expo-speech';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet } from 'react-native';

import { alert } from '@/confirm';
import { useAppSelector } from '@/store/hooks';
import { selectLanguages } from '@/store/language-slice';
import { selectLanguageId } from '@/store/translation-slice';

type ReadAloudButtonProps = {
  texts: string[];
  color?: string;
};

export function ReadAloudButton({ texts, color }: ReadAloudButtonProps) {
  const { t } = useTranslation();
  const { theme } = useTheme();
  const languageId = useAppSelector(selectLanguageId);
  const languageCode = useAppSelector(selectLanguages).find((language) => language.id === languageId)?.code;
  const [isSpeaking, setIsSpeaking] = useState(false);
  // Each read gets an id, so callbacks from a stopped read don't touch a newer one
  const readId = useRef(0);

  const stop = useCallback(() => {
    readId.current += 1;
    setIsSpeaking(false);
    Speech.stop();
  }, []);

  useFocusEffect(useCallback(() => stop, [stop]));
  useEffect(() => stop, [stop]);

  const findVoice = async () => {
    if (!languageCode) {
      return undefined;
    }

    const voices = await Speech.getAvailableVoicesAsync();

    return voices.find((voice) => voice.language.toLowerCase().startsWith(languageCode.toLowerCase()));
  };

  const read = async () => {
    if (isSpeaking) {
      stop();
      return;
    }

    const id = (readId.current += 1);
    const voice = await findVoice();

    if (languageCode && !voice) {
      await alert({ variant: 'info', title: t('tts_message.no_voice_supported') });
      if (readId.current !== id) {
        return;
      }
    }

    // Only the read that's still current may update the button
    const finish = () => {
      if (readId.current === id) {
        setIsSpeaking(false);
      }
    };

    setIsSpeaking(true);
    texts.forEach((sentence, index) => {
      const isLast = index === texts.length - 1;

      Speech.speak(sentence.slice(0, Speech.maxSpeechInputLength), {
        language: voice?.language ?? languageCode,
        voice: voice?.identifier,
        onDone: isLast ? finish : undefined,
        onError: finish,
      });
    });
  };

  return (
    <Icon
      accessibilityLabel={isSpeaking ? t('common.stop_reading') : t('common.read_aloud')}
      accessibilityRole="button"
      color={color ?? theme.colors.text}
      containerStyle={styles.button}
      name={isSpeaking ? 'stop-circle' : 'volume-up'}
      size={28}
      type="material"
      onPress={read}
    />
  );
}

const styles = StyleSheet.create({
  // A 44×44 touch target
  button: {
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 44,
    minWidth: 44,
  },
});
