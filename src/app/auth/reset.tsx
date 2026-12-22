import { router } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, View } from 'react-native';

import { AuthShell, FormMessage } from '@/components/auth/AuthShell';
import { AppButton } from '@/components/ui/AppButton';
import { AppInput } from '@/components/ui/AppInput';
import { AppText } from '@/components/ui/AppText';
import { type FieldErrors, type ResetPasswordInput, validateResetPassword } from '@/features/auth/schema';
import { updatePassword } from '@/features/auth/service';
import { useAuthStore } from '@/features/auth/store';
import { showNotice } from '@/features/ui/dialogs';
import { colors, spacing } from '@/theme/tokens';

/** Opened from the reset e-mail: the link signs the user in, then they choose a new password here. */
export default function ResetPasswordScreen() {
  const recovery = useAuthStore((state) => state.passwordRecovery);
  const setRecovery = useAuthStore((state) => state.setPasswordRecovery);
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [errors, setErrors] = useState<FieldErrors<ResetPasswordInput>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  function newLink() {
    setRecovery({ status: 'idle' });
    router.replace('/auth/forgot-password');
  }

  async function save() {
    if (saving) return;
    setFormError(null);
    const result = validateResetPassword({ password, confirmPassword });
    if (!result.ok) {
      setErrors(result.errors);
      return;
    }
    setSaving(true);
    const response = await updatePassword(result.value.password);
    setSaving(false);
    if (!response.ok) {
      setFormError(response.message);
      return;
    }
    void showNotice('Нууц үг шинэчлэгдлээ', 'Цаашид шинэ нууц үгээрээ нэвтэрнэ.');
    // The gate leaves this screen for home once the reset is done.
    setRecovery({ status: 'done' });
  }

  return (
    <AuthShell eyebrow="ЗАМДАА" title="Шинэ нууц үг" highlight="тохируулах" subtitle="И-мэйлээр ирсэн холбоосоор энэ хуудсыг нээнэ.">
      {recovery.status === 'pending' ? (
        <View style={{ alignItems: 'center', gap: spacing.sm }}>
          <ActivityIndicator color={colors.primary} accessibilityLabel="Холбоосыг шалгаж байна" />
          <AppText>Холбоосыг шалгаж байна…</AppText>
        </View>
      ) : null}

      {recovery.status === 'error' ? (
        <>
          <FormMessage tone="error" message={recovery.message} />
          <AppButton title="Шинэ холбоос авах" onPress={newLink} />
        </>
      ) : null}

      {recovery.status === 'idle' || recovery.status === 'done' ? (
        <>
          <FormMessage tone="info" message="Нууц үгээ солихын тулд и-мэйлээр ирсэн холбоос дээр дарна уу. Холбоос ирээгүй бол шинээр авна уу." />
          <AppButton title="Сэргээх холбоос авах" onPress={newLink} />
        </>
      ) : null}

      {recovery.status === 'ready' ? (
        <>
          <AppText size={20} weight="900">Шинэ нууц үгээ оруулна уу</AppText>
          {formError ? <FormMessage tone="error" message={formError} /> : null}
          <AppInput
            label="Шинэ нууц үг"
            value={password}
            onChangeText={(value) => { setPassword(value); setErrors((prev) => ({ ...prev, password: undefined })); }}
            placeholder="8+ тэмдэгт, үсэг ба тоо"
            secureTextEntry
            autoCapitalize="none"
            autoComplete="new-password"
            textContentType="newPassword"
            error={errors.password}
          />
          <AppInput
            label="Шинэ нууц үг давтах"
            value={confirmPassword}
            onChangeText={(value) => { setConfirmPassword(value); setErrors((prev) => ({ ...prev, confirmPassword: undefined })); }}
            placeholder="Нууц үгээ дахин оруулна уу"
            secureTextEntry
            autoCapitalize="none"
            autoComplete="new-password"
            textContentType="newPassword"
            onSubmitEditing={() => void save()}
            error={errors.confirmPassword}
          />
          <AppButton title="Нууц үгээ хадгалах" onPress={() => void save()} loading={saving} />
        </>
      ) : null}
    </AuthShell>
  );
}
