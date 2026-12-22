import { describe, expect, it } from 'vitest';

import { mapKycRow, mayPublishRoutes } from '../registration';
import { documentKinds, mapSubmission, parseDay, todayInUlaanbaatar, validateSubmission, verificationMessage } from '../verification';

const row = { vehicle_model: 'Toyota Prius', vehicle_plate: '1234УБА', id_status: 'approved', license_status: 'approved', insurance_status: 'approved', selfie_status: 'approved' };
const now = new Date('2026-12-22T04:00:00Z');

describe('driver documents', () => {
  it('reads the usual ways to write a day and refuses days that do not exist', () => {
    for (const value of ['2028-05-31', '2028.5.31', '2028/05/31', ' 20280531 ']) expect(parseDay(value)).toBe('2028-05-31');
    for (const value of ['', '2028-02-30', '31-05-2028', '2028-13-01', 'маргааш']) expect(parseDay(value)).toBeNull();
  });

  it('uses the Ulaanbaatar day', () => {
    expect(todayInUlaanbaatar(new Date('2026-12-22T17:00:00Z'))).toBe('2026-12-23');
  });

  it('submits only complete, unexpired documents with consent', () => {
    const good = { licenseNumber: 'ab 123456', licenseExpiresAt: '2028.05.31', insuranceExpiresAt: '2026-12-22', consent: true, uploaded: documentKinds };
    expect(validateSubmission(good, '2026-12-22')).toEqual({ ok: true, value: { licenseNumber: 'AB123456', licenseExpiresAt: '2028-05-31', insuranceExpiresAt: '2026-12-22' } });
    const bad = validateSubmission({ licenseNumber: '12', licenseExpiresAt: '2026-12-21', insuranceExpiresAt: 'x', consent: false, uploaded: ['license', 'insurance'] }, '2026-12-22');
    expect(bad.ok).toBe(false);
    if (!bad.ok) {
      expect(Object.keys(bad.errors).sort()).toEqual(['consent', 'documents', 'insuranceExpiresAt', 'licenseExpiresAt', 'licenseNumber']);
      expect(bad.errors.documents).toContain('Таны царай');
      expect(bad.errors.documents).toContain('Машины зураг');
      expect(bad.errors.documents).not.toContain('Жолооны үнэмлэх');
    }
  });

  it('never treats the old statuses as a check', () => {
    expect(mapKycRow(row).verified).toBe(false);
    expect(mayPublishRoutes(mapKycRow(row), now)).toBe(false);
  });

  it('lets approved drivers publish until a document expires', () => {
    const approved = { ...row, review_status: 'approved' as const, license_expires_at: '2028-05-31', insurance_expires_at: '2026-12-22' };
    expect(mapKycRow(approved).verified).toBe(true);
    expect(mayPublishRoutes(mapKycRow(approved), now)).toBe(true);
    expect(mayPublishRoutes(mapKycRow({ ...approved, insurance_expires_at: '2026-12-21' }), now)).toBe(false);
  });

  it('lets earlier drivers publish during the grace period without calling them verified', () => {
    const grace = mapKycRow({ ...row, review_status: 'incomplete', grace_until: '2026-12-29T00:00:00Z' });
    expect(grace.verified).toBe(false);
    expect(mayPublishRoutes(grace, now)).toBe(true);
    expect(mayPublishRoutes(grace, new Date('2026-12-29T00:00:01Z'))).toBe(false);
  });

  it('keeps the submission time exactly as the database sent it', () => {
    const submitted = '2026-12-22T04:00:00.123456+00:00';
    expect(mapSubmission({ user_id: 'u1', full_name: ' ', phone: null, last_name: 'Мөнх', first_name: 'Бат', birth_date: '1995-04-21', gender: 'other', license_number: 'AB123456', vehicle_model: 'Prius', vehicle_year: 2015, vehicle_plate: '1234УБА', vehicle_seats: 4, license_expires_at: '2028-05-31', insurance_expires_at: '2027-05-31', submitted_at: submitted, same_plate_count: 1 }))
      .toMatchObject({ fullName: 'Нэргүй', phone: '', lastName: 'Мөнх', gender: null, vehicleYear: 2015, submittedAt: submitted, samePlateCount: 1 });
  });

  it('explains database refusals', () => {
    expect(verificationMessage('Submission changed')).toContain('Жагсаалтыг шинэчлээд');
    expect(verificationMessage('something else')).toBe('something else');
  });
});
