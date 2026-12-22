import { describe, expect, it } from 'vitest';

import {
  ageOn, driverDisplayName, formatPlateInput, isDriverProfileComplete, mapKycRow, normalizePlate, resolveDriverAccess, validateDriverPerson, validateDriverVehicle,
} from '../registration';
import { composeVehicleModel, parseVehicleModel, seatLimit, vehicleYears } from '../vehicles';

const person = { lastName: ' Мөнх ', firstName: 'Хунцэнгэл', birthDate: '1995.4.21', gender: 'male' as const, phone: '9911 2233' };
const car = { make: 'Hyundai', model: 'Accent', color: 'Цагаан' as const, year: 2015, seats: 4, plate: '1234 unn' };
const kyc = { vehicle_model: 'Toyota Prius', vehicle_plate: '1234УБА', id_status: 'pending', license_status: 'pending', insurance_status: 'pending', selfie_status: 'pending' };

describe('driver registration', () => {
  it('checks who the driver is', () => {
    expect(validateDriverPerson(person, '2026-12-22')).toEqual({
      ok: true, value: { lastName: 'Мөнх', firstName: 'Хунцэнгэл', birthDate: '1995-04-21', gender: 'male', phone: '99112233' },
    });
    const empty = validateDriverPerson({ lastName: '', firstName: '1', birthDate: '', gender: null, phone: '' }, '2026-12-22');
    expect(empty.ok).toBe(false);
    if (!empty.ok) expect(Object.keys(empty.errors).sort()).toEqual(['birthDate', 'firstName', 'gender', 'lastName', 'phone']);
  });

  it('refuses drivers under 18', () => {
    expect(ageOn('2008-12-23', '2026-12-22')).toBe(17);
    expect(ageOn('2008-12-22', '2026-12-22')).toBe(18);
    const young = validateDriverPerson({ ...person, birthDate: '2008-12-23' }, '2026-12-22');
    expect(young.ok ? null : young.errors.birthDate).toContain('18');
  });

  it('shows passengers the initial and the first name', () => {
    expect(driverDisplayName('мөнх', 'Хунцэнгэл')).toBe('М.Хунцэнгэл');
    expect(driverDisplayName('', 'Бат')).toBe('Бат');
  });

  it('types plates as 4 digits and 3 Cyrillic letters', () => {
    expect(formatPlateInput('1234 unn')).toBe('1234УНН');
    expect(formatPlateInput('12-34уба')).toBe('1234УБА');
    expect(formatPlateInput('12ab')).toBe('12');
    expect(formatPlateInput('1234УБАХ')).toBe('1234УБА');
    expect(normalizePlate('32-уна')).toBe('32УНА');
  });

  it('checks the car and caps seats by model', () => {
    expect(validateDriverVehicle(car)).toEqual({ ok: true, value: { ...car, plate: '1234УНН' } });
    expect(seatLimit('Hyundai', 'Accent')).toBe(4);
    const big = validateDriverVehicle({ ...car, seats: 5 });
    expect(big.ok ? null : big.errors.seats).toContain('4 хүртэл');
    const empty = validateDriverVehicle({ make: '', model: '', color: null, year: null, seats: null, plate: '12' });
    expect(empty.ok).toBe(false);
    if (!empty.ok) expect(Object.keys(empty.errors).sort()).toEqual(['color', 'make', 'model', 'plate', 'seats', 'year']);
  });

  it('stores the car as one line and reads it back', () => {
    for (const choice of [{ make: 'Toyota', model: 'Land Cruiser', color: 'Хар' as const }, { make: 'Toyota', model: 'Бусад', color: 'Шар' as const }, { make: 'Бусад', model: 'Ford Focus', color: 'Бор' as const }]) {
      expect(parseVehicleModel(composeVehicleModel(choice))).toEqual(choice);
    }
    expect(composeVehicleModel({ make: 'Hyundai', model: 'Accent', color: 'Цагаан' })).toBe('Hyundai Accent · Цагаан');
    expect(parseVehicleModel('Toyota Prius')).toBeNull();
    expect(vehicleYears(new Date('2026-06-01'))[0]).toBe(2027);
  });

  it('counts only a row with a car as a driver profile', () => {
    expect(isDriverProfileComplete(null)).toBe(false);
    expect(isDriverProfileComplete(mapKycRow({ ...kyc, vehicle_model: null }))).toBe(false);
    expect(isDriverProfileComplete(mapKycRow({ ...kyc, vehicle_plate: '  ' }))).toBe(false);
    expect(isDriverProfileComplete(mapKycRow(kyc))).toBe(true);
  });

  it('reads rows from before the seats and review columns existed', () => {
    expect(mapKycRow(kyc)).toEqual({ vehicleModel: 'Toyota Prius', vehiclePlate: '1234УБА', seats: null, vehicleYear: null, lastName: null, firstName: null, birthDate: null, licenseNumber: null, verified: false, reviewStatus: 'incomplete', rejectReason: null, licenseExpiresAt: null, insuranceExpiresAt: null, graceUntil: null });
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
