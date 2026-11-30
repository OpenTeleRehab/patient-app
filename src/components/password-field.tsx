import { Icon, useTheme } from '@rneui/themed';
import { useState } from 'react';
import type { FieldValues } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { StyleSheet } from 'react-native';

import { TextField, type TextFieldProps } from '@/components/text-field';
import { type FormFieldProps, useTextFieldController } from '@/forms/use-text-field-controller';

type PasswordFieldProps<T extends FieldValues> = FormFieldProps<T> &
  Omit<TextFieldProps, 'ref' | 'value' | 'onChangeText' | 'onBlur' | 'errorMessage' | 'renderErrorMessage'>;

export function PasswordField<T extends FieldValues>({ control, name, ...props }: PasswordFieldProps<T>) {
  const { t } = useTranslation();
  const { theme } = useTheme();
  const [isVisible, setIsVisible] = useState(false);
  const fieldProps = useTextFieldController({ control, name });
  // The label says what pressing does, so screen readers hear the current state too
  const toggleLabel = isVisible ? t('common.password.hide') : t('common.password.show');

  return (
    <TextField
      autoCapitalize="none"
      autoComplete="current-password"
      autoCorrect={false}
      textContentType="password"
      {...props}
      rightIcon={
        <Icon
          accessibilityLabel={toggleLabel}
          accessibilityRole="button"
          color={theme.colors.grey}
          containerStyle={styles.toggle}
          hitSlop={8}
          name={isVisible ? 'visibility-off' : 'visibility'}
          size={24}
          type="material"
          onPress={() => setIsVisible((visible) => !visible)}
        />
      }
      secureTextEntry={!isVisible}
      {...fieldProps}
      disabled={props.disabled || fieldProps.disabled}
    />
  );
}

const styles = StyleSheet.create({
  // A 44×44 touch target around the 24 px icon
  toggle: {
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 44,
    minWidth: 44,
  },
});
