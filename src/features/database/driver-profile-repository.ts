import { driverDisplayName, mapKycRow, type DriverProfile, type DriverRegistration, type DriverVehicle } from '@/features/driver/registration';
import { composeVehicleModel } from '@/features/driver/vehicles';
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
  if (error.code === 'PGRST204' || /vehicle_seats|vehicle_year|first_name|last_name|birth_date/.test(error.message)) {
    return 'Өгөгдлийн сангийн шинэчлэл (driver_verification) хийгдээгүй байна.';
  }
  if (/Invalid plate/.test(error.message)) return 'Улсын дугаар буруу байна (жишээ: 1234УБА).';
  return error.message;
}

function vehicleColumns(vehicle: DriverVehicle) {
  return { vehicle_model: composeVehicleModel(vehicle), vehicle_year: vehicle.year, vehicle_plate: vehicle.plate, vehicle_seats: vehicle.seats };
}

/** Only the car, for a driver who opens "Машины мэдээлэл" from the profile. */
export async function saveMyVehicle(userId: string, vehicle: DriverVehicle): Promise<DriverProfile> {
  const { data, error } = await client()
    .from('driver_kyc')
    .upsert({ user_id: userId, ...vehicleColumns(vehicle), updated_at: new Date().toISOString() }, { onConflict: 'user_id' })
    .select('*')
    .single();
  if (error) throw new DriverProfileSaveError(saveMessage(error));
  return mapKycRow(data);
}

export async function saveMyDriverProfile(userId: string, input: DriverRegistration): Promise<DriverProfile> {
  const db = client();
  const now = new Date().toISOString();
  const { data: profileRow, error: profileError } = await db
    .from('profiles')
    .update({ full_name: driverDisplayName(input.lastName, input.firstName), phone: input.phone, gender: input.gender, updated_at: now })
    .eq('id', userId)
    .select('id')
    .maybeSingle();
  if (profileError) throw new DriverProfileSaveError(saveMessage(profileError));
  if (!profileRow) throw new DriverProfileSaveError('Профайл шинэчлэх эрхгүй байна. Дахин нэвтэрнэ үү.');

  const { data, error } = await db
    .from('driver_kyc')
    .upsert(
      {
        user_id: userId,
        last_name: input.lastName,
        first_name: input.firstName,
        birth_date: input.birthDate,
        ...vehicleColumns(input.vehicle),
        updated_at: now,
      },
      { onConflict: 'user_id' },
    )
    .select('*')
    .single();
  if (error) throw new DriverProfileSaveError(saveMessage(error));
  return mapKycRow(data);
}
