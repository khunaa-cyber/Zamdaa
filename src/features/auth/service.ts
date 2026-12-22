import { supabase } from '@/features/database/supabase';
import { parseEmailConfirmationUrl } from './email-confirmation';
import { getEmailRedirectUrl } from './email-redirect';
import { toAuthMessage } from './errors';
import { confirmationEmailSchema } from './schema';
import { useAuthStore } from './store';

export type AuthResult = { ok: true } | { ok: false; message: string; needsEmailConfirmation?: boolean };
export type SignUpResult = { ok: true; needsEmailConfirmation: boolean } | { ok: false; message: string };

const notConfigured = { ok: false, message: 'Сервертэй холбогдох тохиргоо дутуу байна. Дараа дахин оролдоно уу.' } as const;

export async function signInWithEmail(email: string, password: string): Promise<AuthResult> {
  if (!supabase) return notConfigured;
  try {
    const { data, error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) return {
      ok: false,
      message: toAuthMessage(error),
      needsEmailConfirmation: error.code === 'email_not_confirmed' || (error.message ?? '').toLowerCase().includes('email not confirmed'),
    };
    if (!data.session) return { ok: false, message: 'Нэвтрэх эрх үүссэнгүй. Дахин оролдоно уу.' };
    useAuthStore.getState().setSession(data.session);
    return { ok: true };
  } catch (error) {
    return { ok: false, message: toAuthMessage(error instanceof Error ? error : null) };
  }
}

export async function signUpWithEmail(fullName: string, email: string, password: string): Promise<SignUpResult> {
  if (!supabase) return notConfigured;
  try {
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      // Read by the public.handle_new_user trigger to fill profiles.full_name.
      options: { data: { full_name: fullName }, emailRedirectTo: getEmailRedirectUrl() },
    });
    if (error) return { ok: false, message: toAuthMessage(error) };
    // Supabase returns a user without identities when the e-mail is already registered.
    if (data.user && data.user.identities?.length === 0) {
      return { ok: false, message: toAuthMessage({ code: 'user_already_exists' }) };
    }
    if (!data.user) return { ok: false, message: 'Бүртгэл үүссэнгүй. Дахин оролдоно уу.' };
    if (data.session) useAuthStore.getState().setSession(data.session);
    return { ok: true, needsEmailConfirmation: data.session === null };
  } catch (error) {
    return { ok: false, message: toAuthMessage(error instanceof Error ? error : null) };
  }
}

export async function resendConfirmationEmail(email: string): Promise<AuthResult> {
  if (!supabase) return notConfigured;
  const parsed = confirmationEmailSchema.safeParse(email);
  if (!parsed.success) return { ok: false, message: 'И-мэйл хаягаа зөв оруулна уу.' };
  try {
    const { error } = await supabase.auth.resend({
      type: 'signup',
      email: parsed.data,
      options: { emailRedirectTo: getEmailRedirectUrl() },
    });
    return error ? { ok: false, message: toAuthMessage(error) } : { ok: true };
  } catch (error) {
    return { ok: false, message: toAuthMessage(error instanceof Error ? error : null) };
  }
}

// A cold start and a deep-link event can report the same one-time link together.
let pendingConfirmation: { url: string; request: Promise<AuthResult> } | null = null;

export function completeEmailConfirmation(url: string): Promise<AuthResult> {
  if (pendingConfirmation?.url === url) return pendingConfirmation.request;
  const request = verifyEmailConfirmation(url);
  pendingConfirmation = { url, request };
  void request.finally(() => {
    if (pendingConfirmation?.request === request) pendingConfirmation = null;
  });
  return request;
}

async function verifyEmailConfirmation(url: string): Promise<AuthResult> {
  if (!supabase) return notConfigured;
  const payload = parseEmailConfirmationUrl(url);
  if (payload.kind === 'error') return { ok: false, message: toAuthMessage({ code: payload.code }) };
  try {
    const { data, error } = payload.kind === 'code'
      ? await supabase.auth.exchangeCodeForSession(payload.code)
      : payload.kind === 'tokenHash'
        ? await supabase.auth.verifyOtp({ token_hash: payload.tokenHash, type: payload.type })
        : await supabase.auth.setSession({ access_token: payload.accessToken, refresh_token: payload.refreshToken });
    if (error) return { ok: false, message: toAuthMessage(error) };
    if (!data.session) return { ok: false, message: 'И-мэйл баталгаажсан бол нууц үгээрээ нэвтэрнэ үү.' };
    const recovery = (payload.kind === 'session' && payload.recovery === true) || (payload.kind === 'tokenHash' && payload.type === 'recovery');
    useAuthStore.getState().setPasswordRecovery(recovery);
    useAuthStore.getState().setSession(data.session);
    return { ok: true };
  } catch (error) {
    return { ok: false, message: toAuthMessage(error instanceof Error ? error : null) };
  }
}

/** Never tells whether an account exists for the address. */
export async function requestPasswordReset(email: string): Promise<AuthResult> {
  if (!supabase) return notConfigured;
  const parsed = confirmationEmailSchema.safeParse(email);
  if (!parsed.success) return { ok: false, message: 'И-мэйл хаягаа зөв оруулна уу.' };
  try {
    const { error } = await supabase.auth.resetPasswordForEmail(parsed.data, { redirectTo: getEmailRedirectUrl() });
    return error ? { ok: false, message: toAuthMessage(error) } : { ok: true };
  } catch (error) {
    return { ok: false, message: toAuthMessage(error instanceof Error ? error : null) };
  }
}

export async function setNewPassword(password: string): Promise<AuthResult> {
  if (!supabase) return notConfigured;
  try {
    const { error } = await supabase.auth.updateUser({ password });
    if (error) return { ok: false, message: toAuthMessage(error) };
    useAuthStore.getState().setPasswordRecovery(false);
    return { ok: true };
  } catch (error) {
    return { ok: false, message: toAuthMessage(error instanceof Error ? error : null) };
  }
}

export async function signOut(): Promise<AuthResult> {
  if (!supabase) return { ok: true };
  const { error } = await supabase.auth.signOut();
  return error ? { ok: false, message: toAuthMessage(error) } : { ok: true };
}
