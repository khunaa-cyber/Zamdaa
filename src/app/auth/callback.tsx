import { router } from 'expo-router';
import { ActivityIndicator } from 'react-native';

import { AuthShell, FormMessage } from '@/components/auth/AuthShell';
import { AppButton } from '@/components/ui/AppButton';
import { AppText } from '@/components/ui/AppText';
import { useAuthStore } from '@/features/auth/store';
import { colors } from '@/theme/tokens';

export default function EmailCallbackScreen() {
  const confirmation = useAuthStore((state) => state.emailConfirmation);
  const reset = useAuthStore((state) => state.setEmailConfirmation);

  return (
    <AuthShell eyebrow="ЗАМДАА" title="Бүртгэлээ" highlight="баталгаажуулах" subtitle="Имэйлийн холбоосыг шалгаж байна.">
      {confirmation.status === 'error' ? (
        <>
          <FormMessage tone="error" message={confirmation.message} />
          <AppButton title="Нэвтрэх хуудас руу" onPress={() => {
            reset({ status: 'idle' });
            router.replace('/auth/sign-in');
          }} />
        </>
      ) : (
        <>
          <ActivityIndicator color={colors.primary} accessibilityLabel="Баталгаажуулж байна" />
          <AppText>Түр хүлээнэ үү…</AppText>
        </>
      )}
    </AuthShell>
  );
}
