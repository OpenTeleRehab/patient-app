import { skipToken } from '@reduxjs/toolkit/query/react';
import { Button, Icon, Text, useTheme } from '@rneui/themed';
import { useFocusEffect } from 'expo-router';
import { useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { FlatList, RefreshControl, View } from 'react-native';

import { EmptyState } from '@/components/empty-state';
import { confirm } from '@/confirm';
import { FontWeight, Spacing } from '@/constants/theme';
import { useCanSync } from '@/session/use-session';
import { useGetPatientsByIdsQuery } from '@/store/api/patient-api';
import { transferApi, useAcceptTransferMutation, useDeclineTransferMutation } from '@/store/api/transfer-api';
import { useAppDispatch, useAppSelector } from '@/store/hooks';
import { selectTransfers } from '@/store/transfer-slice';
import { selectProfile } from '@/store/user-slice';
import { makeStyles } from '@/theme/make-styles';
import { toast } from '@/toast';
import type { Patient } from '@/types/patient';
import { type Transfer, TRANSFER_STATUS } from '@/types/transfer';
import { formatBirthDate } from '@/utils/patient';

// Two lines before shrinking, so large system text or a long translation wraps rather than clipping
const actionTitleProps = { maxFontSizeMultiplier: 1.4, numberOfLines: 2, adjustsFontSizeToFit: true } as const;

export default function TransfersScreen() {
  const { t } = useTranslation();
  const dispatch = useAppDispatch();
  const canSync = useCanSync();
  const profile = useAppSelector(selectProfile);
  const styles = useStyles();
  const received = useAppSelector(selectTransfers).filter(
    (transfer) => transfer.to_therapist_id === profile?.id && transfer.status === TRANSFER_STATUS.INVITED,
  );
  const patientIds = received.map((transfer) => transfer.patient_id);
  const patients = useGetPatientsByIdsQuery(canSync && patientIds.length ? patientIds : skipToken);

  const reload = useCallback(() => {
    if (canSync) {
      dispatch(transferApi.endpoints.getTransfers.initiate(undefined, { subscribe: false, forceRefetch: true }));
    }
  }, [canSync, dispatch]);

  useFocusEffect(reload);

  if (!canSync) {
    return (
      <View style={styles.container}>
        <EmptyState icon="cloud-off" title={t('phc.transfer.offline_message')} />
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <Text accessibilityRole="header" style={styles.title}>
        {t('phc.transfer.list')}
      </Text>
      <FlatList
        contentContainerStyle={styles.list}
        data={received}
        keyExtractor={(item) => String(item.id)}
        ListEmptyComponent={
          patients.isFetching ? undefined : <EmptyState icon="swap-horiz" title={t('phc.transfer.list')} />
        }
        refreshControl={<RefreshControl refreshing={patients.isFetching} onRefresh={reload} />}
        renderItem={({ item }) => (
          <TransferCard patient={patients.data?.find((patient) => patient.id === item.patient_id)} transfer={item} />
        )}
      />
    </View>
  );
}

function TransferCard({ transfer, patient }: { transfer: Transfer; patient?: Patient }) {
  const { t } = useTranslation();
  const [accept] = useAcceptTransferMutation();
  const [decline] = useDeclineTransferMutation();
  const styles = useStyles();
  const { theme } = useTheme();
  const name = patient ? `${patient.last_name} ${patient.first_name}` : '';
  const birthDate = formatBirthDate(patient?.date_of_birth);
  const sender = t(transfer.therapist_type === 'supplementary' ? 'phc.supplementary_by' : 'phc.transfer_by', {
    therapist_lastName: transfer.from_therapist.last_name,
    therapist_firstName: transfer.from_therapist.first_name,
  });

  const answer = async (isAccept: boolean) => {
    const isConfirmed = await confirm({
      title: t(isAccept ? 'phc.transfer.accept' : 'phc.transfer.decline'),
      message: t(isAccept ? 'phc.transfer.accept_confirm_message' : 'phc.transfer.decline_confirm_message'),
      confirmText: t('common.ok'),
      cancelText: t('common.cancel'),
      destructive: !isAccept,
      dismissible: false,
    });

    if (!isConfirmed) {
      return;
    }

    try {
      await (
        isAccept ? accept({ id: transfer.id, patient_id: transfer.patient_id }) : decline({ id: transfer.id })
      ).unwrap();

      toast.success(t(isAccept ? 'phc.transfer.message.accept_success' : 'phc.transfer.message.decline_success'));
    } catch {
      // The endpoints show the error
    }
  };

  const isSupplementary = transfer.therapist_type === 'supplementary';

  return (
    <View style={styles.card}>
      <View accessible style={styles.header}>
        <View style={styles.avatar}>
          <Icon color={theme.colors.white} name="person" size={28} type="material" />
        </View>
        <View style={styles.details}>
          <View style={styles.nameRow}>
            <Text style={styles.name}>{name}</Text>
            {!!birthDate && <Text style={styles.birthDate}>({birthDate})</Text>}
          </View>
          <View style={styles.typeRow}>
            <Icon
              color={theme.colors.textSecondary}
              name={isSupplementary ? 'group-add' : 'swap-horiz'}
              size={16}
              type="material"
            />
            <Text style={styles.sender}>{sender}</Text>
          </View>
        </View>
      </View>
      <View style={styles.divider} />
      <View style={styles.actions}>
        <Button
          accessibilityLabel={`${t('phc.transfer.accept')} ${name}`}
          buttonStyle={[styles.actionButton, styles.acceptButton]}
          containerStyle={styles.actionContainer}
          icon={{ type: 'material', name: 'check', color: theme.colors.white, size: 18 }}
          size="sm"
          title={t('phc.appointment.button.accept')}
          titleProps={actionTitleProps}
          onPress={() => answer(true)}
        />
        <Button
          accessibilityLabel={`${t('phc.transfer.decline')} ${name}`}
          buttonStyle={[styles.actionButton, styles.declineButton]}
          containerStyle={styles.actionContainer}
          icon={{ type: 'material', name: 'close', color: theme.colors.error, size: 18 }}
          size="sm"
          title={t('phc.appointment.button.decline')}
          titleProps={actionTitleProps}
          titleStyle={styles.declineTitle}
          type="outline"
          onPress={() => answer(false)}
        />
      </View>
    </View>
  );
}

const useStyles = makeStyles((theme) => ({
  container: {
    backgroundColor: theme.colors.white,
    flex: 1,
  },
  title: {
    color: theme.colors.text,
    fontSize: 14,
    fontWeight: FontWeight.bold,
    padding: 15,
  },
  list: {
    flexGrow: 1,
    gap: 10,
    paddingBottom: 15,
    paddingHorizontal: 15,
  },
  card: {
    backgroundColor: theme.colors.white,
    borderColor: theme.colors.inputBackground,
    borderWidth: 1,
    borderRadius: 12,
    gap: Spacing.three,
    padding: Spacing.three,
  },
  header: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: Spacing.three,
  },
  avatar: {
    alignItems: 'center',
    alignSelf: 'flex-start',
    backgroundColor: theme.colors.primary,
    borderRadius: 24,
    height: 48,
    justifyContent: 'center',
    width: 48,
  },
  details: {
    flex: 1,
    gap: Spacing.one,
  },
  nameRow: {
    alignItems: 'center',
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.one,
    minWidth: 0,
  },
  name: {
    color: theme.colors.text,
    flexShrink: 1,
    fontSize: 15,
    fontWeight: FontWeight.bold,
  },
  birthDate: {
    color: theme.colors.textSecondary,
    fontSize: 13,
  },
  typeRow: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: Spacing.one,
  },
  sender: {
    color: theme.colors.textSecondary,
    flexShrink: 1,
  },
  divider: {
    backgroundColor: theme.colors.inputBackground,
    height: 1,
  },
  actions: {
    flexDirection: 'row',
    gap: Spacing.two,
  },
  actionContainer: {
    flex: 1,
  },
  // Replaces the theme's buttonStyle, so its radius, height and border are repeated; the theme's 30 px side padding
  // left too little room in a half-width button
  actionButton: {
    borderRadius: 8,
    borderWidth: 2,
    minHeight: 44,
    paddingHorizontal: Spacing.two,
  },
  // The fill shows through, so it's as tall as the outlined Decline beside it
  acceptButton: {
    borderColor: 'transparent',
  },
  // The text's red for the border and icon too: with errorAccent they looked a different red from the title
  declineButton: {
    borderColor: theme.colors.error,
  },
  declineTitle: {
    color: theme.colors.error,
  },
}));
