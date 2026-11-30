import { type FieldValues, useController } from 'react-hook-form';
import { useTranslation } from 'react-i18next';

import { SelectField, type SelectOption } from '@/components/select-field';
import type { FormFieldProps } from '@/forms/use-text-field-controller';

type FormSelectFieldProps<T extends FieldValues, V extends string | number> = FormFieldProps<T> & {
  label: string;
  required?: boolean;
  options: SelectOption<V>[];
  sheetHeight?: number;
  disabled?: boolean;
  placeholder?: string;
  onChange?: (value: V) => void;
};

export function FormSelectField<T extends FieldValues, V extends string | number>({
  control,
  name,
  label,
  required,
  options,
  sheetHeight,
  disabled,
  placeholder,
  onChange: onPicked,
}: FormSelectFieldProps<T, V>) {
  const { t } = useTranslation();
  const {
    field: { value, onChange },
    fieldState: { error },
  } = useController({ control, name });
  const errorMessage = error?.message ? t(error.message) : undefined;

  return (
    <SelectField
      disabled={disabled}
      errorMessage={errorMessage}
      label={label}
      options={options}
      placeholder={placeholder}
      required={required}
      sheetHeight={sheetHeight}
      value={value as V | undefined}
      onChange={(picked) => {
        onChange(picked);
        onPicked?.(picked);
      }}
    />
  );
}
