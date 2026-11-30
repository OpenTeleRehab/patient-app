import { Spacing } from '@/constants/theme';

export type Space = keyof typeof Spacing | number;

export const toPixels = (space: Space | undefined) =>
  space === undefined ? undefined : typeof space === 'number' ? space : Spacing[space];

export type AlignX = 'left' | 'center' | 'right' | 'stretch';
export type AlignY = 'top' | 'center' | 'bottom' | 'stretch';

export const flexAlign = {
  left: 'flex-start',
  top: 'flex-start',
  center: 'center',
  right: 'flex-end',
  bottom: 'flex-end',
  stretch: 'stretch',
} as const;
