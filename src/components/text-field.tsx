import { Input, type InputProps, useTheme } from '@rneui/themed';
import { type Ref, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AccessibilityInfo, type TextInputInstance } from 'react-native';

import { FieldLabel } from '@/components/field-label';
import { useFieldStyles } from '@/components/field-styles';
import { PlaceholderFontSize } from '@/constants/theme';
import { makeStyles } from '@/theme/make-styles';

export type TextFieldProps = Omit<InputProps, 'ref'> & {
  ref?: Ref<TextInputInstance>;
  // Draws "<label> *"; screen readers hear "<label>, Required" rather than "star"
  required?: boolean;
};

export function TextField({
  ref,
  containerStyle,
  inputContainerStyle,
  inputStyle,
  labelStyle,
  required,
  rightIconContainerStyle,
  ...props
}: TextFieldProps) {
  const { t } = useTranslation();
  const { errorMessage, disabled, onFocus, onBlur, renderErrorMessage } = props;
  const [isFocused, setIsFocused] = useState(false);
  const fieldStyles = useFieldStyles();
  const styles = useStyles();
  const { theme } = useTheme();

  // A validation message appearing under the field is otherwise silent for screen reader users
  useEffect(() => {
    if (errorMessage) {
      AccessibilityInfo.announceForAccessibility(errorMessage);
    }
  }, [errorMessage]);

  return (
    <Input
      // RNE's Input instance has the same focus() / blur() / clear() as a TextInput
      ref={ref as never}
      accessibilityLabel={
        typeof props.label === 'string'
          ? required
            ? `${props.label}, ${t('common.required')}`
            : props.label
          : undefined
      }
      placeholderTextColor={theme.colors.placeholder}
      {...props}
      containerStyle={[fieldStyles.container, styles.container, containerStyle]}
      disabledInputStyle={styles.disabled}
      // `renderErrorMessage={false}`: the screen shows the message elsewhere (PhoneNumberInput, under the code + number
      // row). RNE still prints a message it's given, so it isn't: the field only turns red and announces it.
      errorMessage={renderErrorMessage === false ? undefined : errorMessage}
      errorStyle={styles.error}
      inputContainerStyle={[
        fieldStyles.box,
        isFocused && fieldStyles.boxFocused,
        !!errorMessage && fieldStyles.boxError,
        disabled && fieldStyles.boxDisabled,
        inputContainerStyle,
      ]}
      // Our fields are all controlled, so `value` tells when the placeholder shows
      inputStyle={[
        !props.multiline && styles.singleLine,
        !props.value && !!props.placeholder && styles.placeholder,
        inputStyle,
      ]}
      // An element, so the "*" can be red; RNE then draws it as given, without labelStyle
      label={
        typeof props.label === 'string' ? (
          <FieldLabel required={required} style={labelStyle}>
            {props.label}
          </FieldLabel>
        ) : (
          props.label
        )
      }
      labelStyle={[fieldStyles.label, labelStyle]}
      // RNE keeps an empty error line under every field unless told otherwise, which spaced fields without an
      // error (read-only ones) far apart: only make room when there's a message
      renderErrorMessage={renderErrorMessage ?? !!errorMessage}
      rightIconContainerStyle={[styles.icon, rightIconContainerStyle]}
      // Wrapped, not replaced: form fields pass onBlur for validation
      onBlur={(event) => {
        setIsFocused(false);
        onBlur?.(event);
      }}
      onFocus={(event) => {
        setIsFocused(true);
        onFocus?.(event);
      }}
    />
  );
}

const useStyles = makeStyles((theme) => ({
  container: {
    paddingHorizontal: 0,
  },
  error: {
    marginHorizontal: 0,
  },
  // Android's own input padding made the field's height follow the font size, so an empty field (the smaller
  // placeholder font) was shorter than a filled one or a select beside it; without it every field is the box's 44
  singleLine: {
    paddingVertical: 0,
  },
  placeholder: {
    fontSize: PlaceholderFontSize,
  },
  // RNE's icon container is 40 tall with 4 vertical margin (48), which made a field with an icon (select caret,
  // calendar, password eye) taller than the 44 box of one without
  icon: {
    marginVertical: 0,
  },
  // In the text colour rather than RNE's half opacity or a grey, which read like a placeholder: a read-only value
  // must not look empty. The flat, borderless fill is what says it can't be edited.
  disabled: {
    color: theme.colors.text,
    opacity: 1,
  },
}));
