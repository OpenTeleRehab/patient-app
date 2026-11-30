import { Icon, Text, useTheme } from '@rneui/themed';
import { Pressable, type StyleProp, View, type ViewStyle } from 'react-native';

import { Spacing } from '@/constants/theme';
import { makeStyles } from '@/theme/make-styles';

type CallButtonProps = {
  icon: string;
  label: string;
  // For a toggle whose visible label is its state ("Video off"): the stable name, with the state as on / off
  name?: string;
  onPress: () => void;
  color: string;
  size?: 'large' | 'small';
  selected?: boolean;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
};

// Label under the icon, so it's never an icon alone
export function CallButton({
  icon,
  label,
  name,
  onPress,
  color,
  size = 'small',
  selected,
  disabled,
  style,
}: CallButtonProps) {
  const styles = useStyles();
  const { theme } = useTheme();
  const diameter = size === 'large' ? 72 : 56;

  return (
    <Pressable
      accessibilityLabel={name ?? label}
      accessibilityRole={selected === undefined ? 'button' : 'switch'}
      accessibilityState={{ disabled, checked: selected }}
      disabled={disabled}
      style={({ pressed }) => [styles.container, style, (pressed || disabled) && styles.dimmed]}
      onPress={onPress}
    >
      <View style={[styles.circle, { backgroundColor: color, height: diameter, width: diameter }]}>
        <Icon color={theme.colors.white} name={icon} size={size === 'large' ? 36 : 26} type="material" />
      </View>
      <Text maxFontSizeMultiplier={1.2} numberOfLines={2} style={styles.label}>
        {label}
      </Text>
    </Pressable>
  );
}

const useStyles = makeStyles((theme) => ({
  container: {
    alignItems: 'center',
    gap: Spacing.one,
    width: 84,
  },
  dimmed: {
    opacity: 0.6,
  },
  circle: {
    alignItems: 'center',
    borderRadius: 40,
    justifyContent: 'center',
  },
  label: {
    color: theme.colors.white,
    fontSize: 13,
    textAlign: 'center',
  },
}));
