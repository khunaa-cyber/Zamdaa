import type { Session } from '@supabase/supabase-js';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { completeEmailConfirmation, requestPasswordReset, resendConfirmationEmail, setNewPassword, signInWithEmail, signUpWithEmail } from '../service';
import { useAuthStore } from '../store';

const auth = vi.hoisted(() => ({
  signInWithPassword: vi.fn(), signUp: vi.fn(), resend: vi.fn(),
  setSession: vi.fn(), exchangeCodeForSession: vi.fn(), verifyOtp: vi.fn(), signOut: vi.fn(),
  resetPasswordForEmail: vi.fn(), updateUser: vi.fn(),
}));
vi.mock('@/features/database/supabase', () => ({ supabase: { auth } }));
vi.mock('../email-redirect', () => ({ getEmailRedirectUrl: () => 'https://zamdaa.example/auth/callback' }));

const session: Session = {
  access_token: 'fixture-access', refresh_token: 'fixture-refresh', expires_in: 3600, token_type: 'bearer',
  user: { id: 'fixture-user', aud: 'authenticated', app_metadata: {}, user_metadata: {}, created_at: '2026-12-01T00:00:00Z' },
};

beforeEach(() => {
  vi.resetAllMocks();
  useAuthStore.setState({ session: null, status: 'signedOut', emailConfirmation: { status: 'idle' }, passwordRecovery: false });
});

describe('registration and sign-in', () => {
  it('requests a confirmation link returning to this app', async () => {
    auth.signUp.mockResolvedValue({ data: { user: { identities: [{ id: 'fixture' }] }, session: null }, error: null });
    expect(await signUpWithEmail('Сараа', 'sara@example.com', 'fixture-password1'))
      .toEqual({ ok: true, needsEmailConfirmation: true });
    expect(auth.signUp).toHaveBeenCalledWith({ email: 'sara@example.com', password: 'fixture-password1', options: {
      data: { full_name: 'Сараа' }, emailRedirectTo: 'https://zamdaa.example/auth/callback',
    } });
    expect(useAuthStore.getState().status).toBe('signedOut');
  });

  it('updates the session even when a UI listener is not mounted', async () => {
    auth.signInWithPassword.mockResolvedValue({ data: { session }, error: null });
    expect(await signInWithEmail('sara@example.com', 'fixture-password1')).toEqual({ ok: true });
    expect(useAuthStore.getState().session).toEqual(session);
    expect(useAuthStore.getState().status).toBe('signedIn');
  });

  it('accepts an immediate signup session when the provider allows it', async () => {
    auth.signUp.mockResolvedValue({ data: { user: session.user, session }, error: null });
    expect(await signUpWithEmail('Сараа', 'sara@example.com', 'fixture-password1'))
      .toEqual({ ok: true, needsEmailConfirmation: false });
    expect(useAuthStore.getState().status).toBe('signedIn');
  });

  it('offers confirmation recovery without treating an unconfirmed account as signed in', async () => {
    auth.signInWithPassword.mockResolvedValue({ data: { session: null }, error: { code: 'email_not_confirmed' } });
    expect(await signInWithEmail('sara@example.com', 'fixture-password1'))
      .toMatchObject({ ok: false, needsEmailConfirmation: true });
    expect(useAuthStore.getState().status).toBe('signedOut');
  });

  it('does not report success without a session or user', async () => {
    auth.signInWithPassword.mockResolvedValue({ data: { session: null }, error: null });
    auth.signUp.mockResolvedValue({ data: { user: null, session: null }, error: null });
    expect((await signInWithEmail('sara@example.com', 'fixture-password1')).ok).toBe(false);
    expect((await signUpWithEmail('Сараа', 'sara@example.com', 'fixture-password1')).ok).toBe(false);
  });

  it('keeps existing-account detection', async () => {
    auth.signUp.mockResolvedValue({ data: { user: { identities: [] }, session: null }, error: null });
    expect(await signUpWithEmail('Сараа', 'sara@example.com', 'fixture-password1'))
      .toMatchObject({ ok: false, message: expect.stringContaining('бүртгэл үүссэн') });
  });
});

describe('resending confirmation', () => {
  it('normalizes the address and specifies the callback', async () => {
    auth.resend.mockResolvedValue({ error: null });
    expect(await resendConfirmationEmail('  Sara@Example.COM ')).toEqual({ ok: true });
    expect(auth.resend).toHaveBeenCalledWith({ type: 'signup', email: 'sara@example.com', options: { emailRedirectTo: 'https://zamdaa.example/auth/callback' } });
  });

  it('rejects malformed addresses before contacting the provider', async () => {
    expect((await resendConfirmationEmail('invalid')).ok).toBe(false);
    expect(auth.resend).not.toHaveBeenCalled();
  });

  it('reports delivery failures and throttling without claiming mail was sent', async () => {
    auth.resend.mockResolvedValueOnce({ error: { message: 'Error sending confirmation email' } });
    expect(await resendConfirmationEmail('sara@example.com')).toMatchObject({ ok: false, message: expect.stringContaining('илгээж чадсангүй') });
    auth.resend.mockResolvedValueOnce({ error: { status: 429 } });
    expect(await resendConfirmationEmail('sara@example.com')).toMatchObject({ ok: false, message: expect.stringContaining('Хэт олон') });
  });
});

describe('confirmation callback', () => {
  it('validates implicit session proof with Supabase before storing it', async () => {
    auth.setSession.mockResolvedValue({ data: { session }, error: null });
    expect(await completeEmailConfirmation('https://zamdaa.example/auth/callback#access_token=fixture-access&refresh_token=fixture-refresh&type=signup'))
      .toEqual({ ok: true });
    expect(auth.setSession).toHaveBeenCalledWith({ access_token: 'fixture-access', refresh_token: 'fixture-refresh' });
    expect(useAuthStore.getState().status).toBe('signedIn');
  });

  it('exchanges the same one-time code only once for concurrent handlers', async () => {
    auth.exchangeCodeForSession.mockResolvedValue({ data: { session }, error: null });
    const url = 'https://zamdaa.example/auth/callback?code=fixture-code';
    expect(await Promise.all([completeEmailConfirmation(url), completeEmailConfirmation(url)]))
      .toEqual([{ ok: true }, { ok: true }]);
    expect(auth.exchangeCodeForSession).toHaveBeenCalledTimes(1);
  });

  it('accepts a hashed signup token only after verification', async () => {
    auth.verifyOtp.mockResolvedValue({ data: { session }, error: null });
    expect(await completeEmailConfirmation('https://zamdaa.example/auth/callback?token_hash=fixture-hash&type=signup')).toEqual({ ok: true });
    expect(auth.verifyOtp).toHaveBeenCalledWith({ token_hash: 'fixture-hash', type: 'signup' });
  });

  it('does not sign in using missing or expired proof', async () => {
    expect((await completeEmailConfirmation('https://zamdaa.example/auth/callback')).ok).toBe(false);
    expect(auth.setSession).not.toHaveBeenCalled();
    auth.exchangeCodeForSession.mockResolvedValue({ data: { session: null }, error: { code: 'otp_expired' } });
    expect(await completeEmailConfirmation('https://zamdaa.example/auth/callback?code=expired'))
      .toMatchObject({ ok: false, message: expect.stringContaining('хугацаа нь дууссан') });
    expect(useAuthStore.getState().status).toBe('signedOut');
  });

  it('handles transport failures without exposing their contents', async () => {
    auth.exchangeCodeForSession.mockRejectedValue(new Error('private transport details'));
    expect(await completeEmailConfirmation('https://zamdaa.example/auth/callback?code=failed'))
      .toEqual({ ok: false, message: 'Алдаа гарлаа. Дахин оролдоно уу.' });
  });
});

describe('password reset', () => {
  it('asks for a link returning to this app', async () => {
    auth.resetPasswordForEmail.mockResolvedValue({ error: null });
    expect(await requestPasswordReset(' Sara@example.com ')).toEqual({ ok: true });
    expect(auth.resetPasswordForEmail).toHaveBeenCalledWith(expect.stringMatching(/^sara@example\.com$/i), { redirectTo: 'https://zamdaa.example/auth/callback' });
    expect((await requestPasswordReset('not-an-email')).ok).toBe(false);
    expect(auth.resetPasswordForEmail).toHaveBeenCalledTimes(1);
  });

  it('keeps asking for a new password until one is saved', async () => {
    auth.setSession.mockResolvedValue({ data: { session }, error: null });
    await completeEmailConfirmation('https://zamdaa.example/auth/callback#access_token=reset-access&refresh_token=reset-refresh&type=recovery');
    expect(useAuthStore.getState().passwordRecovery).toBe(true);
    auth.updateUser.mockResolvedValueOnce({ error: { code: 'same_password', message: 'same' } });
    expect((await setNewPassword('fixture-password1')).ok).toBe(false);
    expect(useAuthStore.getState().passwordRecovery).toBe(true);
    auth.updateUser.mockResolvedValueOnce({ error: null });
    expect(await setNewPassword('fixture-password2')).toEqual({ ok: true });
    expect(useAuthStore.getState().passwordRecovery).toBe(false);
  });

  it('does not ask for a password after an ordinary confirmation', async () => {
    auth.setSession.mockResolvedValue({ data: { session }, error: null });
    await completeEmailConfirmation('https://zamdaa.example/auth/callback#access_token=plain-access&refresh_token=plain-refresh&type=signup');
    expect(useAuthStore.getState().passwordRecovery).toBe(false);
  });
});
