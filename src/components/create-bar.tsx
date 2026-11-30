import { Button, useTheme } from '@rneui/themed';
import { StyleSheet, View } from 'react-native';

import { FontWeight, Spacing } from '@/constants/theme';
import { makeStyles } from '@/theme/make-styles';

type CreateBarProps = {
  title: string;
  onPress: () => void;
  disabled?: boolean;
  // Off when another bar follows straight under it (a tab bar with its own line), so the two read as one block
  divider?: boolean;
};

export function CreateBar({ title, onPress, disabled, divider = true }: CreateBarProps) {
  const { theme } = useTheme();
  const styles = useStyles();

  return (
    <View style={[styles.bar, divider && styles.divider]}>
      <Button
        disabled={disabled}
        icon={{ type: 'material', name: 'add-circle', color: theme.colors.white, size: 20 }}
        title={title}
        titleStyle={styles.title}
        onPress={onPress}
      />
    </View>
  );
}

const useStyles = makeStyles((theme) => ({
  bar: {
    backgroundColor: theme.colors.white,
    padding: Spacing.three,
  },
  divider: {
    borderBottomColor: theme.colors.inputBackground,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  // Lighter than the theme's bold 16, so the bar doesn't outweigh the list under it
  title: {
    fontSize: 15,
    fontWeight: FontWeight.medium,
    marginLeft: Spacing.one,
  },
}));
