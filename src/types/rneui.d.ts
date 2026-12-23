import '@rneui/themed';

// Our colours on RNE's theme (`theme.colors.*` in `useTheme` / `makeStyles`). Module augmentation only merges
// into an interface, so this one can't be a `type`.
declare module '@rneui/themed' {
  // eslint-disable-next-line @typescript-eslint/consistent-type-definitions
  export interface Colors {
    readonly dark: string;
    readonly primaryDark: string;
    readonly primaryLight: string;
    readonly greyFill: string;
    readonly text: string;
    readonly textSecondary: string;
    // Brighter error red for non-text indicators (icons, fills, borders); `error` stays for text
    readonly errorAccent: string;
    // Light fills for success / warning chips and badges (`success` / `warning` are already on RNE's Colors)
    readonly successTint: string;
    readonly warningTint: string;
    readonly grey: string;
    readonly inputBorder: string;
    readonly inputBackground: string;
    readonly inputBackgroundDisabled: string;
    readonly fieldBackground: string;
    readonly fieldBorder: string;
    readonly controlBorder: string;
    readonly placeholder: string;
    readonly backdrop: string;
  }
}
