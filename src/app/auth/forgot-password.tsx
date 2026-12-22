import { router } from 'expo-router';
import { useState } from 'react';

import { AuthShell, FormMessage, TextLink } from '@/components/auth/AuthShell';
import { AppButton } from '@/components/ui/AppButton';
import { AppInput } from '@/components/ui/AppInput';
import { requestPasswordReset } from '@/features/auth/service';

export default function ForgotPasswordScreen() {
  const [email, setEmail] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const [sending, setSending] = useState(false);

  async function submit() {
    if (sending) return;
    setError(null);
    setSending(true);
    const result = await requestPasswordReset(email);
    setSending(false);
    if (result.ok) setSent(true);
    else setError(result.message);
  }

  return (
    <AuthShell eyebrow="ЗАМДАА" title="Нууц үгээ" highlight="сэргээх" subtitle="И-мэйлээр ирэх холбоосоор шинэ нууц үг тавина.">
      {error ? <FormMessage tone="error" message={error} /> : null}
      {sent ? (
        <FormMessage tone="info" message="Энэ хаягаар бүртгэл байвал холбоос илгээлээ. И-мэйлээ, мөн спам хавтсаа шалгана уу." />
      ) : (
        <>
          <AppInput label="И-мэйл" value={email} onChangeText={setEmail} placeholder="И-мэйлээ оруулна уу" keyboardType="email-address" autoCapitalize="none" autoComplete="email" textContentType="emailAddress" onSubmitEditing={() => void submit()} />
          <AppButton title="Холбоос авах" onPress={() => void submit()} loading={sending} />
        </>
      )}
      <TextLink label="Нэвтрэх хуудас руу буцах" onPress={() => router.replace('/auth/sign-in')} />
    </AuthShell>
  );
}
