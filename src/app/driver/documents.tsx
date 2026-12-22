import { Image } from 'expo-image';
import { Redirect, router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { FormMessage } from '@/components/auth/AuthShell';
import { PhotoSlot, StepProgress } from '@/components/driver/OnboardingParts';
import { AppButton } from '@/components/ui/AppButton';
import { AppIcon } from '@/components/ui/AppIcon';
import { AppInput } from '@/components/ui/AppInput';
import { AppText } from '@/components/ui/AppText';
import { ScreenContainer } from '@/components/ui/ScreenContainer';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { ErrorState, LoadingState } from '@/components/ui/StateView';
import { useAuthStore } from '@/features/auth/store';
import { useDemoStore } from '@/features/demo/store';
import { pickPhoto } from '@/features/driver/pick-photo';
import type { DriverProfile } from '@/features/driver/registration';
import { useDriverAccess } from '@/features/driver/use-driver-access';
import { useDriverDocuments, useSendDocuments } from '@/features/driver/use-driver-verification';
import {
  documentKinds, documentText, paperDocumentKinds, reviewText, validateSubmission, type DocumentKind, type SubmissionErrors,
} from '@/features/driver/verification';
import { plainError } from '@/features/ui/errors';
import { finishFlow } from '@/features/ui/navigation';
import { colors, radii, spacing } from '@/theme/tokens';

const errorText = (error: unknown) => plainError(error instanceof Error ? error.message : null);

/** Step 3 of the driver sign-up (papers), then the status while an admin decides. */
export default function DriverDocumentsScreen() {
  const access = useDriverAccess();
  if (access.mode === 'demo' || access.status === 'none') return <Redirect href="/driver/onboarding" />;
  const status = access.profile?.reviewStatus;
  const waiting = status === 'submitted';
  return (
    <ScreenContainer bottomInset={false}>
      <ScreenHeader eyebrow="Жолооч" title={waiting ? 'Баримт шалгагдаж байна' : status === 'approved' ? 'Миний баримт' : 'Баримт бичиг'} back backFallback="/driver" />
      {access.status === 'loading' ? <LoadingState label="Бүртгэл шалгаж байна…" /> : null}
      {access.status === 'error' ? <ErrorState title="Бүртгэл уншиж чадсангүй" description={access.errorMessage ?? ''} actionLabel="Дахин оролдох" onAction={access.retry} /> : null}
      {access.profile
        ? waiting ? <Waiting onRefresh={access.retry} />
          : status === 'approved' ? <ApprovedPapers profile={access.profile} />
            : <Papers profile={access.profile} />
        : null}
    </ScreenContainer>
  );
}

function Waiting({ onRefresh }: { onRefresh: () => void }) {
  const setRole = useDemoStore((state) => state.setRole);
  return (
    <View style={styles.waiting}>
      <View style={styles.hourglass}><AppIcon name="hourglass" size={44} color={colors.brown} /></View>
      <AppText size={22} weight="900" style={styles.center} accessibilityRole="header">Баримт шалгагдаж байна</AppText>
      <AppText tone="secondary" style={styles.center}>
        Таны мэдээлэл болон зургийг админ шалгаж байна. Ихэвчлэн 1 ажлын өдөр болдог. Хариуг мэдэгдлээр илгээнэ.
      </AppText>
      <View style={styles.waitingActions}>
        <AppButton title="Шинэчлэх" onPress={onRefresh} />
        <AppButton title="Мэдээлэл засах" variant="secondary" onPress={() => router.push('/driver/onboarding')} />
        <AppButton title="Гарах · Зорчигч руу" variant="ghost" onPress={() => { setRole('passenger'); finishFlow('/'); }} />
      </View>
    </View>
  );
}

/** What the admin approved, read-only. A new car goes through "Машин солих" and a new check. */
function ApprovedPapers({ profile }: { profile: DriverProfile }) {
  const userId = useAuthStore((state) => state.session?.user.id ?? null);
  const documents = useDriverDocuments(userId);
  return (
    <View style={styles.body}>
      <View accessibilityLiveRegion="polite" style={[styles.status, styles.statusGood, styles.statusRow]}>
        <AppIcon name="shield" size={24} color={colors.primary} />
        <View style={styles.grow}>
          <AppText size={16} weight="900">{reviewText.approved.label}</AppText>
          <AppText size={13} tone="secondary">Таны баримтыг админ шалгаж зөвшөөрсөн. Машинаа солибол шинээр шалгуулна.</AppText>
        </View>
      </View>
      <View style={styles.facts}>
        <Fact label="Үнэмлэхийн дугаар" value={profile.licenseNumber ?? '—'} />
        <Fact label="Үнэмлэх дуусах" value={profile.licenseExpiresAt ?? '—'} />
        <Fact label="Даатгал дуусах" value={profile.insuranceExpiresAt ?? '—'} last />
      </View>
      {documents.isPending ? <LoadingState label="Зураг нээж байна…" /> : null}
      {documents.isError ? <ErrorState title="Зураг нээж чадсангүй" description={documents.error.message} actionLabel="Дахин оролдох" onAction={() => void documents.refetch()} /> : null}
      {documents.data ? documentKinds.map((kind) => (
        <View key={kind} style={styles.viewCard}>
          <AppText weight="800">{documentText[kind].title}</AppText>
          {documents.data[kind]
            ? <Image source={{ uri: documents.data[kind] }} contentFit="contain" accessibilityLabel={documentText[kind].title} style={styles.viewImage} />
            : <View style={[styles.viewImage, styles.viewEmpty]}><AppText size={13} tone="secondary">Хугацаа дууссан тул зураг устгагдсан</AppText></View>}
        </View>
      )) : null}
      <AppButton title="Машин солих" variant="secondary" onPress={() => router.push({ pathname: '/driver/onboarding', params: { section: 'car' } })} />
      <AppButton title="Жолоочийн нүүр рүү" variant="ghost" onPress={() => router.replace('/driver')} />
    </View>
  );
}

function Fact({ label, value, last = false }: { label: string; value: string; last?: boolean }) {
  return (
    <View style={[styles.factRow, last && styles.factLast]}>
      <AppText size={13} tone="secondary" style={styles.grow}>{label}</AppText>
      <AppText weight="800">{value}</AppText>
    </View>
  );
}

function Papers({ profile }: { profile: DriverProfile }) {
  const userId = useAuthStore((state) => state.session?.user.id ?? null);
  const documents = useDriverDocuments(userId);
  const { upload, submit } = useSendDocuments(userId);
  const [licenseNumber, setLicenseNumber] = useState(profile.licenseNumber ?? '');
  const [licenseExpiresAt, setLicenseExpiresAt] = useState(profile.licenseExpiresAt ?? '');
  const [insuranceExpiresAt, setInsuranceExpiresAt] = useState(profile.insuranceExpiresAt ?? '');
  const [consent, setConsent] = useState(false);
  const [errors, setErrors] = useState<SubmissionErrors>({});
  const [problem, setProblem] = useState<string | null>(null);

  const status = profile.reviewStatus;
  const approved = status === 'approved';
  const text = reviewText[status];

  async function add(kind: DocumentKind, source: 'camera' | 'library') {
    if (upload.isPending) return;
    setProblem(null);
    try {
      const picked = await pickPhoto(source);
      if (!picked.ok) {
        if (picked.message) setProblem(picked.message);
        return;
      }
      await upload.mutateAsync({ kind, photo: picked.photo });
      setErrors((previous) => ({ ...previous, documents: undefined }));
    } catch (error) {
      setProblem(errorText(error));
    }
  }

  async function send() {
    setProblem(null);
    const uploaded = documentKinds.filter((kind) => documents.data?.[kind]);
    const result = validateSubmission({ licenseNumber, licenseExpiresAt, insuranceExpiresAt, consent, uploaded });
    setErrors(result.ok ? {} : result.errors);
    if (!result.ok) return;
    try {
      await submit.mutateAsync(result.value);
    } catch (error) {
      setProblem(errorText(error));
    }
  }

  return (
    <View style={styles.body}>
      {approved ? null : <StepProgress step={3} total={3} title="Баримт бичиг" />}
      <View accessibilityLiveRegion="polite" style={[styles.status, approved && styles.statusGood, status === 'rejected' && styles.statusBad]}>
        <AppText size={16} weight="900">{text.label}</AppText>
        <AppText size={13} tone="secondary">{text.detail}</AppText>
        {status === 'rejected' && profile.rejectReason ? <AppText size={14} weight="700">Шалтгаан: {profile.rejectReason}</AppText> : null}
      </View>
      {problem ? <FormMessage tone="error" message={problem} /> : null}
      {documents.isPending ? <LoadingState label="Баримт уншиж байна…" /> : null}
      {documents.isError ? <ErrorState title="Баримт уншиж чадсангүй" description={documents.error.message} actionLabel="Дахин оролдох" onAction={() => void documents.refetch()} /> : null}
      {documents.data ? paperDocumentKinds.map((kind) => (
        <PhotoSlot
          key={kind}
          label={documentText[kind].title}
          hint={documentText[kind].hint}
          uri={documents.data[kind] ?? null}
          icon={kind === 'license' ? 'idCard' : 'document'}
          busy={upload.isPending && upload.variables.kind === kind}
          allowLibrary
          onCamera={() => void add(kind, 'camera')}
          onLibrary={() => void add(kind, 'library')}
        />
      )) : null}
      {errors.documents ? <FormMessage tone="error" message={errors.documents} /> : null}

      {approved ? (
        <AppButton title="Мэдээлэл засах" variant="secondary" onPress={() => router.push('/driver/onboarding')} />
      ) : (
        <>
          <AppInput label="Жолооны үнэмлэхийн дугаар" value={licenseNumber} onChangeText={(value) => { setLicenseNumber(value); setErrors((previous) => ({ ...previous, licenseNumber: undefined })); }} placeholder="Үнэмлэх дээрх дугаар" autoCapitalize="characters" autoCorrect={false} maxLength={24} error={errors.licenseNumber} />
          <AppInput label="Жолооны үнэмлэхийн дуусах огноо" value={licenseExpiresAt} onChangeText={setLicenseExpiresAt} placeholder="2028-05-31" keyboardType="numbers-and-punctuation" maxLength={10} error={errors.licenseExpiresAt} />
          <AppInput label="Даатгалын дуусах огноо" value={insuranceExpiresAt} onChangeText={setInsuranceExpiresAt} placeholder="2027-05-31" keyboardType="numbers-and-punctuation" maxLength={10} error={errors.insuranceExpiresAt} />
          <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: consent }} accessibilityLabel="Баримтаа шалгуулахыг зөвшөөрч байна" onPress={() => { setConsent((value) => !value); setErrors((previous) => ({ ...previous, consent: undefined })); }} style={styles.consent}>
            <View style={[styles.box, consent && styles.boxOn]}>{consent ? <AppIcon name="check" size={16} color={colors.surface} /> : null}</View>
            <AppText size={13} style={styles.grow}>
              Замдаагийн админ эдгээр зургийг зөвхөн намайг жолооч мөн эсэхийг шалгахад ашиглахыг зөвшөөрч байна. Баримтын зургийг шийдвэр гарснаас 30 хоногийн дараа устгах бөгөөд царайны зургийг жолоочоор ажиллах хугацаанд хадгалж, захиалга нь батлагдсан зорчигчид харуулна.
            </AppText>
          </Pressable>
          {errors.consent ? <FormMessage tone="error" message={errors.consent} /> : null}
          <AppButton title="Илгээх" loading={submit.isPending} disabled={upload.isPending || !documents.data} onPress={() => void send()} />
        </>
      )}
      <AppButton title="Жолоочийн нүүр рүү" variant="ghost" onPress={() => router.replace('/driver')} />
    </View>
  );
}

const styles = StyleSheet.create({
  body: { gap: spacing.md },
  grow: { flex: 1 },
  center: { textAlign: 'center' },
  status: { gap: spacing.xs, padding: spacing.lg, borderRadius: radii.lg, backgroundColor: colors.warningSoft },
  statusGood: { backgroundColor: colors.mint },
  statusBad: { backgroundColor: colors.dangerSoft },
  consent: { minHeight: 44, flexDirection: 'row', alignItems: 'flex-start', gap: spacing.md, paddingVertical: spacing.sm },
  box: { width: 26, height: 26, borderRadius: radii.sm, borderWidth: 2, borderColor: colors.controlLine, alignItems: 'center', justifyContent: 'center' },
  boxOn: { backgroundColor: colors.primary, borderColor: colors.primary },
  statusRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  facts: { paddingHorizontal: spacing.lg, borderRadius: radii.lg, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  factRow: { minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: spacing.md, borderBottomWidth: 1, borderBottomColor: colors.border },
  factLast: { borderBottomWidth: 0 },
  viewCard: { gap: spacing.sm, padding: spacing.lg, borderRadius: radii.lg, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  viewImage: { width: '100%', height: 220, borderRadius: radii.md, backgroundColor: colors.surfaceMuted },
  viewEmpty: { alignItems: 'center', justifyContent: 'center' },
  waiting: { alignItems: 'center', gap: spacing.lg, paddingVertical: spacing.xxl },
  hourglass: { width: 96, height: 96, borderRadius: 48, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.accentSoft },
  waitingActions: { alignSelf: 'stretch', gap: spacing.sm, marginTop: spacing.md },
});
