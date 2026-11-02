import { Text } from '@rneui/themed';
import { Pressable, type StyleProp, type TextStyle, type ViewStyle } from 'react-native';

import { FontWeight } from '@/constants/theme';
import { makeStyles } from '@/theme/make-styles';

type LinkTextProps = {
  label: string;
  onPress: () => void;
  bold?: boolean;
  accessibilityHint?: string;
  style?: StyleProp<ViewStyle>;
  textStyle?: StyleProp<TextStyle>;
};

// Text-sized links are short: extend the touch area towards 44pt
const hitSlop = { top: 12, bottom: 12, left: 8, right: 8 };

export function LinkText({ label, onPress, bold, accessibilityHint, style, textStyle }: LinkTextProps) {
  const styles = useStyles();

  return (
    <Pressable
      accessibilityHint={accessibilityHint}
      accessibilityLabel={label}
      accessibilityRole="link"
      hitSlop={hitSlop}
      style={style}
      onPress={onPress}
    >
      <Text style={[bold ? styles.bold : styles.hyperlink, textStyle]}>{label}</Text>
    </Pressable>
  );
}

const useStyles = makeStyles((theme) => ({
  hyperlink: {
    color: theme.colors.primary,
    textDecorationLine: 'underline',
  },
  bold: {
    color: theme.colors.primary,
    fontWeight: FontWeight.bold,
  },
}));
