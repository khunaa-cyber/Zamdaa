import { z } from 'zod';

const email = z.string().trim().toLowerCase().email('И-мэйл хаяг буруу байна.');
export const confirmationEmailSchema = email;

export const signInSchema = z.object({
  email,
  password: z.string().min(1, 'Нууц үгээ оруулна уу.'),
});

/** The same rule for a new account and a reset password. */
const newPassword = z
  .string()
  .min(8, 'Нууц үг хамгийн багадаа 8 тэмдэгт байна.')
  .regex(/[A-Za-z]/, 'Нууц үгэнд үсэг орсон байх ёстой.')
  .regex(/\d/, 'Нууц үгэнд тоо орсон байх ёстой.');

export const signUpSchema = z
  .object({
    fullName: z.string().trim().min(2, 'Нэр хамгийн багадаа 2 үсэг байна.').max(40, 'Нэр 40 тэмдэгтээс хэтрэхгүй.'),
    email,
    password: newPassword,
    confirmPassword: z.string(),
  })
  .refine((value) => value.password === value.confirmPassword, {
    path: ['confirmPassword'],
    message: 'Нууц үг таарахгүй байна.',
  });

export const resetPasswordSchema = z
  .object({ password: newPassword, confirmPassword: z.string() })
  .refine((value) => value.password === value.confirmPassword, {
    path: ['confirmPassword'],
    message: 'Нууц үг таарахгүй байна.',
  });

export type SignInInput = z.input<typeof signInSchema>;
export type ResetPasswordInput = z.input<typeof resetPasswordSchema>;
export type SignUpInput = z.input<typeof signUpSchema>;

export type FieldErrors<T> = Partial<Record<keyof T, string>>;

export type ValidationResult<T> =
  | { ok: true; value: T }
  | { ok: false; errors: FieldErrors<T> };

function collectErrors<T extends object>(issues: readonly z.core.$ZodIssue[], fields: readonly (keyof T)[]): FieldErrors<T> {
  const errors: FieldErrors<T> = {};
  for (const issue of issues) {
    const field = fields.find((name) => name === issue.path[0]);
    if (field !== undefined && errors[field] === undefined) errors[field] = issue.message;
  }
  return errors;
}

export function validateSignIn(input: SignInInput): ValidationResult<SignInInput> {
  const result = signInSchema.safeParse(input);
  return result.success
    ? { ok: true, value: result.data }
    : { ok: false, errors: collectErrors<SignInInput>(result.error.issues, ['email', 'password']) };
}

export function validateSignUp(input: SignUpInput): ValidationResult<SignUpInput> {
  const result = signUpSchema.safeParse(input);
  return result.success
    ? { ok: true, value: result.data }
    : { ok: false, errors: collectErrors<SignUpInput>(result.error.issues, ['fullName', 'email', 'password', 'confirmPassword']) };
}

export function validateResetPassword(input: ResetPasswordInput): ValidationResult<ResetPasswordInput> {
  const result = resetPasswordSchema.safeParse(input);
  return result.success
    ? { ok: true, value: result.data }
    : { ok: false, errors: collectErrors<ResetPasswordInput>(result.error.issues, ['password', 'confirmPassword']) };
}
