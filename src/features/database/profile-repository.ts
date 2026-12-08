import { parseProfileRow, profileColumns } from '@/features/profile/remote';
import type { ProfileDetails, ProfileView } from '@/features/profile/types';
import { isSupabaseConfigured, supabase } from './supabase';

export async function fetchProfile(profileId: string): Promise<ProfileView> {
  if (!supabase || !isSupabaseConfigured) {
    throw new Error('Supabase тохиргоо дутуу байна.');
  }

  const { data, error } = await supabase
    .from('profiles')
    .select(profileColumns)
    .eq('id', profileId)
    .maybeSingle();

  if (error) throw new Error(`Supabase-аас профайл уншиж чадсангүй: ${error.message}`);
  if (!data) throw new Error('Supabase-д энэ профайл олдсонгүй. Seed скрипт ажилласан эсэхийг шалгана уу.');
  return parseProfileRow(data);
}

export class ProfileSaveError extends Error {
  constructor(message: string, readonly code?: string) {
    super(message);
    this.name = 'ProfileSaveError';
  }
}

/** Updates only user-editable columns; RLS limits the write to the signed-in owner. */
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
    .select(profileColumns)
    .maybeSingle();

  if (error) throw new ProfileSaveError(error.message, error.code);
  if (!data) throw new ProfileSaveError('Профайл шинэчлэх эрхгүй байна. Дахин нэвтэрнэ үү.');
  return parseProfileRow(data);
}
