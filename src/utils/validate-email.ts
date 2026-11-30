// Deliberately loose: the server has the final say
const EMAIL_PATTERN = /^[^\s@]+@[^\s@.]+(\.[^\s@.]+)*\.[a-z]{2,}$/i;

export const isValidEmail = (email: string) => {
  const trimmed = email.trim();

  return trimmed.length <= 254 && !trimmed.includes('..') && EMAIL_PATTERN.test(trimmed);
};
