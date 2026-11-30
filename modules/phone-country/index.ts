import { requireOptionalNativeModule } from 'expo';

type PhoneCountryModule = {
  getSimCountry(): string | null;
  getNetworkCountry(): string | null;
};

// Android only; null on iOS (no SIM or network country is available there) and in Expo Go
const PhoneCountry = requireOptionalNativeModule<PhoneCountryModule>('PhoneCountry');

// The SIM's country, then the mobile network's: a phone without a SIM (or with one not ready yet) still knows the
// network it's on, which is a better guess than the device language's region (an en-GB phone in Cambodia)
export function getPhoneCountries(): (string | null)[] {
  if (!PhoneCountry) {
    return [];
  }

  return [PhoneCountry.getSimCountry(), PhoneCountry.getNetworkCountry()];
}
