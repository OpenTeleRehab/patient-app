import type { Country } from '@/types/country';

// `regions` in order of preference (SIM country, then each device locale's region), any case; a region that isn't a
// defined country (another country's SIM, a numeric one like `419`) gives way to the next. With no match, a single
// defined country is still the right one, but picking the first of several is a guess the patient might not notice:
// the field stays empty, and as it's required they choose the dial code themselves.
export function pickDefaultCountry(countries: Country[], regions: (string | null | undefined)[]): string | undefined {
  for (const region of regions) {
    if (!region) continue;

    const match = countries.find((country) => country.iso_code.toLowerCase() === region.toLowerCase());

    if (match) return match.iso_code;
  }

  return countries.length === 1 ? countries[0].iso_code : undefined;
}

// The `country` header, which the gateway routes on: without it a request goes to the default country's patient
// service, which answers another country's token with 401. Patients never load the country list (only health
// worker screens do), so they fall back to the ISO code chosen at registration, the one their login sends.
export function userCountryIsoCode(
  countryId: number | undefined,
  countries: Country[],
  accountCountryCode: string | null,
): string | undefined {
  return countries.find((country) => country.id === countryId)?.iso_code || accountCountryCode || undefined;
}

// While a registration is in progress, the saved profile and account are still the previous user's on this phone:
// their country made therapist-service refuse a new health worker's profile ("Access denied", 403). A health worker
// registering by email has no country yet, so none is sent.
export function requestCountryIsoCode({
  accountCountryCode,
  countries,
  countryId,
  registration,
}: {
  accountCountryCode: string | null;
  countries: Country[];
  countryId: number | undefined;
  registration: { countryCode: string } | null;
}): string | undefined {
  if (registration) {
    return registration.countryCode || undefined;
  }

  return userCountryIsoCode(countryId, countries, accountCountryCode);
}
