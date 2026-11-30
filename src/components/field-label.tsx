import { Text } from '@rneui/themed';
import type { PropsWithChildren } from 'react';
import type { StyleProp, TextStyle } from 'react-native';

import { useFieldStyles } from '@/components/field-styles';

type FieldLabelProps = PropsWithChildren<{
  required?: boolean;
  style?: StyleProp<TextStyle>;
}>;

export function FieldLabel({ children, required, style }: FieldLabelProps) {
  const fieldStyles = useFieldStyles();

  return (
    <Text style={[fieldStyles.label, style]}>
      {children}
      {required ? <Text style={fieldStyles.requiredMark}> *</Text> : null}
    </Text>
  );
}
