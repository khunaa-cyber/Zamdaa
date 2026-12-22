import { Image } from 'expo-image';
import { useState } from 'react';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';

import { FormMessage } from '@/components/auth/AuthShell';
import { AppButton } from '@/components/ui/AppButton';
import { AppIcon } from '@/components/ui/AppIcon';
import { AppInput } from '@/components/ui/AppInput';
import { AppText } from '@/components/ui/AppText';
import { ScreenContainer } from '@/components/ui/ScreenContainer';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { EmptyState, ErrorState, LoadingState } from '@/components/ui/StateView';
import { ageOn, driverDisplayName } from '@/features/driver/registration';
import { useDriverDocuments, useReviewDriver, useReviewQueue } from '@/features/driver/use-driver-verification';
import { documentKinds, documentText, todayInUlaanbaatar, type DriverSubmission } from '@/features/driver/verification';
import { formatBookingTime } from '@/features/passenger/selectors';
import { useProfile } from '@/features/profile/use-profile';
import { confirmAction } from '@/features/ui/dialogs';
import { plainError } from '@/features/ui/errors';
import { colors, radii, spacing } from '@/theme/tokens';

/** Wide enough (web, tablets) to show the queue and one driver side by side. */
const WIDE = 900;

/** Admins compare a driver's photos with what they typed. The database refuses everyone else. */
export default function AdminDriversScreen() {
  const { profile, mode, isLoading } = useProfile();
  const isAdmin = mode === 'account' && profile.isAdmin;
  const queue = useReviewQueue(isAdmin);
  const { width } = useWindowDimensions();
  const wide = width >= WIDE;
  const [openId, setOpenId] = useState<string | null>(null);
  const items = queue.data ?? [];
  const open = items.find((item) => item.userId === openId) ?? (wide ? items[0] : undefined);

  let body;
  if (isLoading) body = <LoadingState />;
  else if (!isAdmin) body = <EmptyState title="Хандах эрхгүй" description="Энэ хэсгийг зөвхөн админ нээнэ." />;
  else if (queue.isError) body = <ErrorState title="Жагсаалт уншиж чадсангүй" description={queue.error.message} actionLabel="Дахин оролдох" onAction={() => void queue.refetch()} />;
  else if (!queue.data) body = <LoadingState />;
  else if (items.length === 0) body = <EmptyState title="Шалгах жолооч алга" description="Жолооч баримтаа илгээхэд энд гарч ирнэ." actionLabel="Шинэчлэх" onAction={() => void queue.refetch()} />;
  else {
    const list = (
      <View style={styles.list}>
        {items.map((item) => (
          <QueueRow key={item.userId} item={item} active={open?.userId === item.userId} onPress={() => setOpenId(open?.userId === item.userId && !wide ? null : item.userId)} />
        ))}
      </View>
    );
    // A new submission from the same driver starts with an empty form.
    const detail = open ? <Detail key={`${open.userId}:${open.submittedAt}`} item={open} onDone={() => setOpenId(null)} /> : null;
    body = wide ? (
      <View style={styles.columns}>
        <View style={styles.side}>{list}</View>
        <View style={styles.main}>{detail}</View>
      </View>
    ) : (
      <View style={styles.list}>
        {items.map((item) => (
          <View key={item.userId} style={styles.list}>
            <QueueRow item={item} active={open?.userId === item.userId} onPress={() => setOpenId(open?.userId === item.userId ? null : item.userId)} />
            {open?.userId === item.userId ? detail : null}
          </View>
        ))}
      </View>
    );
  }

  return (
    <ScreenContainer bottomInset={false} maxWidth={1200}>
      <ScreenHeader eyebrow="Админ" title="Жолоочийн баталгаажуулалт" back backFallback="/profile" />
      {isAdmin && queue.data ? (
        <View style={styles.stats}>
          <View style={styles.stat}>
            <AppText size={26} weight="900">{items.length}</AppText>
            <AppText size={12} tone="secondary">Шалгах хүлээгдэж буй</AppText>
          </View>
          <View style={styles.stat}>
            <AppText size={26} weight="900">{items.filter((item) => item.samePlateCount > 0).length}</AppText>
            <AppText size={12} tone="secondary">Давхардсан дугаартай</AppText>
          </View>
          <AppButton style={styles.refresh} variant="secondary" title="Шинэчлэх" loading={queue.isFetching} onPress={() => void queue.refetch()} />
        </View>
      ) : null}
      {body}
    </ScreenContainer>
  );
}

function fullName(item: DriverSubmission): string {
  return item.lastName || item.firstName ? `${item.lastName} ${item.firstName}`.trim() : item.fullName;
}

function QueueRow({ item, active, onPress }: { item: DriverSubmission; active: boolean; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
      accessibilityLabel={`${fullName(item)}, ${item.vehiclePlate}`}
      onPress={onPress}
      style={({ pressed }) => [styles.row, active && styles.rowActive, pressed && styles.pressed]}>
      <View style={styles.avatar}><AppIcon name="person" size={22} color={colors.primary} /></View>
      <View style={styles.grow}>
        <AppText weight="800">{fullName(item)}</AppText>
        <AppText size={12} tone="secondary">{item.vehicleModel} · {item.vehiclePlate}</AppText>
        <AppText size={11} tone="secondary">Илгээсэн: {formatBookingTime(new Date(item.submittedAt))}</AppText>
      </View>
      {item.samePlateCount > 0 ? <AppIcon name="warning" size={18} color={colors.danger} /> : null}
      <AppIcon name="forward" size={16} color={colors.textSecondary} />
    </Pressable>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.fact}>
      <AppText size={11} tone="secondary" weight="700">{label}</AppText>
      <AppText size={14} weight="700">{value || '—'}</AppText>
    </View>
  );
}

function Detail({ item, onDone }: { item: DriverSubmission; onDone: () => void }) {
  const documents = useDriverDocuments(item.userId);
  const review = useReviewDriver();
  const [reason, setReason] = useState('');
  const [problem, setProblem] = useState<string | null>(null);
  const complete = documentKinds.every((kind) => documents.data?.[kind]);
  const age = item.birthDate ? ageOn(item.birthDate, todayInUlaanbaatar()) : null;
  const shownName = item.lastName ? driverDisplayName(item.lastName, item.firstName) : item.fullName;

  async function decide(approve: boolean) {
    if (review.isPending) return;
    setProblem(null);
    if (!approve && !reason.trim()) {
      setProblem('Буцаах шалтгаанаа бичнэ үү. Жолооч үүнийг харна.');
      return;
    }
    if (approve && !(await confirmAction('Жолоочийг зөвшөөрөх үү?', `${shownName} · ${item.vehiclePlate} зорчигч авч эхэлнэ.`, 'Зөвшөөрөх'))) return;
    try {
      await review.mutateAsync({ submission: item, approve, reason: approve ? null : reason.trim() });
      onDone();
    } catch (error) {
      setProblem(plainError(error instanceof Error ? error.message : null));
    }
  }

  return (
    <View style={styles.detail}>
      <View style={styles.detailHead}>
        {documents.data?.face
          ? <Image source={{ uri: documents.data.face }} contentFit="cover" accessibilityLabel={`${fullName(item)}: царай`} style={styles.face} />
          : <View style={[styles.face, styles.empty]}><AppIcon name="person" size={32} color={colors.textSecondary} /></View>}
        <View style={styles.grow}>
          <AppText size={20} weight="900">{fullName(item)}</AppText>
          <AppText size={13} tone="secondary">Зорчигчид харагдах нэр: {shownName}</AppText>
        </View>
      </View>
      {item.samePlateCount > 0 ? <FormMessage tone="error" message={`Анхаар: энэ улсын дугаарыг өөр ${item.samePlateCount} бүртгэл ашигласан байна.`} /> : null}

      <AppText size={13} weight="900" tone="secondary">ХУВЬ ХҮН</AppText>
      <View style={styles.facts}>
        <Fact label="Төрсөн огноо" value={item.birthDate ? `${item.birthDate}${age !== null ? ` (${age} нас)` : ''}` : ''} />
        <Fact label="Хүйс" value={item.gender === 'male' ? 'Эрэгтэй' : item.gender === 'female' ? 'Эмэгтэй' : ''} />
        <Fact label="Утас" value={item.phone} />
      </View>
      <AppText size={13} weight="900" tone="secondary">МАШИН</AppText>
      <View style={styles.facts}>
        <Fact label="Марк, загвар, өнгө" value={item.vehicleModel} />
        <Fact label="Он" value={item.vehicleYear ? String(item.vehicleYear) : ''} />
        <Fact label="Суудал" value={item.seats ? `${item.seats} зорчигч` : ''} />
        <Fact label="Улсын дугаар" value={item.vehiclePlate} />
      </View>
      <AppText size={13} weight="900" tone="secondary">БАРИМТ</AppText>
      <View style={styles.facts}>
        <Fact label="Үнэмлэхийн дугаар" value={item.licenseNumber} />
        <Fact label="Үнэмлэх дуусах" value={item.licenseExpiresAt} />
        <Fact label="Даатгал дуусах" value={item.insuranceExpiresAt} />
      </View>
      <AppText size={13} tone="secondary">Нэр, царай, улсын дугаар, хугацаа нь зургууд дээрхтэй таарч байгааг шалгана уу.</AppText>

      {documents.isPending ? <LoadingState label="Зураг нээж байна…" /> : null}
      {documents.isError ? <ErrorState title="Зураг нээж чадсангүй" description={documents.error.message} actionLabel="Дахин оролдох" onAction={() => void documents.refetch()} /> : null}
      {documents.data ? (
        <View style={styles.photos}>
          {documentKinds.map((kind) => (
            <View key={kind} style={styles.photo}>
              <AppText size={13} weight="800">{documentText[kind].title}</AppText>
              {documents.data[kind]
                ? <Image source={{ uri: documents.data[kind] }} contentFit="contain" accessibilityLabel={`${fullName(item)}: ${documentText[kind].title}`} style={styles.image} />
                : <View style={[styles.image, styles.empty]}><AppText size={13} tone="secondary">Зураг алга</AppText></View>}
            </View>
          ))}
        </View>
      ) : null}

      {problem ? <FormMessage tone="error" message={problem} /> : null}
      <AppButton title="Зөвшөөрөх" loading={review.isPending && review.variables.approve} disabled={!complete || review.isPending} onPress={() => void decide(true)} />
      <AppInput label="Буцаах шалтгаан (жолоочид харагдана)" value={reason} onChangeText={setReason} placeholder="Жишээ: Үнэмлэхийн зураг бүдэг байна" maxLength={200} multiline />
      <AppButton title="Буцаах" variant="danger" loading={review.isPending && !review.variables.approve} disabled={review.isPending} onPress={() => void decide(false)} />
    </View>
  );
}

const styles = StyleSheet.create({
  grow: { flex: 1 },
  pressed: { opacity: 0.75 },
  list: { gap: spacing.sm },
  stats: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: spacing.md, marginBottom: spacing.lg },
  stat: { minWidth: 140, flexGrow: 1, padding: spacing.lg, borderRadius: radii.lg, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  refresh: { minWidth: 140 },
  columns: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.lg },
  side: { width: 340 },
  main: { flex: 1 },
  row: { minHeight: 72, flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.md, borderRadius: radii.lg, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  rowActive: { borderColor: colors.primary, backgroundColor: colors.mint },
  avatar: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surfaceMuted },
  detail: { gap: spacing.md, padding: spacing.lg, borderRadius: radii.lg, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  detailHead: { flexDirection: 'row', alignItems: 'center', gap: spacing.lg },
  face: { width: 72, height: 72, borderRadius: 36, backgroundColor: colors.surfaceMuted },
  empty: { alignItems: 'center', justifyContent: 'center' },
  facts: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  fact: { minWidth: 150, flexGrow: 1, flexBasis: 150, gap: 2, padding: spacing.md, borderRadius: radii.md, backgroundColor: colors.background },
  photos: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md },
  photo: { minWidth: 240, flexGrow: 1, flexBasis: 240, gap: spacing.xs },
  image: { width: '100%', height: 240, borderRadius: radii.md, backgroundColor: colors.surfaceMuted },
});
