import { Icon, useTheme } from '@rneui/themed';
import { Pressable } from 'react-native';

import { makeStyles } from '@/theme/make-styles';

// Disabled, it's grey rather than faded: the arrow stays readable (the theme grey on the light grey, 4.7:1) while
// clearly not pressable
export function PagerButton({
  icon,
  label,
  disabled,
  onPress,
}: {
  icon: string;
  label: string;
  disabled?: boolean;
  onPress: () => void;
}) {
  const styles = useStyles();
  const { theme } = useTheme();

  return (
    <Pressable
      accessibilityLabel={label}
      accessibilityRole="button"
      accessibilityState={{ disabled: !!disabled }}
      disabled={disabled}
      hitSlop={4}
      style={({ pressed }) => [styles.round, disabled && styles.disabled, pressed && styles.pressed]}
      onPress={onPress}
    >
      <Icon color={disabled ? theme.colors.grey : theme.colors.primary} name={icon} size={24} type="font-awesome" />
    </Pressable>
  );
}

const useStyles = makeStyles((theme) => ({
  round: {
    alignItems: 'center',
    backgroundColor: theme.colors.white,
    borderColor: theme.colors.primary,
    borderRadius: 24,
    borderWidth: 1.5,
    height: 48,
    justifyContent: 'center',
    width: 48,
  },
  disabled: {
    backgroundColor: theme.colors.fieldBackground,
    borderColor: theme.colors.fieldBorder,
  },
  pressed: {
    opacity: 0.7,
  },
}));
