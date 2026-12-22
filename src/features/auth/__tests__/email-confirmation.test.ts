import { describe, expect, it } from 'vitest';

import { isEmailConfirmationUrl, parseEmailConfirmationUrl } from '../email-confirmation';

const callback = 'https://zamdaa.example/auth/callback';

describe('email confirmation links', () => {
  it('reads the implicit signup session, including on Expo Go', () => {
    expect(parseEmailConfirmationUrl(`${callback}#access_token=fixture-access&refresh_token=fixture-refresh&type=signup`))
      .toEqual({ kind: 'session', accessToken: 'fixture-access', refreshToken: 'fixture-refresh' });
    expect(isEmailConfirmationUrl('exp://example.test/--/auth/callback#access_token=fixture')).toBe(true);
    expect(isEmailConfirmationUrl('zamdaa://auth/callback')).toBe(true);
    expect(isEmailConfirmationUrl('https://zamdaa.example/#access_token=fixture')).toBe(true);
  });

  it('supports PKCE and hashed email tokens', () => {
    expect(parseEmailConfirmationUrl(`${callback}?code=fixture-code`)).toEqual({ kind: 'code', code: 'fixture-code' });
    expect(parseEmailConfirmationUrl(`${callback}?token_hash=fixture-hash&type=signup`))
      .toEqual({ kind: 'tokenHash', tokenHash: 'fixture-hash', type: 'signup' });
  });

  it('marks password reset links so the app asks for a new password', () => {
    expect(parseEmailConfirmationUrl(`${callback}#access_token=a&refresh_token=b&type=recovery`))
      .toEqual({ kind: 'session', accessToken: 'a', refreshToken: 'b', recovery: true });
    expect(parseEmailConfirmationUrl(`${callback}?token_hash=fixture-hash&type=recovery`))
      .toEqual({ kind: 'tokenHash', tokenHash: 'fixture-hash', type: 'recovery' });
  });

  it('rejects partial, missing, and unrelated proof', () => {
    for (const suffix of ['', '#access_token=fixture', '?token_hash=fixture', '#access_token=a&refresh_token=b&type=email_change']) {
      expect(parseEmailConfirmationUrl(callback + suffix)).toEqual({ kind: 'error', code: 'invalid_confirmation' });
    }
    expect(parseEmailConfirmationUrl('invalid')).toEqual({ kind: 'error', code: 'invalid_confirmation' });
  });

  it('never displays raw provider errors or follows a redirect parameter', () => {
    expect(parseEmailConfirmationUrl(`${callback}#error=access_denied&error_code=otp_expired&error_description=private`))
      .toEqual({ kind: 'error', code: 'otp_expired' });
    expect(parseEmailConfirmationUrl(`${callback}?code=fixture-code&next=https://other.example`))
      .toEqual({ kind: 'code', code: 'fixture-code' });
    expect(isEmailConfirmationUrl('https://zamdaa.example/passenger/matches')).toBe(false);
    expect(isEmailConfirmationUrl('https://zamdaa.example/payment/checkout?code=unrelated')).toBe(false);
    expect(isEmailConfirmationUrl('not a url')).toBe(false);
  });
});
