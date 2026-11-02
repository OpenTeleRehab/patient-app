import { type Colors, makeStyles as rneMakeStyles, type Theme } from '@rneui/themed';
import type { StyleSheet } from 'react-native';

type StyleTheme = { colors: Colors } & Theme;
type Styles = Parameters<typeof StyleSheet.create>[0];

// RNE's own typing widens style values to `string` ('row', '600'), which React Native's style props then reject.
// Typed like `StyleSheet.create`, so the values keep their literal types.
export function makeStyles<S extends Styles>(styles: (theme: StyleTheme) => S & Styles): () => Readonly<S> {
  return rneMakeStyles(styles) as () => Readonly<S>;
}
