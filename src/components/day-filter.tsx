import { Icon, Text, useTheme } from '@rneui/themed';
import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';

import { useDatePicker } from '@/components/date-picker';
import { FontWeight, Spacing } from '@/constants/theme';
import { makeStyles } from '@/theme/make-styles';

type DayFilterProps = {
  // Local day shown; none means no filter
  selected?: Date;
  onChange: (day: Date | undefined) => void;
  locale?: string;
};

const isSameDay = (a: Date, b: Date) =>
  a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();

// One day to narrow a list to: Today, or any day from the picker, and a clear (✕) button while one is set
export function DayFilter({ selected, onChange, locale }: DayFilterProps) {
  const { t } = useTranslation();
  const { theme } = useTheme();
  const styles = useStyles();
  const picker = useDatePicker({ title: t('phc.appointment.date') });
  const today = new Date();
  const isToday = !!selected && isSameDay(selected, today);
  const isOtherDay = !!selected && !isToday;
  const dateText = isOtherDay
    ? selected.toLocaleDateString(locale, { day: 'numeric', month: 'short', year: 'numeric' })
    : t('phc.appointment.date.placeholder');

  return (
    <View style={styles.row}>
      <Chip
        icon="today"
        isSelected={isToday}
        label={t('common.today')}
        onPress={() => onChange(isToday ? undefined : today)}
      />
      <Chip
        accessibilityLabel={`${t('phc.appointment.date')}, ${dateText}`}
        icon="calendar-month"
        isSelected={isOtherDay}
        label={dateText}
        trailingIcon="arrow-drop-down"
        onPress={() => picker.open(selected ?? today, onChange)}
      />
      {selected ? (
        <Pressable
          accessibilityLabel={`${t('phc.appointment.button.reset')}, ${t('phc.appointment.filter')}`}
          accessibilityRole="button"
          hitSlop={4}
          style={({ pressed }) => [styles.clear, pressed && styles.pressed]}
          onPress={() => onChange(undefined)}
        >
          <Icon color={theme.colors.text} name="close" size={20} type="material" />
        </Pressable>
      ) : null}
      {picker.dialog}
    </View>
  );
}

type ChipProps = {
  label: string;
  icon: string;
  isSelected: boolean;
  onPress: () => void;
  trailingIcon?: string;
  accessibilityLabel?: string;
};

function Chip({ label, icon, isSelected, onPress, trailingIcon, accessibilityLabel }: ChipProps) {
  const { theme } = useTheme();
  const styles = useStyles();
  const color = isSelected ? theme.colors.white : theme.colors.text;

  return (
    <Pressable
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityRole="button"
      accessibilityState={{ selected: isSelected }}
      style={({ pressed }) => [styles.chip, isSelected && styles.chipSelected, pressed && styles.pressed]}
      onPress={onPress}
    >
      {/* A tick on the selected chip, so it isn't told by its fill alone */}
      <Icon color={color} name={isSelected ? 'check' : icon} size={18} type="material" />
      <Text style={[styles.chipText, { color }]}>{label}</Text>
      {trailingIcon ? <Icon color={color} name={trailingIcon} size={20} type="material" /> : null}
    </Pressable>
  );
}

const useStyles = makeStyles((theme) => ({
  row: {
    alignItems: 'center',
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.two,
  },
  chip: {
    alignItems: 'center',
    backgroundColor: theme.colors.white,
    borderColor: theme.colors.controlBorder,
    borderRadius: 999,
    borderWidth: 1,
    flexDirection: 'row',
    flexShrink: 1,
    gap: Spacing.one,
    minHeight: 44,
    paddingHorizontal: Spacing.three - Spacing.one,
  },
  chipSelected: {
    backgroundColor: theme.colors.primary,
    borderColor: theme.colors.primary,
  },
  chipText: {
    flexShrink: 1,
    fontSize: 14,
    fontWeight: FontWeight.medium,
  },
  // Icon only, so a chosen date and the clear button fit one line on a phone; screen readers hear "Reset, Filter"
  clear: {
    alignItems: 'center',
    backgroundColor: theme.colors.white,
    borderColor: theme.colors.controlBorder,
    borderRadius: 22,
    borderWidth: 1,
    height: 44,
    justifyContent: 'center',
    width: 44,
  },
  pressed: {
    opacity: 0.7,
  },
}));
