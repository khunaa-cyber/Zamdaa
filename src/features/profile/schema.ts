import { z } from 'zod';

import type { ProfileDetails } from './types';

export const profileDetailsSchema = z.object({
  fullName: z
    .string()
    .trim()
    .min(2, 'Нэр хамгийн багадаа 2 үсэг байна.')
    .max(40, 'Нэр 40 тэмдэгтээс хэтрэхгүй.'),
  phone: z
    .string()
    .transform((value) => value.replace(/\D/g, '').replace(/^976/, ''))
    .pipe(z.string().regex(/^(?:[6-9]\d{7})?$/, 'Утасны дугаар 8 оронтой, 6–9-өөр эхэлнэ.')),
  gender: z.enum(['female', 'male', 'unspecified']),
});

export type ProfileFieldErrors = Partial<Record<keyof ProfileDetails, string>>;

export type ProfileValidationResult =
  | { ok: true; value: ProfileDetails }
  | { ok: false; errors: ProfileFieldErrors };

export function validateProfileDetails(input: ProfileDetails): ProfileValidationResult {
  const result = profileDetailsSchema.safeParse(input);
  if (result.success) return { ok: true, value: result.data };
  const errors: ProfileFieldErrors = {};
  for (const issue of result.error.issues) {
    const field = issue.path[0];
    if ((field === 'fullName' || field === 'phone' || field === 'gender') && !errors[field]) errors[field] = issue.message;
  }
  return { ok: false, errors };
}
