import { type FieldValues, useController } from 'react-hook-form';

import { PinInput, type PinInputProps } from '@/components/auth/pin-input';
import type { FormFieldProps } from '@/forms/use-text-field-controller';

type PinFieldProps<T extends FieldValues> = FormFieldProps<T> & PinInputProps;

// The cells stay uncontrolled: pass `ref` to clear or focus them
export function PinField<T extends FieldValues>({ control, name, onChange, ...props }: PinFieldProps<T>) {
  const {
    field: { onChange: setValue },
  } = useController({ control, name });

  return (
    <PinInput
      {...props}
      onChange={(value) => {
        setValue(value);
        onChange?.(value);
      }}
    />
  );
}
