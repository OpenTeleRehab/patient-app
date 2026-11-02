import { Box, type BoxProps } from '@/components/layout/box';
import { type Space, toPixels } from '@/components/layout/space';

type StackProps = BoxProps & {
  space?: Space;
};

export function Stack({ space, style, ...props }: StackProps) {
  return <Box style={[{ gap: toPixels(space) }, style]} {...props} />;
}
