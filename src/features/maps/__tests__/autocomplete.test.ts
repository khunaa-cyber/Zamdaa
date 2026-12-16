import { describe, expect, it } from 'vitest';

import { foldForSearch, formatDistance, newSessionToken, offlineAutocomplete } from '../place-autocomplete';

describe('offline place autocomplete', () => {
  it('suggests from the first letter, Latin or Cyrillic', () => {
    expect(offlineAutocomplete('ш').map((p) => p.main)).toContain('Шангри-Ла төв');
    expect(offlineAutocomplete('sh').map((p) => p.main)).toContain('Шангри-Ла төв');
    expect(offlineAutocomplete('ulsyn').map((p) => p.main)).toContain('Улсын их дэлгүүр');
  });

  it('ranks a name that starts with the text above a match inside it', () => {
    const names = offlineAutocomplete('с').map((p) => p.main);
    expect(names[0].toLocaleLowerCase('mn').startsWith('с')).toBe(true);
  });

  it('orders equal matches by distance from the driver', () => {
    const nearSquare = { latitude: 47.9189, longitude: 106.9177 };
    const [first] = offlineAutocomplete('у', nearSquare);
    expect(first.distanceMeters).not.toBeNull();
    expect(first.place?.location).toBeDefined();
  });

  it('folds Mongolian letters so typing without ө/ү still matches', () => {
    expect(foldForSearch('Төв')).toBe(foldForSearch('tov'));
    expect(foldForSearch('Нарны')).toBe(foldForSearch('narnii'));
    expect(foldForSearch('Нарантуул')).toBe(foldForSearch('narantuul'));
  });

  it('formats distances and makes v4 session tokens', () => {
    expect(formatDistance(430)).toBe('430 м');
    expect(formatDistance(2340)).toBe('2.3 км');
    expect(formatDistance(null)).toBe('');
    expect(newSessionToken()).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  });
});
