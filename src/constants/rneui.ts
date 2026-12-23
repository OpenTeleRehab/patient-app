import AntDesign from '@expo/vector-icons/AntDesign';
import Entypo from '@expo/vector-icons/Entypo';
import EvilIcons from '@expo/vector-icons/EvilIcons';
import Feather from '@expo/vector-icons/Feather';
import FontAwesome from '@expo/vector-icons/FontAwesome';
import Fontisto from '@expo/vector-icons/Fontisto';
import Foundation from '@expo/vector-icons/Foundation';
import Ionicons from '@expo/vector-icons/Ionicons';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import Octicons from '@expo/vector-icons/Octicons';
import SimpleLineIcons from '@expo/vector-icons/SimpleLineIcons';
import Zocial from '@expo/vector-icons/Zocial';
import { createTheme, registerCustomIconType } from '@rneui/themed';

import { BrandColors, FontWeight } from '@/constants/theme';

// RNE loads its icon `type`s from @react-native-vector-icons/*, which isn't installed; Expo ships the same
// families in @expo/vector-icons (works in Expo Go), and registered types take precedence over RNE's loaders.
const iconFamilies = {
  antdesign: AntDesign,
  'ant-design': AntDesign,
  entypo: Entypo,
  evilicon: EvilIcons,
  feather: Feather,
  'font-awesome': FontAwesome,
  fa: FontAwesome,
  fontisto: Fontisto,
  foundation: Foundation,
  ionicon: Ionicons,
  material: MaterialIcons,
  'material-community': MaterialCommunityIcons,
  'material-design': MaterialCommunityIcons,
  octicon: Octicons,
  'simple-line-icon': SimpleLineIcons,
  zocial: Zocial,
};

export function registerRneuiIconTypes() {
  Object.entries(iconFamilies).forEach(([type, family]) => registerCustomIconType(type, family));
}

// RNE's colour names for `color`; anything else is a colour value
const themeColors: Record<string, string> = {
  primary: BrandColors.primary,
  // A `color="error"` button is a fill, so it takes the brighter non-text red
  error: BrandColors.dangerAccent,
  errorAccent: BrandColors.dangerAccent,
};

const buttonColor = (color: unknown) =>
  typeof color === 'string'
    ? (themeColors[color] ?? (color.startsWith('#') ? color : BrandColors.primary))
    : BrandColors.primary;

const fade = (hex: string, amount = 0.5) =>
  '#' +
  [1, 3, 5]
    .map((start) => {
      const channel = parseInt(hex.slice(start, start + 2), 16);

      return Math.round(channel * amount + 255 * (1 - amount))
        .toString(16)
        .padStart(2, '0');
    })
    .join('');

// Material's box and circle share one stroke; Font Awesome's square-o (RNE's default) is thinner than its circle-o
export const RadioIcons = { checkedIcon: 'radio-button-checked', uncheckedIcon: 'radio-button-unchecked' } as const;

export const rneuiTheme = createTheme({
  mode: 'light',
  lightColors: {
    primary: BrandColors.primary,
    black: BrandColors.text,
    white: BrandColors.white,
    dark: BrandColors.dark,
    primaryDark: BrandColors.primaryDark,
    primaryLight: BrandColors.primaryLight,
    greyFill: BrandColors.greyFill,
    grey0: '#575757',
    grey1: '#858585',
    grey2: '#A1A1A1',
    grey3: '#ADADAD',
    grey4: '#EBEBEB',
    grey5: '#E9EAF2',
    greyOutline: '#D6D6D6',
    success: BrandColors.success,
    successTint: BrandColors.successTint,
    warning: BrandColors.warning,
    warningTint: BrandColors.warningTint,
    error: BrandColors.danger,
    errorAccent: BrandColors.dangerAccent,
    disabled: '#EBEBEB',
    text: BrandColors.text,
    textSecondary: BrandColors.textSecondary,
    grey: BrandColors.grey,
    inputBorder: BrandColors.inputBorder,
    inputBackground: BrandColors.inputBackground,
    inputBackgroundDisabled: BrandColors.inputBackgroundDisabled,
    fieldBackground: BrandColors.fieldBackground,
    fieldBorder: BrandColors.fieldBorder,
    controlBorder: BrandColors.controlBorder,
    placeholder: BrandColors.placeholder,
    backdrop: BrandColors.backdrop,
  },
  components: {
    Text: {
      maxFontSizeMultiplier: 1.4,
    },
    Input: {
      maxFontSizeMultiplier: 1.4,
    },
    // A function of the button's props, so outline buttons get a clear 2 px border (RNE draws them with
    // StyleSheet.hairlineWidth, about 0.3 px on current phones and hard to see)
    Button: (props) => ({
      raised: false,
      titleProps: { maxFontSizeMultiplier: 1.4 },
      buttonStyle: {
        borderRadius: 8,
        // The 44 px touch target (`size="sm"` was about 37 px)
        minHeight: 44,
        paddingHorizontal: 30,
        // Solid ones get the outline's 2 px border too, transparent (the fill shows through), so a solid and an
        // outline button side by side (Previous / Next, dialogs) are the same height
        ...(props.type !== 'clear' && { borderWidth: 2 }),
        ...((props.type ?? 'solid') === 'solid' && { borderColor: 'transparent' }),
      },
      // A disabled solid button is a faded version of its own colour with white text, so it still reads as that
      // (primary, danger) button but clearly inactive. RNE's default flat #EBEBEB was 1.2:1 on the page with a
      // 2:1 title, and looked like a disabled field.
      ...((props.type ?? 'solid') === 'solid' && {
        disabledStyle: { backgroundColor: fade(buttonColor(props.color)) },
        disabledTitleStyle: { color: '#FFFFFF' },
      }),
    }),
    // RNE gives every icon the button role, also a plain one that can't be pressed. Those (unlabelled, next to
    // their text) are decoration: hidden, so screen readers don't stop on a glyph or call it a button.
    Icon: (props) =>
      props.onPress || props.onLongPress || props.accessibilityLabel
        ? {}
        : {
            accessibilityElementsHidden: true,
            accessibilityRole: 'none',
            importantForAccessibility: 'no-hide-descendants',
          },
    ButtonGroup: {
      containerStyle: {
        marginHorizontal: 0,
      },
    },
    // The same dimming as the loading overlay. Dialog draws RNE's base Overlay, which doesn't read the theme's
    // Overlay entry, so both are set.
    Dialog: {
      backdropStyle: { backgroundColor: BrandColors.backdrop },
    },
    Overlay: {
      backdropStyle: { backgroundColor: BrandColors.backdrop },
    },
    CheckBox: {
      containerStyle: {
        backgroundColor: 'transparent',
        borderWidth: 0,
        justifyContent: 'center',
        // RNE's default `margin: 5` leaves 5 px top and bottom on every checkbox, stacking into a wide gap between
        // stacked ones (the terms + privacy row); zero it and let minHeight carry the spacing
        margin: 0,
        // The 44 px touch target; with no padding the box and its title were about 24 px high
        minHeight: 44,
        padding: 0,
      },
      // Body text colour instead of RNE's light grey label (3.7:1 on white, too faint for low vision)
      textStyle: {
        color: BrandColors.text,
        fontSize: 14,
        fontWeight: FontWeight.bold,
      },
      titleProps: { maxFontSizeMultiplier: 1.4 },
      // The empty box drawn in the input border colour, so it stands out like the PIN cells
      uncheckedColor: BrandColors.inputBorder,
      checkedColor: BrandColors.primary,
      size: 24,
      iconType: 'material',
      checkedIcon: 'check-box',
      uncheckedIcon: 'check-box-outline-blank',
    },
  },
});
