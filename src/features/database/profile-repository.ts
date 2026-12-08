import { parseProfileRow, profileColumns } from '@/features/profile/remote';
import type { ProfileView } from '@/features/profile/types';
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
