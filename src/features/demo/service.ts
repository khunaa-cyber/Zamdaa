import { demoDrivers, type DemoDriver } from './fixtures';

export async function getDemoDrivers(): Promise<readonly DemoDriver[]> {
  await Promise.resolve();
  return demoDrivers;
}
