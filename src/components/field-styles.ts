import { FieldHeight, FieldRadius, FontWeight } from '@/constants/theme';
import { makeStyles } from '@/theme/make-styles';

const PADDING = 8;
const BORDER = 1;
const BORDER_FOCUSED = 1;

export const useFieldStyles = makeStyles((theme) => ({
  box: {
    backgroundColor: theme.colors.fieldBackground,
    borderColor: theme.colors.fieldBorder,
    borderRadius: FieldRadius,
    borderWidth: BORDER,
    // Set on its own too: RNE's Input sets borderBottomWidth, which would otherwise win over borderWidth
    borderBottomWidth: BORDER,
    justifyContent: 'center',
    minHeight: FieldHeight,
    paddingHorizontal: PADDING,
  },
  // The extra border width comes out of the padding, so the content doesn't shift when focus moves
  boxFocused: {
    borderColor: theme.colors.primary,
    borderWidth: BORDER_FOCUSED,
    borderBottomWidth: BORDER_FOCUSED,
    paddingHorizontal: PADDING - (BORDER_FOCUSED - BORDER),
  },
  boxError: {
    borderColor: theme.colors.errorAccent,
  },
  boxDisabled: {
    backgroundColor: theme.colors.inputBackgroundDisabled,
    // The border blends into the fill: no outline is the clearest "not editable" sign
    borderColor: theme.colors.inputBackgroundDisabled,
  },
  label: {
    color: theme.colors.text,
    fontSize: 14,
    fontWeight: FontWeight.regular,
    marginBottom: 4,
  },
  requiredMark: {
    color: theme.colors.error,
  },
  error: {
    color: theme.colors.error,
    fontSize: 12,
    marginTop: 5,
  },
  container: {
    marginBottom: 12,
  },
}));
