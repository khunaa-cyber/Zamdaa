import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AuthShell, FormMessage, TextLink } from '@/components/auth/AuthShell';
import { EmailConfirmationNotice } from '@/components/auth/EmailConfirmationNotice';
import { AppButton } from '@/components/ui/AppButton';
import { AppInput } from '@/components/ui/AppInput';
import { AppText } from '@/components/ui/AppText';
import { type FieldErrors, type SignUpInput, validateSignUp } from '@/features/auth/schema';
import { signUpWithEmail } from '@/features/auth/service';
import { useAuthStore } from '@/features/auth/store';
import { DEMO_ALLOWED } from '@/features/demo/guard';
import { spacing } from '@/theme/tokens';

export default function SignUpScreen() {
  const enterDemo = useAuthStore((state) => state.enterDemo);
  const [form, setForm] = useState<SignUpInput>({ fullName: '', email: '', password: '', confirmPassword: '' });
  const [errors, setErrors] = useState<FieldErrors<SignUpInput>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [confirmationSentTo, setConfirmationSentTo] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  function update(field: keyof SignUpInput, value: string) {
    setForm((prev) => ({ ...prev, [field]: value }));
    setErrors((prev) => ({ ...prev, [field]: undefined }));
  }

  async function submit() {
    if (submitting) return;
    setFormError(null);
    const result = validateSignUp(form);
    if (!result.ok) {
      setErrors(result.errors);
      return;
    }
    setSubmitting(true);
    const response = await signUpWithEmail(result.value.fullName, result.value.email, result.value.password);
    setSubmitting(false);
    if (!response.ok) {
      setFormError(response.message);
      return;
    }
    // Without e-mail confirmation Supabase signs the user in and the root layout navigates away.
    if (response.needsEmailConfirmation) setConfirmationSentTo(result.value.email);
  }

  if (confirmationSentTo) {
    return (
      <AuthShell eyebrow="ЗАМДАА" title="Бараг боллоо," highlight="и-мэйлээ шалга" subtitle="Бүртгэлээ баталгаажуулаад нэвтэрнэ үү.">
        <EmailConfirmationNotice email={confirmationSentTo} />
        <AppButton title="Нэвтрэх хуудас руу" onPress={() => router.replace('/auth/sign-in')} />
        <TextLink label="Өөр хаягаар бүртгүүлэх" onPress={() => setConfirmationSentTo(null)} />
      </AuthShell>
    );
  }

  return (
    <AuthShell
      eyebrow="ЗАМДАА · БҮРТГЭЛ"
      title="Шинэ бүртгэл,"
      highlight="хямд аялал"
      subtitle="Нэг чиглэлийн хүмүүстэй нэг машинд, зардлаа хуваа."
      footer={(
        <>
          <View style={styles.row}>
            <AppText tone="secondary">Бүртгэлтэй юу?</AppText>
            <TextLink label="Нэвтрэх" onPress={() => router.replace('/auth/sign-in')} />
          </View>
          {DEMO_ALLOWED ? <AppButton title="Демо горимоор үргэлжлүүлэх" variant="ghost" onPress={enterDemo} /> : null}
        </>
      )}>
      <AppText size={20} weight="900">Бүртгүүлэх</AppText>
      {formError ? <FormMessage tone="error" message={formError} /> : null}
      <AppInput label="Овог нэр" value={form.fullName} onChangeText={(value) => update('fullName', value)} placeholder="Нэрээ оруулна уу" autoCapitalize="words" autoComplete="name" maxLength={40} error={errors.fullName} />
      <AppInput label="И-мэйл" value={form.email} onChangeText={(value) => update('email', value)} placeholder="И-мэйлээ оруулна уу" keyboardType="email-address" autoCapitalize="none" autoComplete="email" textContentType="emailAddress" error={errors.email} />
      <AppInput label="Нууц үг" value={form.password} onChangeText={(value) => update('password', value)} placeholder="8+ тэмдэгт, үсэг ба тоо" secureTextEntry autoCapitalize="none" autoComplete="new-password" textContentType="newPassword" error={errors.password} />
      <AppInput label="Нууц үг давтах" value={form.confirmPassword} onChangeText={(value) => update('confirmPassword', value)} placeholder="Нууц үгээ дахин оруулна уу" secureTextEntry autoCapitalize="none" autoComplete="new-password" textContentType="newPassword" onSubmitEditing={submit} error={errors.confirmPassword} />
      <AppButton title="Бүртгүүлэх" onPress={submit} loading={submitting} />
    </AuthShell>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
});
