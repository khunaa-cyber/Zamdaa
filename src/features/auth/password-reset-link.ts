/** Only proof Supabase returns for a password recovery is accepted; the link never picks a destination. */
export type PasswordResetPayload =
  | { kind: 'session'; accessToken: string; refreshToken: string }
  | { kind: 'code'; code: string }
  | { kind: 'tokenHash'; tokenHash: string }
  | { kind: 'error'; code: string };

export function isPasswordResetUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return /\/auth\/reset\/?$/.test(url.pathname) || (url.hostname === 'auth' && /^\/reset\/?$/.test(url.pathname));
  } catch {
    return false;
  }
}

/**
 * Supabase's recovery link, in any of its forms: tokens in the fragment (the
 * default implicit flow), a PKCE code, or a token hash from a custom e-mail
 * template. Anything else, including a sign-up link, is refused.
 */
export function parsePasswordResetUrl(value: string): PasswordResetPayload {
  try {
    const url = new URL(value);
    const hash = new URLSearchParams(url.hash.slice(1));
    const param = (key: string) => hash.get(key) ?? url.searchParams.get(key);
    if (param('error') || param('error_code')) return { kind: 'error', code: param('error_code') ?? 'invalid_confirmation' };
    const type = param('type');
    if (type && type !== 'recovery') return { kind: 'error', code: 'invalid_confirmation' };
    const code = param('code');
    if (code) return { kind: 'code', code };
    const tokenHash = param('token_hash');
    if (tokenHash && type === 'recovery') return { kind: 'tokenHash', tokenHash };
    const accessToken = param('access_token');
    const refreshToken = param('refresh_token');
    if (accessToken && refreshToken && type === 'recovery') return { kind: 'session', accessToken, refreshToken };
  } catch {
    // An invalid or incomplete link gets the same safe, actionable answer.
  }
  return { kind: 'error', code: 'invalid_confirmation' };
}
