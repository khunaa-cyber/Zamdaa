import { describe, expect, it } from 'vitest';

import { parseProfileRow } from '../remote';

const row = {
  id: '10000000-0000-4000-8000-000000000002',
  full_name: ' Сараа Зорчигч ',
  phone: '99110002',
  gender: 'female',
  rating_avg: '4.70',
  is_verified: true,
};

describe('parseProfileRow', () => {
  it('maps a Supabase profiles row to the profile view', () => {
    expect(parseProfileRow(row)).toEqual({
      id: row.id,
      fullName: 'Сараа Зорчигч',
      phone: '99110002',
      gender: 'female',
      rating: 4.7,
      isVerified: true,
      isAdmin: false,
    });
    expect(parseProfileRow({ ...row, role: 'admin' }).isAdmin).toBe(true);
  });

  it('falls back for empty name, phone and unknown gender', () => {
    expect(parseProfileRow({ ...row, full_name: null, phone: null, gender: 'other', rating_avg: 0 }))
      .toMatchObject({ fullName: 'Хэрэглэгч', phone: '', gender: 'unspecified', rating: 0 });
  });

  it('accepts the public columns without phone and gender', () => {
    const { id, full_name, rating_avg, is_verified } = row;
    expect(parseProfileRow({ id, full_name, rating_avg, is_verified }))
      .toMatchObject({ fullName: 'Сараа Зорчигч', phone: '', gender: 'unspecified', isVerified: true });
  });

  it('rejects rows that do not match the migration', () => {
    expect(() => parseProfileRow({ ...row, is_verified: 'yes' })).toThrow('migration');
    expect(() => parseProfileRow({ ...row, rating_avg: 'abc' })).toThrow('migration');
  });
});
