import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';
import { z } from 'zod';

import { Card, DriverScreen, LimeButton, TopBar, driverText } from '@/components/driver/DriverUi';
import { useSessionStore } from '@/features/auth/session-store';
import { isSupabaseConfigured } from '@/features/database/supabase';
import { refreshDriverData } from '@/features/driver/actions';
import { useDriverStore } from '@/features/driver/store';
import { useDemoStore } from '@/features/demo/store';
import { goBack } from '@/features/ui/navigation';
import { driverColors as c } from '@/theme/tokens';

const signInSchema = z.object({
  email: z.string().trim().email('Имэйл хаягаа зөв оруулна уу.'),
  password: z.string().min(6, 'Нууц үг хамгийн багадаа 6 тэмдэгт.'),
});

export default function DriverSignInScreen() {
  const signIn = useSessionStore((state) => state.signIn);
  const status = useSessionStore((state) => state.status);
  const authError = useSessionStore((state) => state.error);
  const connectRemote = useDriverStore((state) => state.connectRemote);
  const approveDriver = useDemoStore((state) => state.approveDriver);
  const setRole = useDemoStore((state) => state.setRole);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);

  async function submit() {
    const parsed = signInSchema.safeParse({ email, password });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Мэдээллээ шалгана уу.');
      return;
    }
    setError(null);
    const user = await signIn(parsed.data.email, parsed.data.password);
    if (!user) return;
    if (user.role !== 'driver' && user.role !== 'admin') {
      await useSessionStore.getState().signOut();
      setError('Энэ бүртгэл жолоочийн эрхгүй байна. Supabase-ийн profiles хүснэгтэд role = driver байх ёстой.');
      return;
    }
    connectRemote(user.id);
    approveDriver();
    setRole('driver');
    await refreshDriverData();
    router.replace('/driver');
  }

  return (
    <DriverScreen top={<TopBar title="Жолоочоор нэвтрэх" onBack={() => goBack('/driver')} />}>
      <View style={styles.body}>
        {!isSupabaseConfigured ? (
          <Card tone="amber">
            <Text style={driverText.h3}>Supabase тохируулаагүй байна</Text>
            <Text style={driverText.small}>.env файлд EXPO_PUBLIC_SUPABASE_URL болон EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY нэмээд Expo-г дахин асаана уу. Тэр хүртэл демо өгөгдлөөр ажиллана.</Text>
          </Card>
        ) : null}
        <Text style={driverText.small}>Supabase дээрх жолоочийн бүртгэлээр нэвтэрвэл таны маршрут, ирсэн захиалга, аяллын түүх өгөгдлийн сангаас уншигдана.</Text>

        <Text style={styles.label}>Имэйл</Text>
        <TextInput
          accessibilityLabel="Имэйл"
          value={email}
          onChangeText={(value) => { setEmail(value); setError(null); }}
          autoCapitalize="none"
          autoComplete="email"
          keyboardType="email-address"
          placeholder="driver@example.com"
          placeholderTextColor={c.muted}
          style={styles.input}
        />
        <Text style={styles.label}>Нууц үг</Text>
        <TextInput
          accessibilityLabel="Нууц үг"
          value={password}
          onChangeText={(value) => { setPassword(value); setError(null); }}
          secureTextEntry
          autoComplete="password"
          placeholder="••••••••"
          placeholderTextColor={c.muted}
          style={styles.input}
          onSubmitEditing={() => void submit()}
        />
        {error ?? authError ? <Text style={styles.error}>{error ?? authError}</Text> : null}
        <LimeButton title="Нэвтрэх" loading={status === 'signing_in'} disabled={!isSupabaseConfigured} onPress={() => void submit()} style={styles.button} />
        <LimeButton title="Демо өгөгдлөөр үргэлжлүүлэх" tone="outline" onPress={() => goBack('/driver')} />
      </View>
    </DriverScreen>
  );
}

const styles = StyleSheet.create({
  body: { paddingHorizontal: 16, paddingTop: 16, gap: 6 },
  label: { fontSize: 14, fontWeight: '800', color: c.text, marginTop: 10 },
  input: { minHeight: 56, paddingHorizontal: 16, borderRadius: 16, borderWidth: 1.5, borderColor: c.line, backgroundColor: '#FFFFFF', fontSize: 16, color: c.text },
  error: { color: c.danger, fontSize: 13, marginTop: 6 },
  button: { marginTop: 12 },
});
