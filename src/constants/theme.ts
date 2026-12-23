import '@/global.css';

// Also the source of RNE's theme colours (`src/constants/rneui.ts`); components read them from the theme
// (`useTheme` / `makeStyles`). Use these directly only outside RNE's ThemeProvider (the error screen).
export const BrandColors = {
  primary: '#0077C8',
  white: '#FFFFFF',
  dark: '#000000',
  primaryDark: '#06038D',
  primaryLight: '#5BC2E7',
  // A fill behind `dark` content (4.7:1), not for text: `grey` is darker and would bring that under 4.5:1
  greyFill: '#777777',
  // Both at least 4.5:1 for small text on white and on the light greys used behind text (field, input, bubble);
  // #777777 and #E5231E fell to 3.6-3.8:1 on those
  grey: '#666666',
  danger: '#C81E1A',
  // Non-text error indicators (icons, fills, borders) only need 3:1, so they keep the old app's brighter red; `danger`
  // stays for text, where it falls short of 4.5:1 on the light greys behind text
  dangerAccent: '#E5231E',
  text: '#333333',
  textSecondary: '#60646C',
  inputBorder: '#575757',
  inputBackground: '#E6E8EA',
  // Light, so an editable field looks open; its border marks the edge
  fieldBackground: '#F4F5F7',
  // Flat, darker and borderless, so a disabled field can't be mistaken for an editable one (its value keeps `text`)
  inputBackgroundDisabled: '#E6E8EB',
  // The main sign of a field's edge (the fill is 1.09:1 on white). 1.8:1 is a deliberate step under WCAG's 3:1; the
  // label above also marks the field. `controlBorder` meets it if low-vision testing needs more.
  fieldBorder: '#BFC4C9',
  // 3.2:1 on white and on `fieldBackground`: the outline of a control with no label to mark it (chips, choice tiles,
  // an unchecked radio), which WCAG's 3:1 for non-text contrast applies to
  controlBorder: '#8A9097',
  // As light as text can be: 4.55:1 on `fieldBackground` (RNE's default grey was under 2:1), so an empty field reads
  // clearly lighter than an entered value (`text`, 11.6:1) without failing contrast
  placeholder: '#6C7078',
  // Status colours: darker than RNE's defaults so small text stays readable (at least 4.5:1 on white and on their own
  // tints); the tints are the light chip / badge fills. `warning` replaces RNE's default (which mapped to the red)
  success: '#007A31',
  successTint: '#E3F3E9',
  warning: '#A35200',
  warningTint: '#FBEDE1',
  // Dims the app behind the loading overlay and dialogs
  backdrop: 'rgba(0, 0, 0, 0.5)',
} as const;

// Also the minimum touch target
export const FieldHeight = 44;
export const FieldRadius = 6;
// React Native has no placeholder font size: inputs switch to this while empty, the only time the placeholder shows
export const PlaceholderFontSize = 15;

export const FontWeight = {
  regular: 'normal',
  medium: '500',
  semibold: '600',
  bold: 'bold',
} as const;

export const Spacing = {
  half: 2,
  one: 4,
  two: 8,
  three: 16,
  four: 24,
  five: 32,
  six: 64,
} as const;
