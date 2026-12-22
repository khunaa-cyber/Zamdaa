import { z } from 'zod';

import type { ProfileGender, ProfileView } from './types';

/** Columns anyone may read. Phone is private to its owner: see `my_profile()` in supabase/migrations. */
export const publicProfileColumns = 'id, full_name, rating_avg, is_verified';

export const profileRowSchema = z.object({
  id: z.string().uuid(),
  full_name: z.string().nullable(),
  phone: z.string().nullish(),
  gender: z.string().nullish(),
  rating_avg: z.union([z.number(), z.string()]).transform(Number).pipe(z.number().finite()),
  is_verified: z.boolean(),
  role: z.string().nullish(),
});

export type ProfileRow = z.input<typeof profileRowSchema>;

function toGender(value: string | null | undefined): ProfileGender {
  return value === 'female' || value === 'male' ? value : 'unspecified';
}

export function mapProfileRow(row: z.output<typeof profileRowSchema>): ProfileView {
  return {
    id: row.id,
    fullName: row.full_name?.trim() || 'Хэрэглэгч',
    phone: row.phone ?? '',
    gender: toGender(row.gender),
    rating: row.rating_avg,
    isVerified: row.is_verified,
    isAdmin: row.role === 'admin',
  };
}

export function parseProfileRow(data: unknown): ProfileView {
  const parsed = profileRowSchema.safeParse(data);
  if (!parsed.success) throw new Error('Supabase профайлын өгөгдлийн бүтэц migration-тэй тохирохгүй байна.');
  return mapProfileRow(parsed.data);
}
