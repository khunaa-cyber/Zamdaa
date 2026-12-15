import { describe, expect, it } from 'vitest';

import { toAuthMessage } from '../errors';
import { validateSignIn, validateSignUp } from '../schema';

describe('validateSignIn', () => {
  it('normalises the e-mail', () => {
    expect(validateSignIn({ email: '  Sara@Example.COM ', password: 'x' }))
      .toEqual({ ok: true, value: { email: 'sara@example.com', password: 'x' } });
  });

  it('reports missing fields in Mongolian', () => {
    const result = validateSignIn({ email: 'not-an-email', password: '' });
    expect(result).toEqual({ ok: false, errors: { email: 'И-мэйл хаяг буруу байна.', password: 'Нууц үгээ оруулна уу.' } });
  });
});

describe('validateSignUp', () => {
  const valid = { fullName: 'Сараа', email: 'sara@example.com', password: 'zamdaa2026', confirmPassword: 'zamdaa2026' };

  it('accepts a valid form', () => {
    expect(validateSignUp(valid).ok).toBe(true);
  });

  it('requires letters and digits in the password', () => {
    const result = validateSignUp({ ...valid, password: 'abcdefgh', confirmPassword: 'abcdefgh' });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.errors.password).toBe('Нууц үгэнд тоо орсон байх ёстой.');
  });

  it('flags mismatched confirmation', () => {
    const result = validateSignUp({ ...valid, confirmPassword: 'zamdaa2027' });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.errors.confirmPassword).toBe('Нууц үг таарахгүй байна.');
  });
});

describe('toAuthMessage', () => {
  it('maps known Supabase errors', () => {
    expect(toAuthMessage({ code: 'invalid_credentials', message: 'Invalid login credentials' })).toBe('И-мэйл эсвэл нууц үг буруу байна.');
    expect(toAuthMessage({ message: 'User already registered' })).toBe('Энэ и-мэйлээр бүртгэл үүссэн байна. Нэвтэрнэ үү.');
    expect(toAuthMessage({ code: 'email_not_confirmed' })).toContain('баталгаажуулаагүй');
    expect(toAuthMessage({ status: 429 })).toContain('Хэт олон');
    expect(toAuthMessage({ code: '23505' })).toContain('утасны дугаар');
  });

  it('explains a temporary server outage', () => {
    const outage = 'Сервер түр ажиллахгүй байна. Хэдэн минутын дараа дахин оролдоно уу.';
    expect(toAuthMessage({ message: 'server error', status: 526 })).toBe(outage);
    expect(toAuthMessage({ message: '{}', status: 503 })).toBe(outage);
    expect(toAuthMessage({ message: 'Database error saving new user', status: 500 })).toBe('Алдаа гарлаа. Дахин оролдоно уу.');
  });

  it('falls back to a generic message', () => {
    expect(toAuthMessage({ message: 'something odd' })).toBe('Алдаа гарлаа. Дахин оролдоно уу.');
    expect(toAuthMessage(null)).toBe('Тодорхойгүй алдаа гарлаа. Дахин оролдоно уу.');
  });
});
