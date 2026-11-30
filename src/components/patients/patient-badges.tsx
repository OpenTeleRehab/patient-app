import { type Colors, Icon, Text, useTheme } from '@rneui/themed';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { FontWeight, Spacing } from '@/constants/theme';
import {
  OFFLINE_STATUS,
  type OfflineStatus,
  type PhcWorkerPatient,
  REFERRAL_STATUS,
  TREATMENT_STATUS,
  type TreatmentStatus,
} from '@/types/patient';
import { TRANSFER_STATUS } from '@/types/transfer';
import { currentTreatmentPlan, treatmentStatus } from '@/utils/patient';

// Status colours come from the theme (`theme.colors.success` / `.warning` / `.successTint` / `.warningTint`); read
// them through `useTheme()` or `makeStyles`. The brand red is 4.2:1 on light grey and tinted backgrounds, so small
// "sync failed" text uses this darker red (over 5:1 on them) instead of `error`
export const ERROR_TEXT_COLOR = '#B3261E';

const treatmentColors = (colors: Colors): Record<TreatmentStatus, { background: string; text: string }> => ({
  [TREATMENT_STATUS.ONGOING]: { background: colors.success, text: colors.white },
  [TREATMENT_STATUS.PLANNED]: { background: colors.primary, text: colors.white },
  [TREATMENT_STATUS.FINISHED]: { background: '#F5F3F2', text: colors.text },
});

export const syncStatusKeys: Partial<Record<OfflineStatus, string>> = {
  [OFFLINE_STATUS.PENDING_CREATE]: 'common.sync_pending',
  [OFFLINE_STATUS.PENDING_UPDATE]: 'common.sync_pending',
  [OFFLINE_STATUS.DUPLICATE_CREATE]: 'common.sync_duplicate',
  [OFFLINE_STATUS.DUPLICATE_UPDATE]: 'common.sync_duplicate',
  [OFFLINE_STATUS.REJECTED_CREATE]: 'common.sync_failed',
  [OFFLINE_STATUS.REJECTED_UPDATE]: 'common.sync_failed',
  [OFFLINE_STATUS.SUCCESS]: 'common.sync_success',
};

// The server's `invited` shows as "pending"
const pendingKey = (prefix: string, status: string) =>
  `${prefix}.${status === REFERRAL_STATUS.INVITED ? 'pending' : status}`;

export const referralKey = (status: string) => pendingKey('phc.patient.referral_status', status);
export const transferKey = (status: string) => pendingKey('phc.patient.transfer_status', status);

export const referralColor = (status: string, colors: Colors) =>
  status === REFERRAL_STATUS.INVITED
    ? colors.warning
    : status === REFERRAL_STATUS.DECLINED
      ? colors.error
      : colors.primary;
export const transferColor = (status: string, colors: Colors) =>
  status === TRANSFER_STATUS.DECLINED ? colors.error : colors.warning;

export function Badge({
  label,
  color,
  textColor: textColorProp,
  icon,
}: {
  label: string;
  color: string;
  textColor?: string;
  icon?: string;
}) {
  const { theme } = useTheme();
  const textColor = textColorProp ?? theme.colors.white;

  return (
    <View style={[styles.badge, { backgroundColor: color }]}>
      {!!icon && <Icon color={textColor} name={icon} size={14} type="material" />}
      <Text style={[styles.text, { color: textColor }]}>{label}</Text>
    </View>
  );
}

export function TreatmentStatusBadge({ patient }: { patient: PhcWorkerPatient }) {
  const { t } = useTranslation();
  const { theme } = useTheme();
  const status = treatmentStatus(currentTreatmentPlan(patient));

  if (!status) {
    return null;
  }

  const colors = treatmentColors(theme.colors)[status];

  return (
    <Badge
      color={colors.background}
      icon="directions-run"
      label={t(`phc.patient.treatment_status.${status}`)}
      textColor={colors.text}
    />
  );
}

export function ReferralStatusBadge({ status }: { status?: string | null }) {
  const { t } = useTranslation();
  const { theme } = useTheme();

  if (!status) {
    return null;
  }

  return <Badge color={referralColor(status, theme.colors)} label={t(referralKey(status))} />;
}

const styles = StyleSheet.create({
  badge: {
    alignItems: 'center',
    alignSelf: 'flex-start',
    flexDirection: 'row',
    flexShrink: 1,
    gap: Spacing.one,
    borderRadius: 13,
    paddingHorizontal: 10,
    paddingVertical: Spacing.one,
  },
  text: {
    flexShrink: 1,
    fontSize: 11,
    fontWeight: FontWeight.semibold,
  },
});
