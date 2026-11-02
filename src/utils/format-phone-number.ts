// "(+855)-12345678" from dial code 855 and the full number 85512345678
export function formatPhoneNumber(dialCode: string | null | undefined, phoneNumber: string | null | undefined) {
  if (!phoneNumber) {
    return '';
  }

  return dialCode ? `(+${dialCode})-${phoneNumber.replace(dialCode, '')}` : phoneNumber;
}
