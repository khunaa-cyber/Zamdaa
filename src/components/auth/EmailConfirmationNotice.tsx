import { FormMessage } from '@/components/auth/AuthShell';
import { AppButton } from '@/components/ui/AppButton';
import { AppText } from '@/components/ui/AppText';
import { useConfirmationEmail } from '@/features/auth/use-confirmation-email';

export function EmailConfirmationNotice({ email }: { email: string }) {
  const { sending, remaining, message, resend } = useConfirmationEmail(email);
  return (
    <>
      <FormMessage tone="info" message={`${email} хаягийн баталгаажуулах холбоос дээр дарж бүртгэлээ идэвхжүүлнэ үү.`} />
      <AppText tone="secondary">Захидал ирээгүй бол хаягаа нягталж, спам хавтсаа шалгаарай. Хамгийн сүүлд ирсэн холбоосыг ашиглана уу.</AppText>
      {message ? <FormMessage tone={message.tone} message={message.text} /> : null}
      <AppButton
        title={remaining > 0 ? `Дахин авах · ${remaining} сек` : 'Баталгаажуулах имэйл дахин авах'}
        variant="secondary"
        onPress={() => { void resend(); }}
        loading={sending}
        disabled={remaining > 0}
      />
    </>
  );
}
