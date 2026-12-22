import { describe, expect, it } from 'vitest';

import { plainError } from '../errors';

describe('plainError', () => {
  it('drops the technical tail of a repository error', () => {
    expect(plainError('Захиалга уншиж чадсангүй: JWT expired')).toBe('Захиалга уншиж чадсангүй.');
    expect(plainError('Жолоочдын маршрут уншиж чадсангүй: relation "x" does not exist')).toBe('Жолоочдын маршрут уншиж чадсангүй.');
  });

  it('turns a lost connection into a plain sentence', () => {
    expect(plainError('TypeError: Network request failed')).toBe('Интернэт холболтоо шалгаад дахин оролдоно уу.');
    expect(plainError('Failed to fetch')).toBe('Интернэт холболтоо шалгаад дахин оролдоно уу.');
  });

  it('keeps Mongolian messages and replaces purely technical ones', () => {
    expect(plainError('Сул суудал дууссан байна. Өөр жолооч сонгоно уу.')).toBe('Сул суудал дууссан байна. Өөр жолооч сонгоно уу.');
    expect(plainError('PGRST116: JSON object requested')).toBe('Алдаа гарлаа. Дахин оролдоно уу.');
    expect(plainError(undefined)).toBe('Алдаа гарлаа. Дахин оролдоно уу.');
  });
});
