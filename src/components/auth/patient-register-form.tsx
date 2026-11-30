import { zodResolver } from '@hookform/resolvers/zod';
import { Button, Text } from '@rneui/themed';
import { getLocales } from 'expo-localization';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { useForm, useFormState, useWatch } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { Keyboard, StyleSheet, View } from 'react-native';
import { z } from 'zod';

import { showPatientRegisterError } from '@/components/auth/register-error';
import { FieldLabel } from '@/components/field-label';
import { useFieldStyles } from '@/components/field-styles';
import { Box, Inline } from '@/components/layout';
import { PhoneNumberInput } from '@/components/phone-number-input';
import { SelectField } from '@/components/select-field';
import { phoneNumberSchema } from '@/forms/schemas';
import { useLoading } from '@/hooks/use-loading';
import { getPhoneCountries } from '@/modules/phone-country';
import { routes } from '@/navigation/routes';
import { useGetDefinedCountriesQuery } from '@/store/api/country-api';
import { startPatientRegistration } from '@/store/auth-thunks';
import { selectDefinedCountries } from '@/store/country-slice';
import { useAppDispatch, useAppSelector } from '@/store/hooks';
import type { Country } from '@/types/country';
import { pickDefaultCountry } from '@/utils/country';
import { INVALID_PHONE_NUMBER_KEY, toInternationalPhone } from '@/utils/phone-number';

const patientSchema = z.object({
  countryCode: z.string().min(1, 'error.message.required'),
  phoneNumber: phoneNumberSchema,
});

// The SIM's country, the mobile network's, then the device languages' regions (`pickDefaultCountry`). iOS has neither
// of the first two, so there only the languages count.
function useDeviceCountryCode(countries: Country[]) {
  // Read on mount, so a SIM or language changed meanwhile is used the next time Register opens
  const [regions] = useState(() => [...getPhoneCountries(), ...getLocales().map((locale) => locale.regionCode)]);

  return pickDefaultCountry(countries, regions);
}

export function PatientRegisterForm() {
  const { t } = useTranslation();
  const fieldStyles = useFieldStyles();
  const dispatch = useAppDispatch();
  const { track } = useLoading();

  // Refreshes the persisted list when online; the saved copy shows it offline and after a restart
  useGetDefinedCountriesQuery();
  const countries = useAppSelector(selectDefinedCountries);

  const form = useForm({
    resolver: zodResolver(patientSchema),
    mode: 'onTouched',
    defaultValues: { countryCode: '', phoneNumber: '' },
  });
  const { getFieldState, setValue } = form;
  const [countryCode, phoneNumber] = useWatch({ control: form.control, name: ['countryCode', 'phoneNumber'] });
  const { errors } = useFormState({ control: form.control, name: 'phoneNumber' });
  const phoneError = errors.phoneNumber?.message ? t(errors.phoneNumber.message) : undefined;

  const deviceCountryCode = useDeviceCountryCode(countries);

  useEffect(() => {
    if (deviceCountryCode && !getFieldState('countryCode').isDirty) {
      setValue('countryCode', deviceCountryCode);
    }
  }, [deviceCountryCode, getFieldState, setValue]);

  const dialCodeOf = (isoCode: string) => countries.find((country) => country.iso_code === isoCode)?.phone_code ?? '';

  const register = form.handleSubmit(async (values) => {
    const dialCode = dialCodeOf(values.countryCode);
    const phone = toInternationalPhone(dialCode, values.phoneNumber);

    if (!phone) {
      form.setError('phoneNumber', { type: 'validate', message: INVALID_PHONE_NUMBER_KEY }, { shouldFocus: true });
      return;
    }

    // Closed before the loading overlay and any error dialog, so neither opens while it slides down
    Keyboard.dismiss();
    try {
      await track(dispatch(startPatientRegistration({ dialCode, phone })).unwrap());

      router.push(routes.verifyPhone);
    } catch (error) {
      await showPatientRegisterError(error);
    }
  });

  return (
    <>
      <Box>
        <FieldLabel>{t('register.phone.label')}</FieldLabel>
        <Inline alignY="top" space={5}>
          <View style={styles.dialCode}>
            <SelectField
              accessibilityLabel={t('common.country')}
              containerStyle={styles.flush}
              options={countries.map((country) => ({
                value: country.iso_code,
                label: `${country.name} (+${country.phone_code})`,
                inputLabel: `+${country.phone_code}`,
              }))}
              sheetHeight={0.85}
              value={countryCode || undefined}
              onChange={(isoCode) => setValue('countryCode', isoCode, { shouldDirty: true, shouldValidate: true })}
            />
          </View>
          <Box flex={1}>
            <PhoneNumberInput
              allowInternational
              accessibilityLabel={t('register.phone.label')}
              control={form.control}
              name="phoneNumber"
              placeholder={t('register.placeholder.phone')}
            />
          </Box>
        </Inline>
        {phoneError ? <Text style={fieldStyles.error}>{phoneError}</Text> : null}
      </Box>

      <Box marginTop={10}>
        <Button disabled={!phoneNumber || !countryCode} title={t('common.next')} onPress={() => register()} />
      </Box>
    </>
  );
}

const styles = StyleSheet.create({
  flush: {
    marginBottom: 0,
  },
  dialCode: {
    width: '35%',
  },
});
