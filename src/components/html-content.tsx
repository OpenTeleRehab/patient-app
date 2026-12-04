import RenderHtml, { type MixedStyleDeclaration, type MixedStyleRecord } from '@native-html/render';
import { useTheme } from '@rneui/themed';
import { useWindowDimensions } from 'react-native';

import { Spacing } from '@/constants/theme';

const blockSpacing: MixedStyleDeclaration = { marginBottom: Spacing.three };
const headingSpacing: MixedStyleDeclaration = { paddingBottom: Spacing.three };

const tagsStyles: MixedStyleRecord = {
  p: blockSpacing,
  ul: blockSpacing,
  ol: blockSpacing,
  h1: { ...headingSpacing, lineHeight: 48 },
  h2: { ...headingSpacing, lineHeight: 36 },
  h3: { ...headingSpacing, lineHeight: 28 },
  h4: headingSpacing,
  h5: headingSpacing,
  h6: headingSpacing,
};

// The app-wide text size cap, which the renderer's own Text doesn't get from the theme
const defaultTextProps = { maxFontSizeMultiplier: 1.4 };

const baseFont: MixedStyleDeclaration = {
  fontSize: 16,
  lineHeight: 24,
};

type HtmlContentProps = {
  html: string;
  horizontalPadding?: number;
  textColor?: string | null;
};

export function HtmlContent({ html, horizontalPadding = Spacing.three, textColor }: HtmlContentProps) {
  const { width } = useWindowDimensions();
  const { theme } = useTheme();

  return (
    <RenderHtml
      baseStyle={{ ...baseFont, color: textColor || theme.colors.text }}
      contentWidth={width - horizontalPadding * 2}
      defaultTextProps={defaultTextProps}
      renderersProps={
        textColor
          ? { ol: { markerTextStyle: { color: textColor } }, ul: { markerTextStyle: { color: textColor } } }
          : undefined
      }
      source={{ html }}
      tagsStyles={tagsStyles}
    />
  );
}
