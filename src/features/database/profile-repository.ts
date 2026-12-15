import { parseProfileRow, publicProfileColumns } from '@/features/profile/remote';
import type { ProfileDetails, ProfileView } from '@/features/profile/types';
import { isSupabaseConfigured, supabase } from './supabase';

/** Name, rating and verified badge of any profile; phone and gender stay empty. */
export async function fetchPublicProfile(profileId: string): Promise<ProfileView> {
  if (!supabase || !isSupabaseConfigured) {
    throw new Error('Supabase тохиргоо дутуу байна.');
  }

  const { data, error } = await supabase
    .from('profiles')
    .select(publicProfileColumns)
    .eq('id', profileId)
    .maybeSingle();

  if (error) throw new Error(`Supabase-аас профайл уншиж чадсангүй: ${error.message}`);
  if (!data) throw new Error('Supabase-д энэ профайл олдсонгүй. Seed скрипт ажилласан эсэхийг шалгана уу.');
  return parseProfileRow(data);
}

/** The signed-in user's own profile, including the phone number nobody else can read. */
export async function fetchOwnProfile(): Promise<ProfileView> {
  if (!supabase || !isSupabaseConfigured) {
    throw new Error('Supabase тохиргоо дутуу байна.');
  }

  const { data, error } = await supabase.rpc('my_profile').maybeSingle();
  if (error) throw new Error(`Supabase-аас профайл уншиж чадсангүй: ${error.message}`);
  if (!data) throw new Error('Таны профайл олдсонгүй. Дахин нэвтэрнэ үү.');
  return parseProfileRow(data);
}

export class ProfileSaveError extends Error {
  constructor(message: string, readonly code?: string) {
    super(message);
    this.name = 'ProfileSaveError';
  }
}

/** Updates only user-editable columns; the database refuses any other column or another user's row. */
export async function updateProfile(profileId: string, details: ProfileDetails): Promise<ProfileView> {
  if (!supabase || !isSupabaseConfigured) {
    throw new ProfileSaveError('Supabase тохиргоо дутуу байна.');
  }

  const { data, error } = await supabase
    .from('profiles')
    .update({
      full_name: details.fullName,
      phone: details.phone || null,
      gender: details.gender === 'unspecified' ? null : details.gender,
      updated_at: new Date().toISOString(),
    })
    .eq('id', profileId)
    .select('id')
    .maybeSingle();

  if (error) throw new ProfileSaveError(error.message, error.code);
  if (!data) throw new ProfileSaveError('Профайл шинэчлэх эрхгүй байна. Дахин нэвтэрнэ үү.');
  return fetchOwnProfile();
}
