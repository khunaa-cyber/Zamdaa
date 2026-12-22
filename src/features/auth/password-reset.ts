import * as Linking from 'expo-linking';
import { Platform } from 'react-native';

/** Where the reset e-mail's link opens: this app's /auth/reset screen. */
export function getPasswordResetRedirectUrl(): string {
  if (Platform.OS === 'web' && typeof window !== 'undefined') {
    return new URL('/auth/reset', window.location.origin).toString();
  }
  return Linking.createURL('auth/reset');
}

/** Remove the reset proof from browser history once it has been used. */
export function clearPasswordResetUrl(): void {
  if (Platform.OS === 'web' && typeof window !== 'undefined') {
    window.history.replaceState(window.history.state, '', '/auth/reset');
  }
}
