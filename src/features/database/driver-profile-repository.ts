import { mapKycRow, type DriverProfile, type DriverRegistration } from '@/features/driver/registration';
import { isSupabaseConfigured, supabase } from './supabase';

/**
 * The signed-in user's driver profile: their own driver_kyc row (RLS: owner only)
 * and the name and phone on their profile. Nothing here approves documents.
 */

function client() {
  if (!supabase || !isSupabaseConfigured) throw new Error('Сервертэй холбогдох тохиргоо дутуу байна.');
  return supabase;
}

export async function fetchMyDriverProfile(userId: string): Promise<DriverProfile | null> {
  // `*` keeps reads working before the vehicle_seats column exists.
  const { data, error } = await client().from('driver_kyc').select('*').eq('user_id', userId).maybeSingle();
  if (error) throw new Error(`Жолоочийн мэдээлэл уншиж чадсангүй: ${error.message}`);
  return data ? mapKycRow(data) : null;
}

export class DriverProfileSaveError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'DriverProfileSaveError';
  }
}

function saveMessage(error: { code?: string; message: string }): string {
  if (error.code === '23505') return 'Энэ утасны дугаар өөр бүртгэлд ашиглагдаж байна.';
  if (error.code === 'PGRST204' || /vehicle_seats/.test(error.message)) return 'Өгөгдлийн сангийн шинэчлэл (vehicle_seats) хийгдээгүй байна.';
  if (/Invalid plate/.test(error.message)) return 'Улсын дугаар буруу байна (жишээ: 1234УБА).';
  return error.message;
}

export async function saveMyDriverProfile(userId: string, input: DriverRegistration): Promise<DriverProfile> {
  const db = client();
  const now = new Date().toISOString();
  const { data: profileRow, error: profileError } = await db
    .from('profiles')
    .update({ full_name: input.fullName, phone: input.phone, updated_at: now })
    .eq('id', userId)
    .select('id')
    .maybeSingle();
  if (profileError) throw new DriverProfileSaveError(saveMessage(profileError));
  if (!profileRow) throw new DriverProfileSaveError('Профайл шинэчлэх эрхгүй байна. Дахин нэвтэрнэ үү.');

  const { data, error } = await db
    .from('driver_kyc')
    .upsert(
      { user_id: userId, vehicle_model: input.vehicleModel, vehicle_plate: input.vehiclePlate, vehicle_seats: input.seats, updated_at: now },
      { onConflict: 'user_id' },
    )
    .select('*')
    .single();
  if (error) throw new DriverProfileSaveError(saveMessage(error));
  return mapKycRow(data);
}
