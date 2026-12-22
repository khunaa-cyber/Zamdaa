import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

import { hasTripToPay } from '@/features/passenger/trip-to-pay';
import { isDemoAllowed } from '../guard';

/** Made-up values: drivers, places, prices, trips. Config lists (weekday names, survey answers) are not. */
const FAKE = [
  'demoCurrentPlace', 'demoDriverProfile', 'demoDriverVehicle', 'demoDrivers', 'demoRoute', 'demoTripHistory',
  'selectedDemoDriver', 'findDemoDriver', 'hitchOffers', 'sharedLine', 'savedPlaces', 'requestTemplates',
  'baseWeekHistory', 'driverStartGeo', 'driverStartXY',
];

/**
 * Every screen or component allowed to touch made-up data, with the text in
 * that file that keeps it out of signed-in use. A new screen that imports demo
 * data, or one that loses its gate, fails here.
 */
const ALLOWED: Record<string, { gate: string; why: string }> = {
  'src/app/index.tsx': { gate: '!isSupabaseConfigured', why: 'demo pickup only without a backend' },
  'src/app/passenger/hitch.tsx': { gate: '<DemoOnly', why: 'demo-only screen' },
  'src/app/passenger/shared.tsx': { gate: '<DemoOnly', why: 'demo-only screen' },
  'src/app/passenger/active.tsx': { gate: '<DemoOnly', why: 'simulated ride only without a booking id, for guests' },
  'src/app/payment/checkout.tsx': { gate: 'hasTripToPay', why: 'demo driver only for guests' },
  'src/app/payment/receipt.tsx': { gate: 'hasTripToPay', why: 'demo driver only for guests' },
  'src/app/profile/index.tsx': { gate: "mode === 'account'", why: 'demo car only in guest mode' },
  'src/app/driver/index.tsx': { gate: 'const driverName = user ?', why: 'demo name only without a session' },
  'src/app/driver/requests.tsx': { gate: 'session?.user.email ??', why: 'demo name only without a session' },
  'src/app/driver/publish.tsx': { gate: '<DriverMap', why: 'car marker of the illustrated map' },
  'src/app/driver/trip.tsx': { gate: 'route?.remote?.origin ??', why: "the route's real start first" },
  'src/components/driver/DriverUi.tsx': { gate: 'useDeviceLocation().point ??', why: 'GPS first, labelled stand-in otherwise' },
};

const root = path.resolve(__dirname, '../../../..');
function sourceFiles(dir: string): string[] {
  return fs.readdirSync(path.join(root, dir), { withFileTypes: true }).flatMap((entry) => {
    const relative = path.join(dir, entry.name);
    if (entry.isDirectory()) return entry.name === '__tests__' ? [] : sourceFiles(relative);
    return /\.tsx?$/.test(entry.name) ? [relative] : [];
  });
}
/** Names imported as values (not `import type`) in a file. */
function valueImports(source: string): string[] {
  return [...source.matchAll(/^import\s+(?!type\b)\{([^}]*)\}\s+from/gm)].flatMap((match) => match[1].split(',').map((name) => name.trim()).filter((name) => name && !name.startsWith('type ')));
}

describe('demo data guard', () => {
  it('allows demo data only in development or an opted-in build', () => {
    expect(isDemoAllowed({ dev: true, flag: undefined })).toBe(true);
    expect(isDemoAllowed({ dev: false, flag: 'true' })).toBe(true);
    expect(isDemoAllowed({ dev: false, flag: ' TRUE ' })).toBe(true);
    expect(isDemoAllowed({ dev: false, flag: undefined })).toBe(false);
    expect(isDemoAllowed({ dev: false, flag: '1' })).toBe(false);
  });

  it('never prices a made-up trip for a signed-in passenger', () => {
    expect(hasTripToPay('signedIn', null)).toBe(false);
    expect(hasTripToPay('signedIn', 'route-1')).toBe(true);
    expect(hasTripToPay('demo', null)).toBe(true);
    expect(hasTripToPay('unavailable', null)).toBe(false);
  });

  it('keeps made-up data out of screens unless they gate it to demo mode', () => {
    const offenders: string[] = [];
    for (const file of [...sourceFiles('src/app'), ...sourceFiles('src/components')]) {
      const source = fs.readFileSync(path.join(root, file), 'utf8');
      const fake = valueImports(source).filter((name) => FAKE.includes(name));
      if (fake.length === 0) continue;
      const allowed = ALLOWED[file];
      if (!allowed) offenders.push(`${file} imports ${fake.join(', ')} without a demo gate`);
      else if (!source.includes(allowed.gate)) offenders.push(`${file} lost its demo gate (${allowed.gate}): ${allowed.why}`);
    }
    expect(offenders).toEqual([]);
  });

  it('keeps made-up data out of the code that talks to the database', () => {
    const offenders = sourceFiles('src/features/database').filter((file) => {
      const source = fs.readFileSync(path.join(root, file), 'utf8');
      return /from '[^']*(fixtures|demo\/selectors)'/.test(source) || valueImports(source).some((name) => FAKE.includes(name));
    });
    expect(offenders).toEqual([]);
  });

  it('lists only files that still use demo data', () => {
    const stale = Object.keys(ALLOWED).filter((file) => !valueImports(fs.readFileSync(path.join(root, file), 'utf8')).some((name) => FAKE.includes(name)));
    expect(stale).toEqual([]);
  });
});
