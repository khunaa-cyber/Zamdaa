import { router } from 'expo-router';
import { useState } from 'react';

import { AuthShell, FormMessage, TextLink } from '@/components/auth/AuthShell';
import { AppButton } from '@/components/ui/AppButton';
import { AppInput } from '@/components/ui/AppInput';
import { newPasswordError } from '@/features/auth/schema';
import { setNewPassword, signOut } from '@/features/auth/service';

/** Opened by a password reset link, which has already signed the user in. */
export default function ResetPasswordScreen() {
  const [password, setPassword] = useState('');
  const [repeated, setRepeated] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function submit() {
    if (saving) return;
    const problem = newPasswordError(password, repeated);
    setError(problem);
    if (problem) return;
    setSaving(true);
    const result = await setNewPassword(password);
    setSaving(false);
    if (result.ok) router.replace('/');
    else setError(result.message);
  }

  return (
    <AuthShell eyebrow="ЗАМДАА" title="Шинэ" highlight="нууц үг" subtitle="Дараагийн удаа энэ нууц үгээр нэвтэрнэ.">
      {error ? <FormMessage tone="error" message={error} /> : null}
      <AppInput label="Шинэ нууц үг" value={password} onChangeText={setPassword} placeholder="8+ тэмдэгт, үсэг ба тоо" secureTextEntry autoCapitalize="none" autoComplete="new-password" textContentType="newPassword" />
      <AppInput label="Нууц үг давтах" value={repeated} onChangeText={setRepeated} placeholder="Нууц үгээ дахин оруулна уу" secureTextEntry autoCapitalize="none" autoComplete="new-password" textContentType="newPassword" onSubmitEditing={() => void submit()} />
      <AppButton title="Хадгалах" onPress={() => void submit()} loading={saving} />
      <TextLink label="Болих" onPress={() => void signOut()} />
    </AuthShell>
  );
}
