import { Image } from 'expo-image';
import { Redirect, router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { FormMessage } from '@/components/auth/AuthShell';
import { AppButton } from '@/components/ui/AppButton';
import { AppIcon } from '@/components/ui/AppIcon';
import { AppInput } from '@/components/ui/AppInput';
import { AppText } from '@/components/ui/AppText';
import { ScreenContainer } from '@/components/ui/ScreenContainer';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { ErrorState, LoadingState } from '@/components/ui/StateView';
import { useAuthStore } from '@/features/auth/store';
import { pickPhoto } from '@/features/driver/pick-photo';
import type { DriverProfile } from '@/features/driver/registration';
import { useDriverAccess } from '@/features/driver/use-driver-access';
import { useDriverDocuments, useSendDocuments } from '@/features/driver/use-driver-verification';
import { documentKinds, documentText, reviewText, validateSubmission, type DocumentKind, type SubmissionErrors } from '@/features/driver/verification';
import { confirmAction } from '@/features/ui/dialogs';
import { plainError } from '@/features/ui/errors';
import { colors, radii, spacing } from '@/theme/tokens';

const errorText = (error: unknown) => plainError(error instanceof Error ? error.message : null);

export default function DriverDocumentsScreen() {
  const access = useDriverAccess();
  if (access.mode === 'demo' || access.status === 'none') return <Redirect href="/driver/onboarding" />;
  return (
    <ScreenContainer bottomInset={false}>
      <ScreenHeader eyebrow="Жолооч" title="Баримт баталгаажуулах" back backFallback="/driver" />
      {access.status === 'loading' ? <LoadingState label="Бүртгэл шалгаж байна…" /> : null}
      {access.status === 'error' ? <ErrorState title="Бүртгэл уншиж чадсангүй" description={access.errorMessage ?? ''} actionLabel="Дахин оролдох" onAction={access.retry} /> : null}
      {access.profile ? <Documents profile={access.profile} /> : null}
    </ScreenContainer>
  );
}

function Documents({ profile }: { profile: DriverProfile }) {
  const userId = useAuthStore((state) => state.session?.user.id ?? null);
  const documents = useDriverDocuments(userId);
  const { upload, submit } = useSendDocuments(userId);
  const [licenseExpiresAt, setLicenseExpiresAt] = useState(profile.licenseExpiresAt ?? '');
  const [insuranceExpiresAt, setInsuranceExpiresAt] = useState(profile.insuranceExpiresAt ?? '');
  const [consent, setConsent] = useState(false);
  const [errors, setErrors] = useState<SubmissionErrors>({});
  const [problem, setProblem] = useState<string | null>(null);

  const status = profile.reviewStatus;
  const editable = status !== 'submitted' && status !== 'approved';
  const text = reviewText[status];

  async function add(kind: DocumentKind, source: 'camera' | 'library') {
    if (upload.isPending) return;
    if (!editable && !(await confirmAction('Зургаа солих уу?', 'Солисны дараа баримтаа дахин илгээж, шалгуулах хүртэл чиглэл нийтлэх боломжгүй.', 'Солих'))) return;
    setProblem(null);
    try {
      const picked = await pickPhoto(source, kind === 'face' ? 'front' : 'back');
      if (!picked.ok) {
        setProblem(picked.message);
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
    const result = validateSubmission({ licenseExpiresAt, insuranceExpiresAt, consent, uploaded });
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
      <View accessibilityLiveRegion="polite" style={[styles.status, status === 'approved' && styles.statusGood, status === 'rejected' && styles.statusBad]}>
        <AppText size={16} weight="900">{text.label}</AppText>
        <AppText size={13} tone="secondary">{text.detail}</AppText>
        {status === 'rejected' && profile.rejectReason ? <AppText size={14} weight="700">Шалтгаан: {profile.rejectReason}</AppText> : null}
      </View>
      {problem ? <FormMessage tone="error" message={problem} /> : null}

      {documents.isPending ? <LoadingState label="Баримт уншиж байна…" /> : null}
      {documents.isError ? <ErrorState title="Баримт уншиж чадсангүй" description={documents.error.message} actionLabel="Дахин оролдох" onAction={() => void documents.refetch()} /> : null}
      {documents.data ? documentKinds.map((kind) => {
        const uri = documents.data[kind];
        const busy = upload.isPending && upload.variables.kind === kind;
        return (
          <View key={kind} style={styles.card}>
            <View style={styles.row}>
              {uri
                ? <Image source={{ uri }} contentFit="cover" accessibilityLabel={`${documentText[kind].title}, оруулсан зураг`} style={styles.thumb} />
                : <View style={[styles.thumb, styles.empty]}><AppIcon name={kind === 'face' ? 'person' : 'document'} size={26} color={colors.textSecondary} /></View>}
              <View style={styles.grow}>
                <AppText weight="800">{documentText[kind].title}</AppText>
                <AppText size={12} tone="secondary">{documentText[kind].hint}</AppText>
              </View>
            </View>
            <View style={styles.row}>
              <AppButton style={styles.grow} variant="secondary" title={uri ? 'Дахин авах' : 'Зураг авах'} accessibilityLabel={`${documentText[kind].title}: зураг авах`} loading={busy} disabled={upload.isPending} onPress={() => void add(kind, 'camera')} />
              {/* The face must be taken now, not picked from old pictures. */}
              {kind === 'face' ? null : <AppButton style={styles.grow} variant="secondary" title="Сангаас" accessibilityLabel={`${documentText[kind].title}: зургийн сангаас сонгох`} disabled={upload.isPending} onPress={() => void add(kind, 'library')} />}
            </View>
          </View>
        );
      }) : null}
      {errors.documents ? <FormMessage tone="error" message={errors.documents} /> : null}

      {editable ? (
        <>
          <AppInput label="Жолооны үнэмлэхийн дуусах огноо" value={licenseExpiresAt} onChangeText={setLicenseExpiresAt} placeholder="2028-05-31" keyboardType="numbers-and-punctuation" maxLength={10} error={errors.licenseExpiresAt} />
          <AppInput label="Даатгалын дуусах огноо" value={insuranceExpiresAt} onChangeText={setInsuranceExpiresAt} placeholder="2027-05-31" keyboardType="numbers-and-punctuation" maxLength={10} error={errors.insuranceExpiresAt} />
          <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: consent }} accessibilityLabel="Баримтаа шалгуулахыг зөвшөөрч байна" onPress={() => { setConsent((value) => !value); setErrors((previous) => ({ ...previous, consent: undefined })); }} style={styles.consent}>
            <View style={[styles.box, consent && styles.boxOn]}>{consent ? <AppIcon name="check" size={16} color={colors.surface} /> : null}</View>
            <AppText size={13} style={styles.grow}>
              Замдаагийн админ эдгээр зургийг зөвхөн намайг жолооч мөн эсэхийг шалгахад ашиглахыг зөвшөөрч байна. Баримтын зургийг шийдвэр гарснаас 30 хоногийн дараа устгах бөгөөд царайны зургийг жолоочоор ажиллах хугацаанд хадгалж, захиалга нь батлагдсан зорчигчид харуулна.
            </AppText>
          </Pressable>
          {errors.consent ? <FormMessage tone="error" message={errors.consent} /> : null}
          <AppButton title="Шалгуулахаар илгээх" loading={submit.isPending} disabled={upload.isPending || !documents.data} onPress={() => void send()} />
        </>
      ) : null}
      <AppButton title="Жолоочийн нүүр рүү" variant="ghost" onPress={() => router.replace('/driver')} />
    </View>
  );
}

const styles = StyleSheet.create({
  body: { gap: spacing.md },
  grow: { flex: 1 },
  status: { gap: spacing.xs, padding: spacing.lg, borderRadius: radii.lg, backgroundColor: colors.warningSoft },
  statusGood: { backgroundColor: colors.mint },
  statusBad: { backgroundColor: colors.dangerSoft },
  card: { gap: spacing.md, padding: spacing.lg, borderRadius: radii.lg, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  thumb: { width: 72, height: 72, borderRadius: radii.md, backgroundColor: colors.surfaceMuted },
  empty: { alignItems: 'center', justifyContent: 'center' },
  consent: { minHeight: 44, flexDirection: 'row', alignItems: 'flex-start', gap: spacing.md, paddingVertical: spacing.sm },
  box: { width: 26, height: 26, borderRadius: radii.sm, borderWidth: 2, borderColor: colors.controlLine, alignItems: 'center', justifyContent: 'center' },
  boxOn: { backgroundColor: colors.primary, borderColor: colors.primary },
});
