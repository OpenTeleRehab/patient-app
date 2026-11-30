import type { BottomSheetModal } from '@gorhom/bottom-sheet';
import { skipToken } from '@reduxjs/toolkit/query/react';
import { Icon, Text, useTheme } from '@rneui/themed';
import { router } from 'expo-router';
import { useEffect, useMemo, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { AccessibilityInfo, FlatList, Pressable, RefreshControl, View } from 'react-native';

import { useCallPermissions } from '@/call/use-call-permissions';
import { CreateBar } from '@/components/create-bar';
import { EmptyState } from '@/components/empty-state';
import { PatientCard } from '@/components/patients/patient-card';
import { PatientFilterSheet } from '@/components/patients/patient-filter-sheet';
import { FontWeight, Spacing } from '@/constants/theme';
import { routes } from '@/navigation/routes';
import { useCanSync } from '@/session/use-session';
import { useGetCountriesQuery } from '@/store/api/country-api';
import { useGetPhcWorkerPatientsQuery } from '@/store/api/patient-api';
import { useGetPhcServicesQuery, useGetPhcServiceWorkersQuery } from '@/store/api/phc-service-api';
import { useGetProvincesQuery } from '@/store/api/province-api';
import { useGetRegionsQuery } from '@/store/api/region-api';
import { useGetScreeningQuestionnairesQuery } from '@/store/api/screening-questionnaire-api';
import { useGetTransfersQuery } from '@/store/api/transfer-api';
import { useAppSelector } from '@/store/hooks';
import { selectPatientFilters, selectPhcWorkerPatients } from '@/store/patient-slice';
import { selectProfile } from '@/store/user-slice';
import { makeStyles } from '@/theme/make-styles';
import { filterPatients, hasPatientFilters } from '@/utils/patient';

export default function PatientsScreen() {
  const { t } = useTranslation();
  const canSync = useCanSync();
  const profile = useAppSelector(selectProfile);
  const patients = useAppSelector(selectPhcWorkerPatients);
  const filters = useAppSelector(selectPatientFilters);
  const styles = useStyles();
  const { theme } = useTheme();
  const filterSheet = useRef<BottomSheetModal>(null);
  const isFiltered = hasPatientFilters(filters);

  useCallPermissions();

  const shown = useMemo(
    () => (isFiltered ? filterPatients(patients, filters) : patients),
    [filters, isFiltered, patients],
  );

  // The sheet closes onto a list that may now be empty, which is otherwise silent for screen reader users
  const appliedFilters = useRef(filters);
  const noMatch = isFiltered && !shown.length;

  useEffect(() => {
    if (appliedFilters.current === filters) {
      return;
    }

    appliedFilters.current = filters;
    if (noMatch) {
      AccessibilityInfo.announceForAccessibility(t('phc.patient.not_match_filter'));
    }
  }, [filters, noMatch, t]);

  const online = canSync ? undefined : skipToken;
  const patientList = useGetPhcWorkerPatientsQuery(canSync && profile ? profile.id : skipToken);

  useGetTransfersQuery(online);
  useGetScreeningQuestionnairesQuery(online);
  useGetCountriesQuery(online);
  useGetRegionsQuery(online);
  useGetProvincesQuery(online);
  useGetPhcServicesQuery(online);
  useGetPhcServiceWorkersQuery(
    canSync && profile?.phc_service_id ? { phc_service_id: profile.phc_service_id } : skipToken,
  );

  return (
    <View style={styles.container}>
      <CreateBar title={t('phc.patient.new')} onPress={() => router.push(routes.patientNew)} />
      <View style={styles.top}>
        <Text accessibilityRole="header" style={styles.title}>
          {t('phc.patient.list')}
        </Text>
        <Pressable
          // "Filter: 2" while filters are set, which the dot shows
          accessibilityLabel={
            isFiltered ? `${t('phc.patient.filter')}: ${Object.keys(filters).length}` : t('phc.patient.filter')
          }
          accessibilityRole="button"
          hitSlop={10}
          style={styles.filterButton}
          onPress={() => filterSheet.current?.present()}
        >
          <Icon color={theme.colors.primary} name="tune" size={25} />
          {isFiltered ? <View style={styles.dot} /> : null}
        </Pressable>
      </View>
      <FlatList
        contentContainerStyle={styles.list}
        data={shown}
        keyExtractor={(item) => String(item.id)}
        ListEmptyComponent={
          patientList.isFetching ? undefined : (
            <EmptyState
              icon={isFiltered ? 'filter-list-off' : 'people-outline'}
              title={t(isFiltered ? 'phc.patient.not_match_filter' : 'phc.patient.list_no_data')}
            />
          )
        }
        refreshControl={
          <RefreshControl
            enabled={canSync}
            refreshing={patientList.isFetching}
            onRefresh={() => void patientList.refetch()}
          />
        }
        renderItem={({ item }) => <PatientCard patient={item} />}
      />
      <PatientFilterSheet ref={filterSheet} onClose={() => filterSheet.current?.dismiss()} />
    </View>
  );
}

const useStyles = makeStyles((theme) => ({
  container: {
    backgroundColor: theme.colors.white,
    flex: 1,
  },
  top: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingBottom: Spacing.two,
    paddingHorizontal: Spacing.three,
    paddingTop: Spacing.three,
  },
  title: {
    color: theme.colors.text,
    flexShrink: 1,
    fontSize: 16,
    fontWeight: FontWeight.bold,
  },
  filterButton: {
    padding: Spacing.one,
  },
  dot: {
    backgroundColor: theme.colors.errorAccent,
    borderRadius: 4,
    height: 8,
    position: 'absolute',
    right: Spacing.one,
    top: Spacing.one,
    width: 8,
  },
  list: {
    flexGrow: 1,
    gap: 10,
    paddingBottom: Spacing.three,
    paddingHorizontal: Spacing.three,
  },
}));
