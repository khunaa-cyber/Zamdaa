import { Redirect } from 'expo-router';

/** Old active-ride screen; trips with several stops live at /driver/trip. */
export default function LegacyDriverActiveRedirect() {
  return <Redirect href="/driver/trip" />;
}
