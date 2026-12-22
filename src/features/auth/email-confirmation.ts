/** Only authentication proof returned by Supabase is accepted; URLs never choose a destination. */
export type EmailConfirmationPayload =
  | { kind: 'session'; accessToken: string; refreshToken: string; recovery?: true }
  | { kind: 'code'; code: string }
  | { kind: 'tokenHash'; tokenHash: string; type: 'signup' | 'email' | 'recovery' }
  | { kind: 'error'; code: string };

export function isEmailConfirmationUrl(value: string): boolean {
  try {
    const url = new URL(value);
    const hash = new URLSearchParams(url.hash.slice(1));
    const callbackPath = /\/auth\/callback\/?$/.test(url.pathname)
      || (url.hostname === 'auth' && /^\/callback\/?$/.test(url.pathname));
    const legacyPath = ['/', '/--/', '/auth/sign-in'].includes(url.pathname);
    return callbackPath || (legacyPath
      && ['access_token', 'code', 'token_hash', 'error', 'error_code'].some((key) => url.searchParams.has(key) || hash.has(key)));
  } catch {
    return false;
  }
}

export function parseEmailConfirmationUrl(value: string): EmailConfirmationPayload {
  try {
    const url = new URL(value);
    const hash = new URLSearchParams(url.hash.slice(1));
    const param = (key: string) => hash.get(key) ?? url.searchParams.get(key);
    if (param('error') || param('error_code')) return { kind: 'error', code: param('error_code') ?? 'invalid_confirmation' };
    const type = param('type');
    if (type && type !== 'signup' && type !== 'email' && type !== 'recovery') return { kind: 'error', code: 'invalid_confirmation' };
    const code = param('code');
    if (code) return { kind: 'code', code };
    const tokenHash = param('token_hash');
    if (tokenHash && (type === 'signup' || type === 'email' || type === 'recovery')) return { kind: 'tokenHash', tokenHash, type };
    const accessToken = param('access_token');
    const refreshToken = param('refresh_token');
    if (accessToken && refreshToken) return { kind: 'session', accessToken, refreshToken, ...(type === 'recovery' ? { recovery: true as const } : {}) };
  } catch {
    // Invalid and incomplete links have the same safe, actionable result.
  }
  return { kind: 'error', code: 'invalid_confirmation' };
}
