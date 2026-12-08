import { Redirect } from 'expo-router';

/** Old single-request screen; the inbox now lists every request. */
export default function LegacyDriverRequestRedirect() {
  return <Redirect href="/driver/requests" />;
}
