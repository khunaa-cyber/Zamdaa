import { z } from 'zod';

import { parseDay, todayInUlaanbaatar, type ReviewStatus } from './verification';
import { OTHER_VEHICLE, seatLimit, type VehicleColor } from './vehicles';

/**
 * What a user fills in before the driver section opens, in two wizard steps:
 * who they are, then the car. Step three (photos of the papers) is in
 * verification.ts; an admin approves the whole set before routes go live.
 */
export type DriverPerson = {
  lastName: string;
  firstName: string;
  /** YYYY-MM-DD */
  birthDate: string;
  gender: 'female' | 'male';
  phone: string;
};

export type DriverVehicle = {
  make: string;
  model: string;
  color: VehicleColor;
  year: number;
  seats: number;
  plate: string;
};

export type DriverRegistration = DriverPerson & { vehicle: DriverVehicle };

export const MAX_SEATS = 8;
export const MIN_DRIVER_AGE = 18;

/** "32 уна" → "32УНА": plates are compared and stored without spaces, in capitals. */
export function normalizePlate(value: string): string {
  return value.replace(/[\s-]/g, '').toUpperCase();
}

/** Latin letters a phone keyboard may type, read as the Cyrillic letters on Mongolian plates. */
const latinToCyrillic: Record<string, string> = {
  A: 'А', B: 'Б', V: 'В', G: 'Г', D: 'Д', E: 'Е', J: 'Ж', Z: 'З', I: 'И', K: 'К', L: 'Л', M: 'М', N: 'Н', O: 'О',
  P: 'П', R: 'Р', S: 'С', T: 'Т', U: 'У', F: 'Ф', H: 'Х', C: 'Ц', Y: 'Ү', Q: 'Ө', W: 'В', X: 'Х',
};

/** "1234 unn" → "1234УНН". Keeps at most 4 digits followed by 3 letters, as typed so far. */
export function formatPlateInput(value: string): string {
  const upper = normalizePlate(value).replace(/[A-Z]/g, (letter) => latinToCyrillic[letter] ?? '');
  const digits = (upper.match(/^\d{0,4}/) ?? [''])[0];
  const letters = upper.slice(digits.length).replace(/[^А-ЯЁӨҮ]/g, '').slice(0, 3);
  return digits.length === 4 ? digits + letters : digits;
}

/** What passengers see: "Мөнх", "Хунцэнгэл" → "М.Хунцэнгэл". */
export function driverDisplayName(lastName: string, firstName: string): string {
  const initial = lastName.trim().charAt(0).toUpperCase();
  const first = firstName.trim();
  return initial ? `${initial}.${first}` : first;
}

/** Whole years between a YYYY-MM-DD birthday and today (YYYY-MM-DD). */
export function ageOn(birthDate: string, today: string): number {
  const [by, bm, bd] = birthDate.split('-').map(Number);
  const [ty, tm, td] = today.split('-').map(Number);
  return ty - by - (tm < bm || (tm === bm && td < bd) ? 1 : 0);
}

const name = (label: string) => z
  .string()
  .trim()
  .min(2, `${label} хамгийн багадаа 2 үсэг байна.`)
  .max(40, `${label} 40 тэмдэгтээс хэтрэхгүй.`)
  .regex(/^[\p{L}][\p{L}\s-]*$/u, `${label}д зөвхөн үсэг бичнэ үү.`);

const phoneSchema = z
  .string()
  .transform((value) => value.replace(/\D/g, '').replace(/^976/, ''))
  .pipe(z.string().regex(/^[6-9]\d{7}$/, 'Утасны дугаар 8 оронтой, 6–9-өөр эхэлнэ.'));

export type DriverPersonInput = { lastName: string; firstName: string; birthDate: string; gender: 'female' | 'male' | null; phone: string };
export type DriverPersonErrors = Partial<Record<keyof DriverPersonInput | 'face', string>>;

export function validateDriverPerson(input: DriverPersonInput, today = todayInUlaanbaatar()):
  | { ok: true; value: DriverPerson }
  | { ok: false; errors: DriverPersonErrors } {
  const errors: DriverPersonErrors = {};
  const lastName = name('Овог').safeParse(input.lastName);
  const firstName = name('Нэр').safeParse(input.firstName);
  const phone = phoneSchema.safeParse(input.phone);
  if (!lastName.success) errors.lastName = lastName.error.issues[0]?.message;
  if (!firstName.success) errors.firstName = firstName.error.issues[0]?.message;
  if (!phone.success) errors.phone = phone.error.issues[0]?.message;
  const birthDate = parseDay(input.birthDate);
  if (!birthDate) errors.birthDate = 'Төрсөн огноогоо он-сар-өдөр гэж бичнэ үү (жишээ: 1995-04-21).';
  else if (ageOn(birthDate, today) < MIN_DRIVER_AGE) errors.birthDate = `Жолооч ${MIN_DRIVER_AGE}-аас дээш настай байна.`;
  else if (ageOn(birthDate, today) > 90) errors.birthDate = 'Төрсөн оноо шалгана уу.';
  if (!input.gender) errors.gender = 'Хүйсээ сонгоно уу.';
  if (Object.keys(errors).length || !lastName.success || !firstName.success || !phone.success || !birthDate || !input.gender) return { ok: false, errors };
  return { ok: true, value: { lastName: lastName.data, firstName: firstName.data, birthDate, gender: input.gender, phone: phone.data } };
}

export type DriverVehicleInput = { make: string; model: string; color: VehicleColor | null; year: number | null; seats: number | null; plate: string };
export type DriverVehicleErrors = Partial<Record<keyof DriverVehicleInput | 'photo', string>>;

const PLATE = /^\d{4}[А-ЯЁӨҮ]{2,3}$/;

export function validateDriverVehicle(input: DriverVehicleInput):
  | { ok: true; value: DriverVehicle }
  | { ok: false; errors: DriverVehicleErrors } {
  const errors: DriverVehicleErrors = {};
  const make = input.make.trim();
  const model = input.model.trim();
  const plate = formatPlateInput(input.plate);
  if (!make) errors.make = 'Маркаа сонгоно уу.';
  if (model.length < 2 || model.length > 30) errors.model = make === OTHER_VEHICLE ? 'Машины нэрээ бичнэ үү.' : 'Загвараа сонгоно уу.';
  if (!input.color) errors.color = 'Өнгөө сонгоно уу.';
  if (!input.year) errors.year = 'Үйлдвэрлэсэн оноо сонгоно уу.';
  const limit = Math.min(MAX_SEATS, seatLimit(make, model));
  if (!input.seats) errors.seats = 'Суудлын тоогоо сонгоно уу.';
  else if (input.seats < 1 || input.seats > limit) errors.seats = `Энэ машинд ${limit} хүртэл зорчигч сууна.`;
  if (!PLATE.test(plate)) errors.plate = 'Улсын дугаар: 4 тоо, 3 үсэг (жишээ: 1234УБА).';
  if (Object.keys(errors).length || !input.color || !input.year || !input.seats) return { ok: false, errors };
  return { ok: true, value: { make, model, color: input.color, year: input.year, seats: input.seats, plate } };
}

const kycRowSchema = z.object({
  vehicle_model: z.string().nullable(),
  vehicle_plate: z.string().nullable(),
  // Missing until supabase/migrations/20261215074554_driver_vehicle_seats.sql is applied.
  vehicle_seats: z.number().int().nullable().optional(),
  vehicle_year: z.number().int().nullish(),
  last_name: z.string().nullish(),
  first_name: z.string().nullish(),
  birth_date: z.string().nullish(),
  license_number: z.string().nullish(),
  id_status: z.string(),
  license_status: z.string(),
  insurance_status: z.string(),
  selfie_status: z.string(),
  // Missing until supabase/migrations/20261223090000_driver_verification.sql is applied.
  review_status: z.enum(['incomplete', 'submitted', 'approved', 'rejected', 'expired']).optional(),
  reject_reason: z.string().nullish(),
  license_expires_at: z.string().nullish(),
  insurance_expires_at: z.string().nullish(),
  grace_until: z.string().nullish(),
});

export function mapKycRow(raw: unknown): DriverProfile {
  const row = kycRowSchema.parse(raw);
  return {
    vehicleModel: row.vehicle_model,
    vehiclePlate: row.vehicle_plate,
    seats: row.vehicle_seats ?? null,
    vehicleYear: row.vehicle_year ?? null,
    lastName: row.last_name ?? null,
    firstName: row.first_name ?? null,
    birthDate: row.birth_date ?? null,
    licenseNumber: row.license_number ?? null,
    verified: row.review_status === 'approved',
    reviewStatus: row.review_status ?? 'incomplete',
    rejectReason: row.reject_reason ?? null,
    licenseExpiresAt: row.license_expires_at ?? null,
    insuranceExpiresAt: row.insurance_expires_at ?? null,
    graceUntil: row.grace_until ?? null,
  };
}

/** A driver_kyc row as the app reads it. */
export type DriverProfile = {
  vehicleModel: string | null;
  vehiclePlate: string | null;
  seats: number | null;
  vehicleYear: number | null;
  lastName: string | null;
  firstName: string | null;
  birthDate: string | null;
  licenseNumber: string | null;
  /** True once an admin approved the documents. */
  verified: boolean;
  reviewStatus: ReviewStatus;
  rejectReason: string | null;
  licenseExpiresAt: string | null;
  insuranceExpiresAt: string | null;
  /** Drivers from before document checks may keep publishing until then. */
  graceUntil: string | null;
};

/** The same rule as driver_may_publish() in the database, which has the last word. */
export function mayPublishRoutes(profile: DriverProfile, now = new Date()): boolean {
  const today = todayInUlaanbaatar(now);
  const approved = profile.reviewStatus === 'approved' && (profile.licenseExpiresAt ?? '') >= today && (profile.insuranceExpiresAt ?? '') >= today;
  return approved || (profile.graceUntil !== null && Date.parse(profile.graceUntil) > now.getTime());
}

/** Only a car the user entered opens the driver section; an empty or half-made row does not. */
export function isDriverProfileComplete(profile: DriverProfile | null): profile is DriverProfile & { vehicleModel: string; vehiclePlate: string } {
  return Boolean(profile?.vehicleModel?.trim() && profile.vehiclePlate?.trim());
}

/**
 * registered: may open the driver section.
 * none: must register first (account) or finish the demo checklist (guest demo).
 */
export type DriverAccessStatus = 'loading' | 'error' | 'none' | 'registered';

export type ResolvedDriverAccess = {
  status: DriverAccessStatus;
  mode: 'account' | 'demo';
  profile: DriverProfile | null;
  verified: boolean;
  errorMessage: string | null;
};

/** Pure decision, shared with tests: who may enter the driver section. */
export function resolveDriverAccess(input: {
  accountId: string | null;
  demoApproved: boolean;
  query: { isPending: boolean; error: unknown; data: DriverProfile | null | undefined };
}): ResolvedDriverAccess {
  if (!input.accountId) {
    // Guest demo mode only: nothing is saved, so the demo checklist stands in for registration.
    return { status: input.demoApproved ? 'registered' : 'none', mode: 'demo', profile: null, verified: input.demoApproved, errorMessage: null };
  }
  if (input.query.error) {
    const message = input.query.error instanceof Error ? input.query.error.message : 'Жолоочийн мэдээлэл уншиж чадсангүй.';
    return { status: 'error', mode: 'account', profile: null, verified: false, errorMessage: message };
  }
  if (input.query.isPending) return { status: 'loading', mode: 'account', profile: null, verified: false, errorMessage: null };
  const profile = input.query.data ?? null;
  const registered = isDriverProfileComplete(profile);
  return { status: registered ? 'registered' : 'none', mode: 'account', profile, verified: registered && Boolean(profile?.verified), errorMessage: null };
}
