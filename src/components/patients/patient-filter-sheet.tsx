import {
  BottomSheetBackdrop,
  type BottomSheetBackdropProps,
  BottomSheetModal,
  BottomSheetScrollView,
  BottomSheetTextInput,
} from '@gorhom/bottom-sheet';
import { Button, Icon, Text, useTheme } from '@rneui/themed';
import { type Ref, useEffect, useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { DateField } from '@/components/date-field';
import { FormSelectField } from '@/components/form-select-field';
import { Stack } from '@/components/layout';
import { referralKey } from '@/components/patients/patient-badges';
import { TextField } from '@/components/text-field';
import { FontWeight, Spacing } from '@/constants/theme';
import { useTextFieldController } from '@/forms/use-text-field-controller';
import { useCloseOnBack } from '@/hooks/use-close-on-back';
import { useAppDispatch, useAppSelector } from '@/store/hooks';
import { filtersChanged, selectPatientFilters } from '@/store/patient-slice';
import { makeStyles } from '@/theme/make-styles';
import { type PatientFilters, REFERRAL_STATUS, TREATMENT_STATUS } from '@/types/patient';
import { parseDate } from '@/utils/date';
import { hasPatientFilters } from '@/utils/patient';

type FilterForm = Required<{ [K in keyof PatientFilters]: string }>;

const emptyForm: FilterForm = {
  first_name: '',
  last_name: '',
  date_of_birth_from: '',
  date_of_birth_to: '',
  treatment_status: '',
  referral_status: '',
};

const renderBackdrop = (props: BottomSheetBackdropProps) => (
  <BottomSheetBackdrop {...props} appearsOnIndex={0} disappearsOnIndex={-1} opacity={0.3} pressBehavior="none" />
);

export function PatientFilterSheet({ ref, onClose }: { ref: Ref<BottomSheetModal>; onClose: () => void }) {
  const [isOpen, setIsOpen] = useState(false);

  useCloseOnBack(isOpen, onClose);
  const { t } = useTranslation();
  const dispatch = useAppDispatch();
  const insets = useSafeAreaInsets();
  const filters = useAppSelector(selectPatientFilters);
  const styles = useStyles();
  const { theme } = useTheme();
  const { control, reset, handleSubmit, setValue, formState } = useForm<FilterForm>({
    defaultValues: { ...emptyForm, ...filters },
  });
  const from = useWatch({ control, name: 'date_of_birth_from' });
  const values = useWatch({ control });
  const canReset =
    hasPatientFilters(filters) ||
    Object.values(values).some((value) => typeof value === 'string' && value.trim() !== '');

  // The form follows the filters in use: after Apply or Reset they're its new starting values, so it isn't
  // "changed" until edited again, and closing it goes back to them (not to the filters it opened with)
  useEffect(() => {
    reset({ ...emptyForm, ...filters });
  }, [filters, reset]);

  const lastName = useTextFieldController({ control, name: 'last_name' });
  const firstName = useTextFieldController({ control, name: 'first_name' });
  const today = new Date();

  const apply = () =>
    handleSubmit((values) => {
      // Names are trimmed, so a stray space doesn't hide every patient; a field of spaces counts as empty
      const set = Object.fromEntries(
        Object.entries(values)
          .map(([key, value]) => [key, value.trim()])
          .filter(([, value]) => value !== ''),
      ) as PatientFilters;

      dispatch(filtersChanged(set));
      onClose();
    })();

  const resetFilters = () => {
    dispatch(filtersChanged({}));
    onClose();
  };

  return (
    <BottomSheetModal
      ref={ref}
      enablePanDownToClose
      // Otherwise one "Bottom Sheet" element that hides the fields from screen readers
      accessible={false}
      android_keyboardInputMode="adjustResize"
      backdropComponent={renderBackdrop}
      keyboardBehavior="interactive"
      keyboardBlurBehavior="restore"
      topInset={insets.top}
      onChange={(index) => setIsOpen(index >= 0)}
      // Next time it opens on the filters in use (the form's starting values), not what was changed and cancelled
      onDismiss={() => {
        setIsOpen(false);
        reset();
      }}
    >
      <BottomSheetScrollView
        contentContainerStyle={{ paddingBottom: insets.bottom + Spacing.three }}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.title}>
          <Icon
            accessibilityElementsHidden
            color={theme.colors.primary}
            importantForAccessibility="no-hide-descendants"
            name="filter-outline"
            size={30}
            type="material-community"
          />
          <Text accessibilityRole="header" style={styles.titleText}>
            {t('phc.patient.filter')}
          </Text>
        </View>
        <View style={styles.divider} />
        <View style={styles.body}>
          <View style={styles.columns}>
            <TextField
              {...lastName}
              containerStyle={styles.column}
              InputComponent={BottomSheetTextInput as never}
              label={t('phc.patient.last_name')}
              placeholder={t('phc.patient.last_name.placeholder')}
            />
            <TextField
              {...firstName}
              containerStyle={styles.column}
              InputComponent={BottomSheetTextInput as never}
              label={t('phc.patient.first_name')}
              placeholder={t('phc.patient.first_name.placeholder')}
            />
          </View>
          <Text style={styles.group}>{t('phc.patient.date_of_birth')}:</Text>
          <View style={styles.columns}>
            <View style={styles.column}>
              <DateField
                control={control}
                label={t('phc.patient.from_date')}
                maximumDate={today}
                name="date_of_birth_from"
                placeholder={t('phc.patient.from_date.placeholder')}
                // A new start clears the end, which may now be before it
                onPicked={() => setValue('date_of_birth_to', '', { shouldDirty: true })}
              />
            </View>
            <View style={styles.column}>
              <DateField
                control={control}
                label={t('phc.patient.to_date')}
                maximumDate={today}
                minimumDate={parseDate(from)}
                name="date_of_birth_to"
                placeholder={t('phc.patient.to_date.placeholder')}
              />
            </View>
          </View>
          <View style={styles.columns}>
            <View style={styles.column}>
              <FormSelectField
                control={control}
                label={t('phc.patient.treatment_status')}
                name="treatment_status"
                options={[
                  { value: TREATMENT_STATUS.FINISHED, label: t('phc.patient.treatment_status.finished') },
                  { value: TREATMENT_STATUS.PLANNED, label: t('phc.patient.treatment_status.planned') },
                  { value: TREATMENT_STATUS.ONGOING, label: t('phc.patient.treatment_status.ongoing') },
                ]}
                placeholder={t('phc.patient.treatment_status.placeholder')}
              />
            </View>
            <View style={styles.column}>
              <FormSelectField
                control={control}
                label={t('phc.patient.referral_status')}
                name="referral_status"
                options={[
                  { value: REFERRAL_STATUS.INVITED, label: t(referralKey(REFERRAL_STATUS.INVITED)) },
                  { value: REFERRAL_STATUS.ACCEPTED, label: t(referralKey(REFERRAL_STATUS.ACCEPTED)) },
                  { value: REFERRAL_STATUS.DECLINED, label: t(referralKey(REFERRAL_STATUS.DECLINED)) },
                ]}
                placeholder={t('phc.patient.referral_status.placeholder')}
              />
            </View>
          </View>
        </View>
        <Stack space="two" style={styles.buttons}>
          <Button disabled={!formState.isDirty} title={t('phc.patient.button.apply')} onPress={apply} />
          {/* Red: it clears every filter */}
          <Button color="error" disabled={!canReset} title={t('phc.patient.button.reset')} onPress={resetFilters} />
          <Button title={t('phc.appointment.button.cancel')} type="outline" onPress={onClose} />
        </Stack>
      </BottomSheetScrollView>
    </BottomSheetModal>
  );
}

const useStyles = makeStyles((theme) => ({
  title: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 5,
    margin: 15,
  },
  titleText: {
    color: theme.colors.text,
    flexShrink: 1,
    fontSize: 18,
    fontWeight: FontWeight.bold,
  },
  divider: {
    backgroundColor: theme.colors.inputBackground,
    height: 1,
  },
  body: {
    padding: Spacing.three,
  },
  columns: {
    alignItems: 'flex-start',
    flexDirection: 'row',
    gap: 10,
  },
  column: {
    flex: 1,
  },
  group: {
    color: theme.colors.text,
    fontWeight: FontWeight.bold,
    marginBottom: Spacing.two,
  },
  buttons: {
    paddingHorizontal: Spacing.three,
  },
}));
