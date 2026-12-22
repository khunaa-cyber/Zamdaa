import { supabase } from '@/features/database/supabase';
import { parseEmailConfirmationUrl } from './email-confirmation';
import { getEmailRedirectUrl } from './email-redirect';
import { getPasswordResetRedirectUrl } from './password-reset';
import { parsePasswordResetUrl } from './password-reset-link';
import { toAuthMessage } from './errors';
import { confirmationEmailSchema } from './schema';
import { useAuthStore } from './store';

/** `rateLimited`: Supabase refused to send more e-mail for now; the screen waits before allowing another try. */
export type AuthResult = { ok: true } | { ok: false; message: string; needsEmailConfirmation?: boolean; rateLimited?: boolean };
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
    useAuthStore.getState().setSession(data.session);
    return { ok: true };
  } catch (error) {
    return { ok: false, message: toAuthMessage(error instanceof Error ? error : null) };
  }
}

const RESET_LINK_INVALID = 'Нууц үг сэргээх холбоос хүчингүй эсвэл хугацаа нь дууссан байна. Шинэ холбоос авна уу.';

/**
 * Sends the "reset your password" e-mail. The answer is the same whether or
 * not the address has an account, so nobody can probe who is registered.
 */
export async function requestPasswordReset(email: string): Promise<AuthResult> {
  if (!supabase) return notConfigured;
  const parsed = confirmationEmailSchema.safeParse(email);
  if (!parsed.success) return { ok: false, message: 'И-мэйл хаягаа зөв оруулна уу.' };
  try {
    const { error } = await supabase.auth.resetPasswordForEmail(parsed.data, { redirectTo: getPasswordResetRedirectUrl() });
    if (!error || error.code === 'user_not_found') return { ok: true };
    if (error.status === 429 || error.code === 'over_email_send_rate_limit' || error.code === 'over_request_rate_limit') {
      return {
        ok: false,
        rateLimited: true,
        message: 'Захидал илгээх хязгаар түр хэтэрлээ. Өмнө илгээсэн захидал Gmail-ийн Inbox эсвэл Spam хавтсанд ирсэн эсэхийг шалгана уу. Ирээгүй бол хэдэн минутын дараа дахин оролдоно уу.',
      };
    }
    return { ok: false, message: toAuthMessage(error) };
  } catch (error) {
    return { ok: false, message: toAuthMessage(error instanceof Error ? error : null) };
  }
}

// A cold start and a deep-link event can report the same one-time link together.
let pendingReset: { url: string; request: Promise<AuthResult> } | null = null;

/** Opens the recovery session from the e-mail link, so a new password can be set. */
export function completePasswordResetLink(url: string): Promise<AuthResult> {
  if (pendingReset?.url === url) return pendingReset.request;
  const request = verifyPasswordResetLink(url);
  pendingReset = { url, request };
  void request.finally(() => {
    if (pendingReset?.request === request) pendingReset = null;
  });
  return request;
}

async function verifyPasswordResetLink(url: string): Promise<AuthResult> {
  if (!supabase) return notConfigured;
  const payload = parsePasswordResetUrl(url);
  if (payload.kind === 'error') return { ok: false, message: RESET_LINK_INVALID };
  try {
    const { data, error } = payload.kind === 'code'
      ? await supabase.auth.exchangeCodeForSession(payload.code)
      : payload.kind === 'tokenHash'
        ? await supabase.auth.verifyOtp({ token_hash: payload.tokenHash, type: 'recovery' })
        : await supabase.auth.setSession({ access_token: payload.accessToken, refresh_token: payload.refreshToken });
    if (error || !data.session) return { ok: false, message: error && error.code !== 'otp_expired' && error.code !== 'bad_code_verifier' && error.code !== 'flow_state_not_found' ? toAuthMessage(error) : RESET_LINK_INVALID };
    useAuthStore.getState().setSession(data.session);
    return { ok: true };
  } catch (error) {
    return { ok: false, message: toAuthMessage(error instanceof Error ? error : null) };
  }
}

/** Saves the new password for the account the recovery link signed in. */
export async function updatePassword(password: string): Promise<AuthResult> {
  if (!supabase) return notConfigured;
  try {
    const { error } = await supabase.auth.updateUser({ password });
    return error ? { ok: false, message: toAuthMessage(error) } : { ok: true };
  } catch (error) {
    return { ok: false, message: toAuthMessage(error instanceof Error ? error : null) };
  }
}

export async function signOut(): Promise<AuthResult> {
  if (!supabase) return { ok: true };
  const { error } = await supabase.auth.signOut();
  return error ? { ok: false, message: toAuthMessage(error) } : { ok: true };
}
