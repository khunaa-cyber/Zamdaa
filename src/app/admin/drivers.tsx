import { Image } from 'expo-image';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { FormMessage } from '@/components/auth/AuthShell';
import { AppButton } from '@/components/ui/AppButton';
import { AppInput } from '@/components/ui/AppInput';
import { AppText } from '@/components/ui/AppText';
import { ScreenContainer } from '@/components/ui/ScreenContainer';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { EmptyState, ErrorState, LoadingState } from '@/components/ui/StateView';
import { useDriverDocuments, useReviewDriver, useReviewQueue } from '@/features/driver/use-driver-verification';
import { documentKinds, documentText, type DriverSubmission } from '@/features/driver/verification';
import { formatBookingTime } from '@/features/passenger/selectors';
import { useProfile } from '@/features/profile/use-profile';
import { confirmAction } from '@/features/ui/dialogs';
import { plainError } from '@/features/ui/errors';
import { colors, radii, spacing } from '@/theme/tokens';

/** Admins compare a driver's photos with what they typed. The database refuses everyone else. */
export default function AdminDriversScreen() {
  const { profile, mode, isLoading } = useProfile();
  const isAdmin = mode === 'account' && profile.isAdmin;
  const queue = useReviewQueue(isAdmin);
  const [openId, setOpenId] = useState<string | null>(null);

  return (
    <ScreenContainer bottomInset={false}>
      <ScreenHeader eyebrow="Админ" title="Жолоочийн баримт шалгах" back backFallback="/profile" />
      {isLoading ? <LoadingState /> : !isAdmin ? (
        <EmptyState title="Хандах эрхгүй" description="Энэ хэсгийг зөвхөн админ нээнэ." />
      ) : queue.data ? (
        queue.data.length === 0 ? <EmptyState title="Шалгах баримт алга" description="Жолооч баримтаа илгээхэд энд гарч ирнэ." actionLabel="Шинэчлэх" onAction={() => void queue.refetch()} /> : (
          <View style={styles.list}>
            {queue.data.map((item) => (
              // A new submission from the same driver starts with an empty form.
              <Submission key={`${item.userId}:${item.submittedAt}`} item={item} open={openId === item.userId} onToggle={() => setOpenId(openId === item.userId ? null : item.userId)} />
            ))}
          </View>
        )
      ) : queue.isError ? (
        <ErrorState title="Жагсаалт уншиж чадсангүй" description={queue.error.message} actionLabel="Дахин оролдох" onAction={() => void queue.refetch()} />
      ) : <LoadingState />}
    </ScreenContainer>
  );
}

function Submission({ item, open, onToggle }: { item: DriverSubmission; open: boolean; onToggle: () => void }) {
  const documents = useDriverDocuments(open ? item.userId : null);
  const review = useReviewDriver();
  const [reason, setReason] = useState('');
  const [problem, setProblem] = useState<string | null>(null);
  const complete = documentKinds.every((kind) => documents.data?.[kind]);

  async function decide(approve: boolean) {
    if (review.isPending) return;
    setProblem(null);
    if (!approve && !reason.trim()) {
      setProblem('Буцаах шалтгаанаа бичнэ үү. Жолооч үүнийг харна.');
      return;
    }
    if (approve && !(await confirmAction('Жолоочийг зөвшөөрөх үү?', `${item.fullName} · ${item.vehiclePlate} зорчигч авч эхэлнэ.`, 'Зөвшөөрөх'))) return;
    try {
      await review.mutateAsync({ submission: item, approve, reason: approve ? null : reason.trim() });
    } catch (error) {
      setProblem(plainError(error instanceof Error ? error.message : null));
    }
  }

  return (
    <View style={styles.card}>
      <AppText size={17} weight="900">{item.fullName}</AppText>
      <AppText size={13} tone="secondary">{item.vehicleModel} · {item.vehiclePlate} · {formatBookingTime(new Date(item.submittedAt))}</AppText>
      {item.samePlateCount > 0 ? <FormMessage tone="error" message={`Анхаар: энэ улсын дугаарыг өөр ${item.samePlateCount} бүртгэл ашигласан байна.`} /> : null}
      <AppButton variant="secondary" title={open ? 'Хаах' : 'Баримт үзэх'} accessibilityLabel={`${item.fullName}: ${open ? 'хаах' : 'баримт үзэх'}`} onPress={onToggle} />
      {open ? (
        <>
          <AppText size={14}>Утас: {item.phone || 'байхгүй'}{item.seats ? ` · ${item.seats} суудал` : ''}</AppText>
          <AppText size={14}>Үнэмлэх дуусах: {item.licenseExpiresAt}</AppText>
          <AppText size={14}>Даатгал дуусах: {item.insuranceExpiresAt}</AppText>
          <AppText size={13} tone="secondary">Нэр, царай, улсын дугаар, хугацаа нь зургууд дээрхтэй таарч байгааг шалгана уу.</AppText>
          {documents.isPending ? <LoadingState label="Зураг нээж байна…" /> : null}
          {documents.isError ? <ErrorState title="Зураг нээж чадсангүй" description={documents.error.message} actionLabel="Дахин оролдох" onAction={() => void documents.refetch()} /> : null}
          {documents.data ? documentKinds.map((kind) => (
            <View key={kind} style={styles.document}>
              <AppText size={13} weight="800">{documentText[kind].title}</AppText>
              {documents.data[kind]
                ? <Image source={{ uri: documents.data[kind] }} contentFit="contain" accessibilityLabel={`${item.fullName}: ${documentText[kind].title}`} style={styles.image} />
                : <AppText size={13} tone="secondary">Зураг алга</AppText>}
            </View>
          )) : null}
          {problem ? <FormMessage tone="error" message={problem} /> : null}
          <AppButton title="Зөвшөөрөх" loading={review.isPending} disabled={!complete} onPress={() => void decide(true)} />
          <AppInput label="Буцаах шалтгаан" value={reason} onChangeText={setReason} placeholder="Жишээ: Үнэмлэхийн зураг бүдэг байна" maxLength={200} multiline />
          <AppButton title="Буцаах" variant="danger" loading={review.isPending} onPress={() => void decide(false)} />
        </>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  list: { gap: spacing.md },
  card: { gap: spacing.md, padding: spacing.lg, borderRadius: radii.lg, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  document: { gap: spacing.xs },
  image: { width: '100%', height: 260, borderRadius: radii.md, backgroundColor: colors.surfaceMuted },
});
