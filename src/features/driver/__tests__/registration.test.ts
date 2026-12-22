import { describe, expect, it } from 'vitest';

import { isDriverProfileComplete, mapKycRow, normalizePlate, resolveDriverAccess, validateDriverRegistration } from '../registration';

const valid = { fullName: 'Бат', phone: '9911 2233', vehicleModel: 'Toyota Prius', vehiclePlate: '1234 уба', seats: '3' };
const kyc = { vehicle_model: 'Toyota Prius', vehicle_plate: '1234УБА', id_status: 'pending', license_status: 'pending', insurance_status: 'pending', selfie_status: 'pending' };

describe('driver registration', () => {
  it('normalizes the phone, plate and seats', () => {
    expect(validateDriverRegistration(valid)).toEqual({ ok: true, value: { fullName: 'Бат', phone: '99112233', vehicleModel: 'Toyota Prius', vehiclePlate: '1234УБА', seats: 3 } });
    expect(normalizePlate('32-уна')).toBe('32УНА');
  });

  it('requires every field', () => {
    const result = validateDriverRegistration({ fullName: '', phone: '', vehicleModel: '', vehiclePlate: 'abc', seats: '0' });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(Object.keys(result.errors).sort()).toEqual(['fullName', 'phone', 'seats', 'vehicleModel', 'vehiclePlate']);
  });

  it('counts only a row with a car as a driver profile', () => {
    expect(isDriverProfileComplete(null)).toBe(false);
    expect(isDriverProfileComplete(mapKycRow({ ...kyc, vehicle_model: null }))).toBe(false);
    expect(isDriverProfileComplete(mapKycRow({ ...kyc, vehicle_plate: '  ' }))).toBe(false);
    expect(isDriverProfileComplete(mapKycRow(kyc))).toBe(true);
  });

  it('reads rows from before the seats and review columns existed', () => {
    expect(mapKycRow(kyc)).toEqual({ vehicleModel: 'Toyota Prius', vehiclePlate: '1234УБА', seats: null, verified: false, reviewStatus: 'incomplete', rejectReason: null, licenseExpiresAt: null, insuranceExpiresAt: null, graceUntil: null });
  });
});

describe('driver section access', () => {
  const none = { isPending: false, error: null, data: null };

  it('keeps a signed-in user without a driver profile out, whatever the demo flag says', () => {
    expect(resolveDriverAccess({ accountId: 'u1', demoApproved: true, query: none }).status).toBe('none');
  });

  it('lets a registered account in', () => {
    const access = resolveDriverAccess({ accountId: 'u1', demoApproved: false, query: { ...none, data: mapKycRow(kyc) } });
    expect(access).toMatchObject({ status: 'registered', mode: 'account', verified: false });
  });

  it('waits while loading and reports errors', () => {
    expect(resolveDriverAccess({ accountId: 'u1', demoApproved: false, query: { ...none, isPending: true } }).status).toBe('loading');
    expect(resolveDriverAccess({ accountId: 'u1', demoApproved: false, query: { ...none, error: new Error('x') } })).toMatchObject({ status: 'error', errorMessage: 'x' });
  });

  it('uses the demo checklist only for guests', () => {
    expect(resolveDriverAccess({ accountId: null, demoApproved: false, query: none }).status).toBe('none');
    expect(resolveDriverAccess({ accountId: null, demoApproved: true, query: none }).status).toBe('registered');
  });
});
