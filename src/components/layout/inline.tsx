import { Box, type BoxProps } from '@/components/layout/box';
import { type AlignX, type AlignY, flexAlign, type Space, toPixels } from '@/components/layout/space';

type InlineProps = Omit<BoxProps, 'alignX' | 'alignY'> & {
  space?: Space;
  alignX?: Exclude<AlignX, 'stretch'> | 'between';
  alignY?: AlignY;
  wrap?: boolean;
};

export function Inline({ space, alignX, alignY = 'center', wrap, style, ...props }: InlineProps) {
  return (
    <Box
      style={[
        {
          flexDirection: 'row',
          flexWrap: wrap ? 'wrap' : 'nowrap',
          gap: toPixels(space),
          alignItems: flexAlign[alignY],
          justifyContent: alignX === 'between' ? 'space-between' : alignX && flexAlign[alignX],
        },
        style,
      ]}
      {...props}
    />
  );
}
