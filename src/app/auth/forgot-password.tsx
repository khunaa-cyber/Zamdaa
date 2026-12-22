import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AuthShell, FormMessage, TextLink } from '@/components/auth/AuthShell';
import { AppButton } from '@/components/ui/AppButton';
import { AppInput } from '@/components/ui/AppInput';
import { AppText } from '@/components/ui/AppText';
import { confirmationEmailSchema } from '@/features/auth/schema';
import { requestPasswordReset } from '@/features/auth/service';
import { spacing } from '@/theme/tokens';

/** Supabase lets one address ask for a new link about once a minute. */
const RESEND_SECONDS = 60;

export default function ForgotPasswordScreen() {
  const params = useLocalSearchParams<{ email?: string }>();
  const [email, setEmail] = useState(typeof params.email === 'string' ? params.email : '');
  const [error, setError] = useState<string | null>(null);
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [wait, setWait] = useState(0);

  useEffect(() => {
    if (wait <= 0) return undefined;
    const id = setTimeout(() => setWait((value) => value - 1), 1000);
    return () => clearTimeout(id);
  }, [wait]);

  async function send() {
    if (sending || wait > 0) return;
    setError(null);
    const parsed = confirmationEmailSchema.safeParse(email);
    if (!parsed.success) {
      setError('И-мэйл хаягаа зөв оруулна уу.');
      return;
    }
    setSending(true);
    const result = await requestPasswordReset(parsed.data);
    setSending(false);
    if (!result.ok) {
      setError(result.message);
      // Pressing again right away only hits the same limit.
      if (result.rateLimited) setWait(RESEND_SECONDS);
      return;
    }
    setSentTo(parsed.data);
    setWait(RESEND_SECONDS);
  }

  return (
    <AuthShell
      eyebrow="ЗАМДАА"
      title="Нууц үгээ"
      highlight="сэргээх"
      subtitle="Бүртгэлтэй и-мэйлээ оруулбал шинэ нууц үг тохируулах холбоос илгээнэ."
      footer={(
        <View style={styles.row}>
          <AppText tone="secondary">Нууц үгээ санасан уу?</AppText>
          <TextLink label="Нэвтрэх" onPress={() => router.replace('/auth/sign-in')} />
        </View>
      )}>
      <AppText size={20} weight="900">Нууц үгээ мартсан уу?</AppText>
      {error ? <FormMessage tone="error" message={error} /> : null}
      {sentTo ? (
        <FormMessage
          tone="info"
          message={`${sentTo} хаягаар бүртгэл байгаа бол нууц үг сэргээх холбоос илгээлээ. Gmail-ийнхаа Inbox болон Spam хавтсыг шалгаад холбоос дээр дарна уу. Холбоос нэг удаа, хязгаартай хугацаанд хүчинтэй.`}
        />
      ) : null}
      <AppInput
        label="И-мэйл"
        value={email}
        onChangeText={(value) => { setEmail(value); setError(null); }}
        placeholder="И-мэйлээ оруулна уу"
        keyboardType="email-address"
        autoCapitalize="none"
        autoComplete="email"
        textContentType="emailAddress"
        onSubmitEditing={() => void send()}
      />
      <AppButton
        title={wait > 0 ? `Дахин илгээх (${wait} сек)` : sentTo ? 'Дахин илгээх' : 'Холбоос илгээх'}
        onPress={() => void send()}
        loading={sending}
        disabled={wait > 0}
      />
    </AuthShell>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
});
