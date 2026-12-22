import { z } from 'zod';

import { todayInUlaanbaatar, type ReviewStatus } from './verification';

/**
 * What a user fills in before the driver section opens: name, phone and car.
 * Publishing a route also needs approved documents (see verification.ts).
 */
export type DriverRegistration = {
  fullName: string;
  phone: string;
  vehicleModel: string;
  vehiclePlate: string;
  seats: number;
};

export type DriverRegistrationInput = Omit<DriverRegistration, 'seats'> & { seats: string };

export const MAX_SEATS = 8;

/** "32 уна" → "32УНА": plates are compared and stored without spaces, in capitals. */
export function normalizePlate(value: string): string {
  return value.replace(/[\s-]/g, '').toUpperCase();
}

export const driverRegistrationSchema = z.object({
  fullName: z.string().trim().min(2, 'Нэр хамгийн багадаа 2 үсэг байна.').max(40, 'Нэр 40 тэмдэгтээс хэтрэхгүй.'),
  phone: z
    .string()
    .transform((value) => value.replace(/\D/g, '').replace(/^976/, ''))
    .pipe(z.string().regex(/^[6-9]\d{7}$/, 'Утасны дугаар 8 оронтой, 6–9-өөр эхэлнэ.')),
  vehicleModel: z.string().trim().min(2, 'Машины марк, загвараа бичнэ үү.').max(60, 'Машины нэр 60 тэмдэгтээс хэтрэхгүй.'),
  vehiclePlate: z
    .string()
    .transform(normalizePlate)
    .pipe(z.string().regex(/^\d{4}[А-ЯЁӨҮ]{2,3}$/, 'Улсын дугаар: 4 тоо, 2–3 кирилл үсэг (жишээ: 1234УБА).')),
  seats: z
    .string()
    .trim()
    .regex(/^\d+$/, `Суудлын тоо 1–${MAX_SEATS}.`)
    .transform(Number)
    .pipe(z.number().int().min(1, `Суудлын тоо 1–${MAX_SEATS}.`).max(MAX_SEATS, `Суудлын тоо 1–${MAX_SEATS}.`)),
});

export type DriverRegistrationErrors = Partial<Record<keyof DriverRegistration, string>>;

export type DriverRegistrationResult =
  | { ok: true; value: DriverRegistration }
  | { ok: false; errors: DriverRegistrationErrors };

const fields = ['fullName', 'phone', 'vehicleModel', 'vehiclePlate', 'seats'] as const;

export function validateDriverRegistration(input: DriverRegistrationInput): DriverRegistrationResult {
  const result = driverRegistrationSchema.safeParse(input);
  if (result.success) return { ok: true, value: result.data };
  const errors: DriverRegistrationErrors = {};
  for (const issue of result.error.issues) {
    const field = fields.find((name) => name === issue.path[0]);
    if (field && !errors[field]) errors[field] = issue.message;
  }
  return { ok: false, errors };
}

const kycRowSchema = z.object({
  vehicle_model: z.string().nullable(),
  vehicle_plate: z.string().nullable(),
  // Missing until supabase/migrations/20261215074554_driver_vehicle_seats.sql is applied.
  vehicle_seats: z.number().int().nullable().optional(),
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
