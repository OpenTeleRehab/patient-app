import type { FieldValues } from 'react-hook-form';

import { TextField, type TextFieldProps } from '@/components/text-field';
import { type FormFieldProps, useTextFieldController } from '@/forms/use-text-field-controller';

type EmailFieldProps<T extends FieldValues> = FormFieldProps<T> &
  Omit<TextFieldProps, 'ref' | 'value' | 'onChangeText' | 'onBlur' | 'errorMessage' | 'renderErrorMessage'>;

export function EmailField<T extends FieldValues>({ control, name, ...props }: EmailFieldProps<T>) {
  const fieldProps = useTextFieldController({ control, name });

  return (
    <TextField
      autoCapitalize="none"
      autoComplete="email"
      autoCorrect={false}
      inputMode="email"
      keyboardType="email-address"
      textContentType="emailAddress"
      {...props}
      {...fieldProps}
      disabled={props.disabled || fieldProps.disabled}
    />
  );
}
