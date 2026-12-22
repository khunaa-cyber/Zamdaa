import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AuthShell, FormMessage, TextLink } from '@/components/auth/AuthShell';
import { EmailConfirmationNotice } from '@/components/auth/EmailConfirmationNotice';
import { AppButton } from '@/components/ui/AppButton';
import { AppInput } from '@/components/ui/AppInput';
import { AppText } from '@/components/ui/AppText';
import { type FieldErrors, type SignInInput, validateSignIn } from '@/features/auth/schema';
import { signInWithEmail } from '@/features/auth/service';
import { useAuthStore } from '@/features/auth/store';
import { DEMO_ALLOWED } from '@/features/demo/guard';
import { spacing } from '@/theme/tokens';

export default function SignInScreen() {
  const enterDemo = useAuthStore((state) => state.enterDemo);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState<FieldErrors<SignInInput>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [confirmationEmail, setConfirmationEmail] = useState<string | null>(null);

  async function submit() {
    if (submitting) return;
    setFormError(null);
    setConfirmationEmail(null);
    const result = validateSignIn({ email, password });
    if (!result.ok) {
      setErrors(result.errors);
      return;
    }
    setSubmitting(true);
    const response = await signInWithEmail(result.value.email, result.value.password);
    setSubmitting(false);
    // On success the auth listener updates the store and the root layout leaves this screen.
    if (!response.ok) {
      if (response.needsEmailConfirmation) setConfirmationEmail(result.value.email);
      else setFormError(response.message);
    }
  }

  return (
    <AuthShell
      eyebrow="ЗАМДАА"
      title="Замдаа нэгдэж,"
      highlight="хамтдаа яв"
      subtitle="Бүртгэлээрээ нэвтэрч аялал, профайлаа удирдана уу."
      footer={(
        <>
          <View style={styles.row}>
            <AppText tone="secondary">Бүртгэлгүй юу?</AppText>
            <TextLink label="Бүртгүүлэх" onPress={() => router.replace('/auth/sign-up')} />
          </View>
          {DEMO_ALLOWED ? <AppButton title="Демо горимоор үргэлжлүүлэх" variant="ghost" onPress={enterDemo} /> : null}
        </>
      )}>
      <AppText size={20} weight="900">Нэвтрэх</AppText>
      {formError ? <FormMessage tone="error" message={formError} /> : null}
      {confirmationEmail ? <EmailConfirmationNotice email={confirmationEmail} /> : null}
      <AppInput
        label="И-мэйл"
        value={email}
        onChangeText={(value) => { setEmail(value); setConfirmationEmail(null); setErrors((prev) => ({ ...prev, email: undefined })); }}
        placeholder="И-мэйлээ оруулна уу"
        keyboardType="email-address"
        autoCapitalize="none"
        autoComplete="email"
        textContentType="emailAddress"
        error={errors.email}
      />
      <AppInput
        label="Нууц үг"
        value={password}
        onChangeText={(value) => { setPassword(value); setErrors((prev) => ({ ...prev, password: undefined })); }}
        placeholder="Нууц үгээ оруулна уу"
        secureTextEntry
        autoCapitalize="none"
        autoComplete="current-password"
        textContentType="password"
        onSubmitEditing={submit}
        error={errors.password}
      />
      <AppButton title="Нэвтрэх" onPress={submit} loading={submitting} />
    </AuthShell>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
});
