/**
 * Demo data (fixtures, the guest demo mode, simulated rides) may run only in
 * development, or in a build that opts in with EXPO_PUBLIC_ALLOW_DEMO=true
 * (a class presentation, a store screenshot build). A production build without
 * the flag never shows it: without Supabase it says the app is not set up
 * instead of quietly running on made-up drivers and prices.
 */
export function isDemoAllowed(env: { dev: boolean; flag: string | undefined }): boolean {
  return env.dev || env.flag?.trim().toLowerCase() === 'true';
}

export const DEMO_ALLOWED = isDemoAllowed({
  dev: typeof __DEV__ !== 'undefined' && __DEV__,
  flag: process.env.EXPO_PUBLIC_ALLOW_DEMO,
});
