// E.164 allows 15 digits with the country code
const MAX_INTERNATIONAL_DIGITS = 15;
const MIN_NATIONAL_DIGITS = 6;

export const INVALID_PHONE_NUMBER_KEY = 'error.message.phone.invalid';

// The server's refusals of /register/send-code. The first also stands for a number the phone lookup doesn't know.
export const NO_PATIENT_FOUND = 'error.no_patient_found';
const SMS_GATEWAY_FAILED = 'error.sms_gateway';

// A leading + stays until the number is sent: only then is it known which country's code to take off
export const keepPhoneCharacters = (text: string) => text.replace(/[^\d+]/g, '').replace(/(?!^)\+/g, '');

export const isPlausiblePhoneNumber = (value: string) =>
  new RegExp(`^\\d{${MIN_NATIONAL_DIGITS},${MAX_INTERNATIONAL_DIGITS}}$`).test(
    value.replace(/^\+/, '').replace(/^0+/, ''),
  );

// Null when it can't be this country's number. The code is only taken off after a + or 00: 085 512 345 typed without
// its 0 also starts with 855. Digits stay a string, since a number over 2^53 would be rounded.
export function toInternationalPhone(dialCode: string, value: string) {
  if (!dialCode) {
    return null;
  }

  let national = value;

  if (value.startsWith('+')) {
    if (!value.startsWith(`+${dialCode}`)) {
      return null;
    }

    national = value.slice(dialCode.length + 1);
  } else if (value.startsWith(`00${dialCode}`)) {
    national = value.slice(dialCode.length + 2);
  }

  national = national.replace(/^0+/, '');

  const phone = `${dialCode}${national}`;

  return /^\d+$/.test(phone) && national.length >= MIN_NATIONAL_DIGITS && phone.length <= MAX_INTERNATIONAL_DIGITS
    ? phone
    : null;
}

export function phoneRefusalKey(serverMessage: string | undefined) {
  switch (serverMessage) {
    case NO_PATIENT_FOUND:
      return 'error.message.phone.created';
    case SMS_GATEWAY_FAILED:
      return 'error.message.sms.send_failed';
    default:
      return 'error.message.generic';
  }
}
