import type { FieldValues } from 'react-hook-form';
import { StyleSheet } from 'react-native';

import { TextField } from '@/components/text-field';
import { type FormFieldProps, useTextFieldController } from '@/forms/use-text-field-controller';
import { keepPhoneCharacters } from '@/utils/phone-number';

type PhoneNumberInputProps<T extends FieldValues> = FormFieldProps<T> & {
  // Keeps a leading +, so a number pasted or autofilled with its country code can be told from a national one
  allowInternational?: boolean;
  placeholder?: string;
  accessibilityLabel?: string;
};

// No label or error text: the screen shows the error under the code + number row; the field still turns red and
// announces it
export function PhoneNumberInput<T extends FieldValues>({
  allowInternational = false,
  control,
  name,
  ...props
}: PhoneNumberInputProps<T>) {
  const fieldProps = useTextFieldController({ control, name });

  return (
    <TextField
      autoComplete="tel-national"
      keyboardType="phone-pad"
      textContentType="telephoneNumber"
      {...props}
      {...fieldProps}
      containerStyle={styles.container}
      renderErrorMessage={false}
      onChangeText={(text) =>
        fieldProps.onChangeText(allowInternational ? keepPhoneCharacters(text) : text.replace(/\D/g, ''))
      }
    />
  );
}

const styles = StyleSheet.create({
  container: {
    marginBottom: 0,
  },
});
