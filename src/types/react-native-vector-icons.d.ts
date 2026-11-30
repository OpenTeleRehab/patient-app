// RNE's Icon types come from `react-native-vector-icons/Icon`, which isn't installed (icons come from
// @expo/vector-icons); without this, RNE's `<Icon>` loses its props
declare module 'react-native-vector-icons/Icon' {
  import type {
    IconButtonProps as ExpoIconButtonProps,
    IconProps as ExpoIconProps,
  } from '@expo/vector-icons/build/createIconSet';

  export type IconProps = ExpoIconProps<string>;
  export type IconButtonProps = ExpoIconButtonProps<string>;
}
