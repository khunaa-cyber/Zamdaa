import * as Linking from 'expo-linking';
import { Platform } from 'react-native';

export function getEmailRedirectUrl(): string {
  if (Platform.OS === 'web' && typeof window !== 'undefined') {
    return new URL('/auth/callback', window.location.origin).toString();
  }
  return Linking.createURL('auth/callback');
}

/** Remove authentication proof from browser history after processing it. */
export function clearEmailConfirmationUrl(): void {
  if (Platform.OS === 'web' && typeof window !== 'undefined') {
    window.history.replaceState(window.history.state, '', '/auth/callback');
  }
}
