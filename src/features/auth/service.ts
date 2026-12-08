import { supabase } from '@/features/database/supabase';
import { toAuthMessage } from './errors';

export type AuthResult = { ok: true } | { ok: false; message: string };
export type SignUpResult = { ok: true; needsEmailConfirmation: boolean } | { ok: false; message: string };

const notConfigured = { ok: false, message: 'Supabase тохиргоо дутуу байна. Демо горимоор үргэлжлүүлнэ үү.' } as const;

export async function signInWithEmail(email: string, password: string): Promise<AuthResult> {
  if (!supabase) return notConfigured;
  try {
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    return error ? { ok: false, message: toAuthMessage(error) } : { ok: true };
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
      options: { data: { full_name: fullName } },
    });
    if (error) return { ok: false, message: toAuthMessage(error) };
    // Supabase returns a user without identities when the e-mail is already registered.
    if (data.user && data.user.identities?.length === 0) {
      return { ok: false, message: toAuthMessage({ code: 'user_already_exists' }) };
    }
    return { ok: true, needsEmailConfirmation: data.session === null };
  } catch (error) {
    return { ok: false, message: toAuthMessage(error instanceof Error ? error : null) };
  }
}

export async function signOut(): Promise<AuthResult> {
  if (!supabase) return { ok: true };
  const { error } = await supabase.auth.signOut();
  return error ? { ok: false, message: toAuthMessage(error) } : { ok: true };
}
