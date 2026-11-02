import { useTheme } from '@rneui/themed';
import type { Ref } from 'react';
import { OtpInput, type OtpInputRef } from 'react-native-otp-entry';

import { makeStyles } from '@/theme/make-styles';

export const PIN_LENGTH = 4;

export type PinInputProps = {
  ref?: Ref<OtpInputRef>;
  length?: number;
  masked?: boolean;
  hasError?: boolean;
  isOneTimeCode?: boolean;
  autoFocus?: boolean;
  disabled?: boolean;
  onFilled?: (value: string) => void;
  onChange?: (value: string) => void;
  onFocus?: () => void;
  accessibilityLabel?: string;
};

export function PinInput({
  ref,
  length = PIN_LENGTH,
  masked = false,
  hasError = false,
  isOneTimeCode = false,
  autoFocus = false,
  disabled = false,
  onFilled,
  onChange,
  onFocus,
  accessibilityLabel,
}: PinInputProps) {
  const { theme } = useTheme();
  const styles = useStyles();

  return (
    <OtpInput
      ref={ref}
      autoFocus={autoFocus}
      disabled={disabled}
      focusColor={hasError ? theme.colors.errorAccent : theme.colors.primary}
      numberOfDigits={length}
      secureTextEntry={masked}
      textInputProps={{
        accessibilityLabel,
        ...(isOneTimeCode && { textContentType: 'oneTimeCode', autoComplete: 'sms-otp' }),
      }}
      textProps={{ maxFontSizeMultiplier: 1.4 }}
      theme={{
        containerStyle: { ...styles.container, width: length * 58 },
        pinCodeContainerStyle: { ...styles.cell, ...(hasError && styles.cellError) },
        focusedPinCodeContainerStyle: hasError ? styles.cellError : styles.cellActive,
        filledPinCodeContainerStyle: hasError ? styles.cellError : styles.cellActive,
        pinCodeTextStyle: { ...styles.text, ...(masked && styles.textMasked), ...(hasError && styles.textError) },
        focusStickStyle: styles.cursor,
      }}
      type="numeric"
      onFilled={onFilled}
      onFocus={onFocus}
      onTextChange={onChange}
    />
  );
}

const useStyles = makeStyles((theme) => ({
  container: {
    alignSelf: 'center',
    height: 70,
  },
  cell: {
    backgroundColor: 'transparent',
    borderColor: theme.colors.inputBorder,
    borderRadius: 5,
    borderWidth: 1,
    height: 60,
    width: 48,
  },
  cellActive: {
    borderColor: theme.colors.primary,
  },
  cellError: {
    borderColor: theme.colors.errorAccent,
  },
  text: {
    color: theme.colors.primary,
    fontSize: 24,
  },
  textMasked: {
    fontSize: 36,
  },
  textError: {
    color: theme.colors.error,
  },
  cursor: {
    backgroundColor: theme.colors.primary,
  },
}));
