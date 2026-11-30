import { type Control, type FieldPath, type FieldValues, useController } from 'react-hook-form';
import { useTranslation } from 'react-i18next';

export type FormFieldProps<T extends FieldValues> = {
  // Any transformed (output) type: schemas may trim or convert values
  control: Control<T, unknown, any>;
  name: FieldPath<T>;
};

export function useTextFieldController<T extends FieldValues>({ control, name }: FormFieldProps<T>) {
  const { t } = useTranslation();
  const { field, fieldState } = useController({ control, name });
  const errorMessage = fieldState.error?.message ? t(fieldState.error.message) : undefined;

  return {
    ref: field.ref,
    value: (field.value as string | undefined) ?? '',
    onChangeText: field.onChange,
    onBlur: field.onBlur,
    disabled: field.disabled,
    errorMessage,
    renderErrorMessage: !!errorMessage,
  };
}
