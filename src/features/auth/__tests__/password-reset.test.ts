import type { Session } from '@supabase/supabase-js';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { isPasswordResetUrl, parsePasswordResetUrl } from '../password-reset-link';
import { validateResetPassword } from '../schema';
import { completePasswordResetLink, requestPasswordReset, updatePassword } from '../service';
import { useAuthStore } from '../store';

const auth = vi.hoisted(() => ({
  resetPasswordForEmail: vi.fn(), setSession: vi.fn(), exchangeCodeForSession: vi.fn(), verifyOtp: vi.fn(), updateUser: vi.fn(),
}));
vi.mock('@/features/database/supabase', () => ({ supabase: { auth } }));
vi.mock('../email-redirect', () => ({ getEmailRedirectUrl: () => 'https://zamdaa.example/auth/callback' }));
vi.mock('../password-reset', () => ({ getPasswordResetRedirectUrl: () => 'https://zamdaa.example/auth/reset', clearPasswordResetUrl: () => undefined }));

const session: Session = {
  access_token: 'fixture-access', refresh_token: 'fixture-refresh', expires_in: 3600, token_type: 'bearer',
  user: { id: 'fixture-user', aud: 'authenticated', app_metadata: {}, user_metadata: {}, created_at: '2026-12-01T00:00:00Z' },
};

beforeEach(() => {
  vi.resetAllMocks();
  useAuthStore.setState({ session: null, status: 'signedOut', passwordRecovery: { status: 'idle' } });
});

describe('reset link', () => {
  it('recognises the reset page in the web and app forms', () => {
    expect(isPasswordResetUrl('https://zamdaa.example/auth/reset#access_token=a')).toBe(true);
    expect(isPasswordResetUrl('zamdaa://auth/reset?code=c')).toBe(true);
    expect(isPasswordResetUrl('https://zamdaa.example/auth/callback?code=c')).toBe(false);
  });

  it('accepts only recovery proof', () => {
    expect(parsePasswordResetUrl('https://z.example/auth/reset#access_token=a&refresh_token=r&type=recovery')).toEqual({ kind: 'session', accessToken: 'a', refreshToken: 'r' });
    expect(parsePasswordResetUrl('https://z.example/auth/reset?code=c')).toEqual({ kind: 'code', code: 'c' });
    expect(parsePasswordResetUrl('https://z.example/auth/reset?token_hash=h&type=recovery')).toEqual({ kind: 'tokenHash', tokenHash: 'h' });
    // A sign-up link or tokens without the recovery type cannot open the reset form.
    expect(parsePasswordResetUrl('https://z.example/auth/reset#access_token=a&refresh_token=r&type=signup').kind).toBe('error');
    expect(parsePasswordResetUrl('https://z.example/auth/reset#access_token=a&refresh_token=r').kind).toBe('error');
    expect(parsePasswordResetUrl('https://z.example/auth/reset#error=access_denied&error_code=otp_expired')).toEqual({ kind: 'error', code: 'otp_expired' });
  });
});

describe('asking for a reset e-mail', () => {
  it('sends the link back to this app', async () => {
    auth.resetPasswordForEmail.mockResolvedValue({ data: {}, error: null });
    expect(await requestPasswordReset(' Sara@Example.com ')).toEqual({ ok: true });
    expect(auth.resetPasswordForEmail).toHaveBeenCalledWith('sara@example.com', { redirectTo: 'https://zamdaa.example/auth/reset' });
  });

  it('answers the same for an unknown address, so accounts cannot be probed', async () => {
    auth.resetPasswordForEmail.mockResolvedValue({ data: {}, error: { code: 'user_not_found', message: 'User not found' } });
    expect(await requestPasswordReset('nobody@example.com')).toEqual({ ok: true });
  });

  it('refuses a malformed address and explains a rate limit', async () => {
    expect(await requestPasswordReset('not-an-email')).toEqual({ ok: false, message: 'И-мэйл хаягаа зөв оруулна уу.' });
    expect(auth.resetPasswordForEmail).not.toHaveBeenCalled();
    auth.resetPasswordForEmail.mockResolvedValue({ data: {}, error: { code: 'over_email_send_rate_limit', status: 429 } });
    const limited = await requestPasswordReset('sara@example.com');
    expect(limited).toMatchObject({ ok: false, rateLimited: true });
    expect(limited.ok === false && limited.message).toMatch(/Spam/);
  });
});

describe('opening the link and saving the new password', () => {
  it('signs in with the recovery tokens so the password can be changed', async () => {
    auth.setSession.mockResolvedValue({ data: { session }, error: null });
    expect(await completePasswordResetLink('https://z.example/auth/reset#access_token=a&refresh_token=r&type=recovery')).toEqual({ ok: true });
    expect(auth.setSession).toHaveBeenCalledWith({ access_token: 'a', refresh_token: 'r' });
    expect(useAuthStore.getState().status).toBe('signedIn');
  });

  it('asks for a new link when this one is used up or expired', async () => {
    const expired = await completePasswordResetLink('https://z.example/auth/reset#error=access_denied&error_code=otp_expired');
    expect(expired.ok).toBe(false);
    auth.verifyOtp.mockResolvedValue({ data: { session: null }, error: { code: 'otp_expired', message: 'expired' } });
    const used = await completePasswordResetLink('https://z.example/auth/reset?token_hash=h&type=recovery');
    expect(used).toEqual({ ok: false, message: 'Нууц үг сэргээх холбоос хүчингүй эсвэл хугацаа нь дууссан байна. Шинэ холбоос авна уу.' });
  });

  it('saves the new password and explains a reused one', async () => {
    auth.updateUser.mockResolvedValueOnce({ data: { user: session.user }, error: null });
    expect(await updatePassword('newpass123')).toEqual({ ok: true });
    expect(auth.updateUser).toHaveBeenCalledWith({ password: 'newpass123' });
    auth.updateUser.mockResolvedValueOnce({ data: { user: null }, error: { code: 'same_password', message: 'New password should be different from the old password.' } });
    expect(await updatePassword('oldpass123')).toEqual({ ok: false, message: 'Шинэ нууц үг өмнөхөөсөө өөр байх ёстой.' });
  });

  it('needs the same strong password twice', () => {
    expect(validateResetPassword({ password: 'short1', confirmPassword: 'short1' }).ok).toBe(false);
    expect(validateResetPassword({ password: 'longenough1', confirmPassword: 'different1' })).toEqual({ ok: false, errors: { confirmPassword: 'Нууц үг таарахгүй байна.' } });
    expect(validateResetPassword({ password: 'longenough1', confirmPassword: 'longenough1' }).ok).toBe(true);
  });
});
