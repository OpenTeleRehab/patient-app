import { z } from 'zod';

import { INVALID_PHONE_NUMBER_KEY, isPlausiblePhoneNumber } from '@/utils/phone-number';
import { isValidEmail } from '@/utils/validate-email';

// Messages are translation keys, translated when shown, so a language switch applies to errors already on screen

export const emailSchema = z
  .string()
  .trim()
  .min(1, 'error.message.required')
  .refine(isValidEmail, 'error.message.email');

// The server checks the password. Not trimmed: spaces can be part of a password.
export const passwordSchema = z.string().min(1, 'error.message.password');

// National, or with its country code (+855…, 00855…): whether that code is the selected country's is checked on sending
export const phoneNumberSchema = z
  .string()
  .min(1, 'error.message.required')
  .refine(isPlausiblePhoneNumber, INVALID_PHONE_NUMBER_KEY);
