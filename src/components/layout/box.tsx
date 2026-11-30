import { View, type ViewProps } from 'react-native';

import { type AlignX, type AlignY, flexAlign, type Space, toPixels } from '@/components/layout/space';

export type BoxProps = ViewProps & {
  padding?: Space;
  paddingX?: Space;
  paddingY?: Space;
  marginTop?: Space;
  marginBottom?: Space;
  alignX?: AlignX;
  alignY?: AlignY;
  flex?: number;
};

export function Box({
  padding,
  paddingX,
  paddingY,
  marginTop,
  marginBottom,
  alignX,
  alignY,
  flex,
  style,
  ...props
}: BoxProps) {
  return (
    <View
      style={[
        {
          padding: toPixels(padding),
          paddingHorizontal: toPixels(paddingX),
          paddingVertical: toPixels(paddingY),
          marginTop: toPixels(marginTop),
          marginBottom: toPixels(marginBottom),
          alignItems: alignX && flexAlign[alignX],
          justifyContent: alignY && alignY !== 'stretch' ? flexAlign[alignY] : undefined,
          flex,
        },
        style,
      ]}
      {...props}
    />
  );
}
