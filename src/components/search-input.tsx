import { Icon, useTheme } from '@rneui/themed';
import { useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { type StyleProp, TextInput, type TextInputInstance, View, type ViewStyle } from 'react-native';

import { FieldRadius, PlaceholderFontSize, Spacing } from '@/constants/theme';
import { makeStyles } from '@/theme/make-styles';

type SearchInputProps = {
  value: string;
  onChangeText: (text: string) => void;
  style?: StyleProp<ViewStyle>;
};

const MAX_FONT_SCALE = 1.4;

export function SearchInput({ value, onChangeText, style }: SearchInputProps) {
  const styles = useStyles();
  const { theme } = useTheme();
  const { t } = useTranslation();
  const input = useRef<TextInputInstance>(null);

  return (
    <View style={[styles.search, style]}>
      <Icon color={theme.colors.grey} name="search" size={22} type="material" />
      <TextInput
        ref={input}
        accessibilityLabel={t('common.search')}
        autoCapitalize="none"
        autoCorrect={false}
        maxFontSizeMultiplier={MAX_FONT_SCALE}
        placeholder={t('common.search')}
        placeholderTextColor={theme.colors.placeholder}
        returnKeyType="search"
        style={[styles.input, !value && styles.placeholder]}
        value={value}
        onChangeText={onChangeText}
      />
      {value ? (
        <Icon
          accessibilityLabel={t('common.clear')}
          accessibilityRole="button"
          color={theme.colors.grey}
          containerStyle={styles.clear}
          name="cancel"
          size={20}
          type="material"
          onPress={() => {
            onChangeText('');
            input.current?.focus();
          }}
        />
      ) : null}
    </View>
  );
}

const useStyles = makeStyles((theme) => ({
  search: {
    alignItems: 'center',
    backgroundColor: theme.colors.fieldBackground,
    borderColor: theme.colors.fieldBorder,
    borderRadius: FieldRadius,
    borderWidth: 1,
    flexDirection: 'row',
    gap: Spacing.two,
    paddingLeft: Spacing.two,
  },
  input: {
    color: theme.colors.text,
    flex: 1,
    fontSize: 16,
    minHeight: 44,
    paddingVertical: Spacing.one,
  },
  placeholder: {
    fontSize: PlaceholderFontSize,
  },
  // 44×44 touch target around the small icon
  clear: {
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 44,
    minWidth: 44,
  },
}));
