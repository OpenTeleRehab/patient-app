import { Button, Text, useTheme } from '@rneui/themed';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { type ReactNode, useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { EmptyState } from '@/components/empty-state';
import { Stack } from '@/components/layout';
import { MainScreen } from '@/components/main-screen';
import {
  Badge,
  ERROR_TEXT_COLOR,
  referralColor,
  ReferralStatusBadge,
  transferColor,
  transferKey,
  TreatmentStatusBadge,
} from '@/components/patients/patient-badges';
import { PatientIndicators } from '@/components/patients/patient-indicators';
import { confirm } from '@/confirm';
import { FontWeight, Spacing } from '@/constants/theme';
import { usePhcWorkerPatient } from '@/hooks/use-phc-worker-patient';
import { routes } from '@/navigation/routes';
import { useCanSync } from '@/session/use-session';
import { useDeletePatientMutation, useSetPatientEnabledMutation } from '@/store/api/patient-api';
import { transferApi } from '@/store/api/transfer-api';
import { useAppDispatch, useAppSelector } from '@/store/hooks';
import { patientChanged } from '@/store/patient-slice';
import { selectTransfers } from '@/store/transfer-slice';
import { selectProfile } from '@/store/user-slice';
import { makeStyles } from '@/theme/make-styles';
import { toast } from '@/toast';
import { REFERRAL_STATUS } from '@/types/patient';
import { formatBirthDate } from '@/utils/patient';

const displayPhone = (phone: string, dialCode: string) =>
  `(+${dialCode}) ${phone.startsWith(dialCode) ? phone.slice(dialCode.length) : phone}`;

export default function PatientDetailScreen() {
  const { t } = useTranslation();
  const dispatch = useAppDispatch();
  const canSync = useCanSync();
  const { patientId } = useLocalSearchParams<{ patientId: string }>();
  const patient = usePhcWorkerPatient(patientId);
  const profile = useAppSelector(selectProfile);
  const transfers = useAppSelector(selectTransfers);
  const [showMore, setShowMore] = useState(false);
  const [setPatientEnabled] = useSetPatientEnabledMutation();
  const [deletePatient] = useDeletePatientMutation();
  const styles = useStyles();
  const { theme } = useTheme();

  // Transfers change from the other side: reloaded each time the screen shows
  useFocusEffect(
    useCallback(() => {
      if (canSync) {
        dispatch(transferApi.endpoints.getTransfers.initiate(undefined, { subscribe: false, forceRefetch: true }));
      }
    }, [canSync, dispatch]),
  );

  if (!patient) {
    return (
      <MainScreen title={t('phc.patient.detail')} onBack={() => router.back()}>
        <EmptyState icon="person-off" title={t('phc.patient.list_no_data')} />
      </MainScreen>
    );
  }

  const serverId = typeof patient.id === 'number' ? patient.id : undefined;
  const isOwn = patient.phc_worker_id === profile?.id;
  // Needs the server and a patient it knows (not one created offline and waiting to sync)
  const canChange = canSync && isOwn && serverId !== undefined;
  const isEnabled = !!patient.enabled;
  const referral = patient.referral_status;
  const referralReason = patient.referral_reject_reason ?? patient.referral_request_reason;
  const showReferralReason = referral === REFERRAL_STATUS.INVITED || referral === REFERRAL_STATUS.DECLINED;
  const transfer = transfers.find((item) => item.patient_id === patient.id && item.therapist_type !== 'supplementary');
  const birthDate = formatBirthDate(patient.date_of_birth);
  const therapistName = (therapist: { last_name: string; first_name: string }) =>
    `${therapist.last_name} ${therapist.first_name}`;
  const therapists = patient.referral_therapists ?? [];

  const toggleEnabled = async () => {
    if (serverId === undefined) {
      return;
    }

    const isConfirmed = await confirm({
      title: t(isEnabled ? 'phc.patient.deactivate_account' : 'phc.patient.activate_account'),
      message: t(
        isEnabled ? 'phc.patient.message.confirm_deactivate_account' : 'phc.patient.message.confirm_activate_account',
      ),
      confirmText: t('phc.patient.button.confirm'),
      cancelText: t('phc.patient.button.cancel'),
      destructive: isEnabled,
      dismissible: false,
    });

    if (!isConfirmed) {
      return;
    }

    try {
      await setPatientEnabled({ id: serverId, enabled: !isEnabled }).unwrap();
      dispatch(patientChanged({ id: serverId, patient: { enabled: isEnabled ? 0 : 1 } }));
      toast.success(t(isEnabled ? 'phc.patient.message.account_deactivated' : 'phc.patient.message.account_activated'));
    } catch {
      // The endpoint shows the error
    }
  };

  const remove = async () => {
    if (serverId === undefined) {
      return;
    }

    const isConfirmed = await confirm({
      title: t('phc.patient.delete_account'),
      message: t('phc.patient.message.confirm_delete_account'),
      confirmText: t('phc.patient.button.confirm'),
      cancelText: t('phc.patient.button.cancel'),
      icon: 'delete-outline',
      destructive: true,
      dismissible: false,
    });

    if (!isConfirmed) {
      return;
    }

    try {
      await deletePatient(serverId).unwrap();
      toast.success(t('phc.patient.message.patient_account_deleted'));
      router.back();
    } catch {
      // The endpoint shows the error
    }
  };

  return (
    <MainScreen title={t('phc.patient.detail')} onBack={() => router.back()}>
      <View style={styles.heading}>
        <Text style={styles.identity}>{patient.identity}</Text>
        <Text accessibilityRole="header" style={styles.name}>
          {patient.last_name} {patient.first_name}
        </Text>
      </View>

      <Row label={t('phc.patient.phone')}>
        <Text style={styles.value}>{displayPhone(patient.phone ?? '', patient.dial_code ?? '')}</Text>
      </Row>
      <Row label={t('date.of.birth')}>
        <Text style={styles.value}>{birthDate}</Text>
      </Row>
      <Row
        // Lead or supplementary is shown by the colour and the lead's star; screen readers get it in words
        accessibilityLabel={[
          t('phc.patient.therapist'),
          ...therapists.map(
            (therapist) =>
              `${therapistName(therapist)} (${t(
                therapist.type === 'lead'
                  ? 'phc.patient.therapist_type.lead'
                  : 'phc.patient.therapist_type.supplementary',
              )})`,
          ),
        ].join(', ')}
        label={t('phc.patient.therapist')}
      >
        <View style={styles.badges}>
          {therapists.map((therapist, index) => (
            <Badge
              key={`${therapist.type}-${therapist.last_name}-${therapist.first_name}-${index}`}
              color={therapist.type === 'lead' ? theme.colors.primary : theme.colors.warning}
              icon={therapist.type === 'lead' ? 'star' : undefined}
              label={therapistName(therapist)}
            />
          ))}
        </View>
      </Row>
      <Row label={t('phc.patient.treatment_status')}>
        <TreatmentStatusBadge patient={patient} />
      </Row>
      <Row
        description={
          showReferralReason && !!referralReason ? (
            <Text style={[styles.value, { color: referralColor(referral ?? '', theme.colors) }]}>{referralReason}</Text>
          ) : undefined
        }
        label={t('phc.patient.referral_status')}
      >
        <ReferralStatusBadge status={referral} />
      </Row>
      <Row label={t('phc.patient.transfer_status')}>
        {transfer ? (
          <Badge color={transferColor(transfer.status, theme.colors)} label={t(transferKey(transfer.status))} />
        ) : null}
      </Row>
      <Row grouped={false} label={t('common.notification')}>
        <PatientIndicators patient={patient} />
      </Row>

      <Stack space="two" style={styles.buttons}>
        <Button
          buttonStyle={styles.interview}
          title={t('phc.patient.button.interview_patient')}
          onPress={() => router.push(routes.patientInterviews(patient.id))}
        />
        <Button
          disabled={!canChange || referral === REFERRAL_STATUS.INVITED || referral === REFERRAL_STATUS.ACCEPTED}
          title={t('phc.patient.button.patient_referral')}
          type="outline"
          onPress={() => router.push(routes.patientReferral(patient.id))}
        />
        <Button
          disabled={!canChange}
          title={t('phc.patient.button.patient_transfer')}
          type="outline"
          onPress={() => router.push(routes.patientTransfer(patient.id))}
        />
        <Button
          disabled={!isOwn}
          title={t('phc.patient.button.edit_patient')}
          onPress={() => router.push(routes.patientEdit(patient.id))}
        />
        <Button
          iconRight
          accessibilityState={{ expanded: showMore }}
          icon={{ type: 'material', name: showMore ? 'expand-less' : 'expand-more', color: theme.colors.primary }}
          title={t('phc.patient.button.more')}
          titleStyle={styles.moreTitle}
          type="clear"
          onPress={() => setShowMore((shown) => !shown)}
        />
        {showMore ? (
          <>
            <Button
              buttonStyle={isEnabled ? styles.deactivate : styles.activate}
              disabled={!canChange}
              title={t(isEnabled ? 'phc.patient.button.deactivate_account' : 'phc.patient.button.activate_account')}
              titleStyle={isEnabled ? styles.deactivateTitle : styles.activateTitle}
              onPress={toggleEnabled}
            />
            <Button
              disabled={!canChange || isEnabled}
              title={t('phc.patient.button.delete_account')}
              titleStyle={styles.dangerTitle}
              type="clear"
              onPress={remove}
            />
          </>
        ) : null}
      </Stack>
    </MainScreen>
  );
}

// Read as one element unless it holds buttons
function Row({
  label,
  description,
  grouped = true,
  accessibilityLabel,
  children,
}: {
  label: string;
  description?: ReactNode;
  grouped?: boolean;
  accessibilityLabel?: string;
  children?: ReactNode;
}) {
  const styles = useStyles();

  return (
    <View accessibilityLabel={accessibilityLabel} accessible={grouped} style={styles.row}>
      <View style={styles.rowLine}>
        <Text style={styles.label}>{label}</Text>
        <View style={styles.rowValue}>{children}</View>
      </View>
      {description}
    </View>
  );
}

const useStyles = makeStyles((theme) => ({
  // MainScreen pads the page; the rows and buttons line up with its edges
  heading: {
    gap: Spacing.one,
    paddingBottom: Spacing.two,
  },
  identity: {
    color: theme.colors.text,
    fontSize: 12,
  },
  name: {
    color: theme.colors.text,
    fontSize: 16,
    fontWeight: FontWeight.bold,
  },
  row: {
    borderBottomColor: theme.colors.inputBackground,
    borderBottomWidth: StyleSheet.hairlineWidth,
    gap: 6,
    paddingVertical: 14,
  },
  rowLine: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: Spacing.three,
    justifyContent: 'space-between',
  },
  rowValue: {
    alignItems: 'flex-end',
    flexShrink: 1,
  },
  label: {
    color: theme.colors.text,
    fontSize: 13,
    fontWeight: FontWeight.bold,
  },
  value: {
    color: theme.colors.text,
    fontSize: 13,
    textAlign: 'right',
  },
  badges: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.one,
    justifyContent: 'flex-end',
  },
  buttons: {
    paddingTop: Spacing.four,
  },
  interview: {
    backgroundColor: '#024B68',
  },
  moreTitle: {
    paddingLeft: 14,
  },
  deactivate: {
    backgroundColor: '#FAE3E3',
    borderWidth: 0,
  },
  activate: {
    backgroundColor: theme.colors.primary,
    borderWidth: 0,
  },
  dangerTitle: {
    color: theme.colors.error,
  },
  deactivateTitle: {
    color: ERROR_TEXT_COLOR,
  },
  activateTitle: {
    color: theme.colors.white,
  },
}));
