import { Text } from '@rneui/themed';
import { View } from 'react-native';

import { FontWeight, Spacing } from '@/constants/theme';
import { makeStyles } from '@/theme/make-styles';
import type { PhcWorkerPatient } from '@/types/patient';

export function PatientHeading({ patient, description }: { patient: PhcWorkerPatient; description?: string }) {
  const styles = useStyles();

  return (
    <View style={styles.container}>
      <Text style={styles.text}>{patient.identity}</Text>
      <Text accessibilityRole="header" style={styles.name}>
        {patient.last_name} {patient.first_name}
      </Text>
      {!!description && <Text style={styles.text}>{description}</Text>}
    </View>
  );
}

const useStyles = makeStyles((theme) => ({
  container: {
    gap: 10,
    marginBottom: Spacing.three,
  },
  text: {
    color: theme.colors.text,
  },
  name: {
    color: theme.colors.text,
    fontSize: 18,
    fontWeight: FontWeight.bold,
  },
}));
