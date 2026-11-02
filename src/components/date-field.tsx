import { Icon, Text, useTheme } from '@rneui/themed';
import { type FieldValues, useController } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';

import { useDatePicker } from '@/components/date-picker';
import { useFieldStyles } from '@/components/field-styles';
import { TextField } from '@/components/text-field';
import { Spacing } from '@/constants/theme';
import type { FormFieldProps } from '@/forms/use-text-field-controller';
import { makeStyles } from '@/theme/make-styles';
import { formatAge, formatClockTime, formatDate, formatTime, parseDate } from '@/utils/date';

type DateFieldProps<T extends FieldValues> = FormFieldProps<T> & {
  label: string;
  required?: boolean;
  // 'date' holds DD/MM/YYYY; 'time' holds HH:mm (24 h) and shows the local 12 h time
  mode?: 'date' | 'time';
  placeholder?: string;
  minimumDate?: Date;
  maximumDate?: Date;
  showAge?: boolean;
  // The line under the field, with the age as `${value}`
  ageKey?: 'age.dob' | 'phc.patient.age';
  onPicked?: (value: string) => void;
};

const parseTime = (value?: string) => {
  const match = value ? /^(\d{2}):(\d{2})$/.exec(value) : null;

  if (!match) {
    return undefined;
  }

  const date = new Date();

  date.setHours(Number(match[1]), Number(match[2]), 0, 0);
  return date;
};

export function DateField<T extends FieldValues>({
  control,
  name,
  label,
  required,
  mode = 'date',
  placeholder,
  minimumDate,
  maximumDate,
  showAge,
  ageKey = 'phc.patient.age',
  onPicked,
}: DateFieldProps<T>) {
  const { t } = useTranslation();
  const { theme } = useTheme();
  const styles = useStyles();
  const fieldStyles = useFieldStyles();
  const {
    field: { value, onChange, onBlur },
    fieldState: { error },
  } = useController({ control, name });
  const picker = useDatePicker({ title: label, mode, minimumDate, maximumDate });

  const date = mode === 'time' ? parseTime(value as string | undefined) : parseDate(value as string | undefined);
  const shown = mode === 'time' && date ? formatClockTime(date) : ((value as string | undefined) ?? '');
  const age = showAge && mode === 'date' ? formatAge(date) : undefined;
  const errorMessage = error?.message ? t(error.message) : undefined;
  const today = new Date();

  const choose = (picked: Date) => {
    const newValue = mode === 'time' ? formatTime(picked) : formatDate(picked);

    onChange(newValue);
    onPicked?.(newValue);
    onBlur();
  };

  const open = () => picker.open(date ?? today, choose);

  return (
    <View>
      {/* A read-only TextField, so the date field is exactly as tall as the others; the Pressable takes the taps and is
          what screen readers see */}
      <Pressable
        accessibilityLabel={required ? `${label}, ${t('common.required')}` : label}
        accessibilityRole="button"
        // The drawn field (with its error line) is hidden from screen readers, so the error goes in the value
        accessibilityValue={{ text: [shown || placeholder, age, errorMessage].filter(Boolean).join(', ') }}
        onPress={open}
      >
        {({ pressed }) => (
          <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" pointerEvents="none">
            <TextField
              containerStyle={age ? styles.withAge : null}
              editable={false}
              errorMessage={errorMessage}
              inputContainerStyle={pressed ? fieldStyles.boxFocused : null}
              label={label}
              placeholder={placeholder}
              renderErrorMessage={!!errorMessage}
              required={required}
              rightIcon={
                <Icon
                  color={theme.colors.placeholder}
                  name={mode === 'time' ? 'clock-outline' : 'calendar-month'}
                  type="material-community"
                />
              }
              value={shown}
            />
          </View>
        )}
      </Pressable>
      {/* Already in the field's accessibility value */}
      {age ? (
        <Text accessibilityElementsHidden importantForAccessibility="no" style={styles.age}>
          {t(ageKey, { value: age })}
        </Text>
      ) : null}

      {picker.dialog}
    </View>
  );
}

const useStyles = makeStyles((theme) => ({
  // The field's bottom margin goes under the age line instead
  withAge: {
    marginBottom: 0,
  },
  age: {
    color: theme.colors.textSecondary,
    fontSize: 14,
    marginBottom: 12,
    marginTop: Spacing.one,
  },
}));
