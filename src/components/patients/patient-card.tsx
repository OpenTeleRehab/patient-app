import { Icon, Text, useTheme } from '@rneui/themed';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';

import {
  ERROR_TEXT_COLOR,
  referralKey,
  ReferralStatusBadge,
  syncStatusKeys,
  TreatmentStatusBadge,
} from '@/components/patients/patient-badges';
import { PatientIndicators } from '@/components/patients/patient-indicators';
import { FontWeight, Spacing } from '@/constants/theme';
import { routes } from '@/navigation/routes';
import { makeStyles } from '@/theme/make-styles';
import { OFFLINE_STATUS, type PhcWorkerPatient } from '@/types/patient';
import { formatAge, parseDate } from '@/utils/date';
import { currentTreatmentPlan, formatBirthDate, needsSyncFix, treatmentStatus } from '@/utils/patient';

export function PatientCard({ patient }: { patient: PhcWorkerPatient }) {
  const { t } = useTranslation();
  const styles = useStyles();
  const { theme } = useTheme();
  const status = treatmentStatus(currentTreatmentPlan(patient));
  const birthDate = formatBirthDate(patient.date_of_birth);
  const age = formatAge(parseDate(patient.date_of_birth));
  const syncKey = patient.status ? syncStatusKeys[patient.status] : undefined;
  const needsFix = needsSyncFix(patient);
  const isSynced = patient.status === OFFLINE_STATUS.SUCCESS;
  const name = `${patient.last_name} ${patient.first_name}`;
  const born = [birthDate, age].filter(Boolean).join(' · ');

  const summary = [
    name,
    born,
    status && t(`phc.patient.treatment_status.${status}`),
    patient.referral_status && t(referralKey(patient.referral_status)),
    syncKey && t(syncKey),
  ]
    .filter(Boolean)
    .join(', ');

  return (
    <View style={styles.card}>
      <Pressable
        accessibilityLabel={summary}
        accessibilityRole="button"
        style={({ pressed }) => [styles.main, pressed && styles.pressed]}
        onPress={() => router.push(needsFix ? routes.patientEdit(patient.id) : routes.patient(patient.id))}
      >
        <View style={styles.details}>
          <Text style={styles.name}>{name}</Text>
          {!!born && <Text style={styles.born}>{born}</Text>}
          {!!patient.referral_status && (
            <View style={styles.badges}>
              <ReferralStatusBadge status={patient.referral_status} />
            </View>
          )}
        </View>
        <View style={styles.status}>
          <TreatmentStatusBadge patient={patient} />
        </View>
        <Icon color={theme.colors.placeholder} name="chevron-right" size={24} type="material" />
      </Pressable>

      <PatientIndicators patient={patient} style={styles.footer} />

      {/* Already read as part of the card's label */}
      {!!syncKey && (
        <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={styles.sync}>
          <Icon
            color={needsFix ? theme.colors.errorAccent : isSynced ? theme.colors.success : theme.colors.warning}
            name={needsFix ? 'error-outline' : isSynced ? 'cloud-done' : 'cloud-upload'}
            size={16}
            type="material"
          />
          <Text style={[styles.syncText, needsFix && styles.duplicate, isSynced && styles.synced]}>{t(syncKey)}</Text>
        </View>
      )}
    </View>
  );
}

const useStyles = makeStyles((theme) => ({
  card: {
    backgroundColor: theme.colors.white,
    borderColor: theme.colors.inputBackground,
    borderRadius: 12,
    borderWidth: 1,
    overflow: 'hidden',
  },
  main: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 12,
    padding: Spacing.three,
  },
  pressed: {
    backgroundColor: theme.colors.fieldBackground,
  },
  details: {
    flex: 1,
    gap: Spacing.one,
    minWidth: 0,
  },
  name: {
    color: theme.colors.text,
    fontSize: 16,
    fontWeight: FontWeight.bold,
  },
  born: {
    color: theme.colors.placeholder,
    fontSize: 13,
  },
  status: {
    alignSelf: 'center',
  },
  badges: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.one,
    marginTop: Spacing.one,
  },
  footer: {
    borderTopColor: theme.colors.inputBackground,
    borderTopWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: Spacing.one,
  },
  sync: {
    alignItems: 'center',
    backgroundColor: theme.colors.fieldBackground,
    flexDirection: 'row',
    gap: Spacing.one,
    paddingHorizontal: Spacing.three,
    paddingVertical: 6,
  },
  syncText: {
    color: theme.colors.warning,
    flexShrink: 1,
    fontSize: 12,
    fontWeight: FontWeight.semibold,
  },
  duplicate: {
    color: ERROR_TEXT_COLOR,
  },
  synced: {
    color: theme.colors.success,
  },
}));
