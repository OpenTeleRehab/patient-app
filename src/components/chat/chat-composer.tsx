import { Icon, useTheme } from '@rneui/themed';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';

import { FieldRadius, PlaceholderFontSize, Spacing } from '@/constants/theme';
import { makeStyles } from '@/theme/make-styles';

type ChatComposerProps = {
  onSend: (text: string) => void;
  onAttach: () => void;
  bottomInset: number;
};

export function ChatComposer({ onSend, onAttach, bottomInset }: ChatComposerProps) {
  const styles = useStyles();
  const { theme } = useTheme();
  const { t } = useTranslation();
  const [text, setText] = useState('');
  const canSend = text.trim().length > 0;

  const send = () => {
    if (canSend) {
      onSend(text.trim());
      setText('');
    }
  };

  return (
    <View style={[styles.container, { paddingBottom: bottomInset + Spacing.two }]}>
      <Pressable
        accessibilityLabel={t('common.attach.photos')}
        accessibilityRole="button"
        hitSlop={4}
        style={styles.button}
        onPress={onAttach}
      >
        <Icon color={theme.colors.grey} name="paperclip" size={24} type="feather" />
      </Pressable>
      <TextInput
        multiline
        accessibilityLabel={t('placeholder.type.message')}
        maxFontSizeMultiplier={1.4}
        placeholder={t('placeholder.type.message')}
        placeholderTextColor={theme.colors.placeholder}
        selectionColor={theme.colors.primary}
        style={[styles.input, !text && styles.placeholder]}
        value={text}
        onChangeText={setText}
      />
      <Pressable
        accessibilityLabel={t('chat_message.send')}
        accessibilityRole="button"
        accessibilityState={{ disabled: !canSend }}
        disabled={!canSend}
        hitSlop={4}
        style={styles.button}
        onPress={send}
      >
        <Icon color={canSend ? theme.colors.primary : theme.colors.fieldBorder} name="send" size={26} type="material" />
      </Pressable>
    </View>
  );
}

const useStyles = makeStyles((theme) => ({
  container: {
    alignItems: 'flex-end',
    backgroundColor: theme.colors.white,
    borderTopColor: theme.colors.inputBackground,
    borderTopWidth: StyleSheet.hairlineWidth,
    flexDirection: 'row',
    gap: Spacing.one,
    paddingHorizontal: Spacing.two,
    paddingTop: Spacing.two,
  },
  button: {
    alignItems: 'center',
    height: 44,
    justifyContent: 'center',
    width: 44,
  },
  input: {
    backgroundColor: theme.colors.fieldBackground,
    borderColor: theme.colors.fieldBorder,
    borderRadius: FieldRadius,
    borderWidth: 1,
    color: theme.colors.text,
    flex: 1,
    fontSize: 16,
    maxHeight: 120,
    minHeight: 44,
    paddingHorizontal: Spacing.three,
    paddingVertical: 10,
  },
  placeholder: {
    fontSize: PlaceholderFontSize,
  },
}));
