import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppButton } from '@/components/ui/AppButton';
import { AppText } from '@/components/ui/AppText';
import { ScreenContainer } from '@/components/ui/ScreenContainer';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { FormMessage } from '@/components/auth/AuthShell';
import { AppInput } from '@/components/ui/AppInput';
import { ErrorState, LoadingState } from '@/components/ui/StateView';
import { approveCurrentDriver } from '@/features/demo/driver-approval';
import { demoVerificationSteps } from '@/features/demo/fixtures';
import { useDemoStore } from '@/features/demo/store';
import { MAX_SEATS, validateDriverRegistration, type DriverProfile, type DriverRegistrationErrors } from '@/features/driver/registration';
import { useDriverAccess, useSaveDriverProfile } from '@/features/driver/use-driver-access';
import { useProfile } from '@/features/profile/use-profile';
import { finishFlow, goBack } from '@/features/ui/navigation';
import { colors, radii, spacing } from '@/theme/tokens';
import { AppIcon } from '@/components/ui/AppIcon';

function DemoChecklist() {
  const [step, setStep] = useState(0);
  const setRole = useDemoStore((state) => state.setRole);
  const item = demoVerificationSteps[step];
  const lastStep = step === demoVerificationSteps.length - 1;

  function next() {
    if (lastStep) {
      approveCurrentDriver();
      setRole('driver');
      router.replace('/driver');
      return;
    }
    setStep((value) => value + 1);
  }

  // Back steps through the checklist first, then leaves driver mode.
  function back() {
    if (step > 0) {
      setStep((value) => value - 1);
      return;
    }
    setRole('passenger');
    goBack('/');
  }

  return (
    <View style={styles.page}>
      <ScreenContainer bottomInset={false}>
        <ScreenHeader eyebrow="Жолооч болох" title="Демо баталгаажуулалт" back onBack={back} />
        <View style={styles.notice}>
          <AppText weight="900">Бодит мэдээлэл бүү оруулаарай</AppText>
          <AppText size={12} tone="secondary">Энэ MVP нь зөвхөн синтетик демо баримт ашиглана.</AppText>
        </View>
        <View style={styles.progress}>
          {demoVerificationSteps.map((verification, index) => <View key={verification.id} style={[styles.progressItem, index <= step && styles.progressActive]} />)}
        </View>
        <AppText size={12} tone="secondary">Алхам {step + 1} / {demoVerificationSteps.length}</AppText>
        <View style={styles.card}>
          <View style={styles.document}><AppIcon name="document" size={40} color={colors.primary} /><AppText size={11} tone="secondary">ДЕМО БАРИМТ</AppText></View>
          <AppText size={21} weight="900">{item.title}</AppText>
          <AppText tone="secondary" style={styles.center}>{item.description}</AppText>
          <View style={styles.checkRow}><View style={styles.check}><AppIcon name="check" size={13} color={colors.surface} /></View><AppText size={12}>Демо баримт бэлэн</AppText></View>
        </View>
        <AppButton title={lastStep ? 'Демо зөвшөөрөл авах' : 'Баталгаажуулаад үргэлжлүүлэх'} onPress={next} />
        {step > 0 ? <AppButton title="Өмнөх алхам" variant="ghost" onPress={() => setStep((value) => value - 1)} /> : null}
        <AppButton title="Дараа нь · Зорчигч руу буцах" variant="ghost" onPress={() => { setRole('passenger'); finishFlow('/'); }} />
      </ScreenContainer>
    </View>
  );
}

/**
 * Gate in front of the driver section. A signed-in user registers their car here
 * (saved to driver_kyc); guest demo mode keeps the synthetic checklist.
 */
export default function DriverOnboardingScreen() {
  const access = useDriverAccess();
  const { profile, isLoading } = useProfile();
  const setRole = useDemoStore((state) => state.setRole);

  if (access.mode === 'demo') return <DemoChecklist />;

  function leave() {
    setRole('passenger');
    goBack('/');
  }

  if (access.status === 'loading' || isLoading) {
    return (
      <ScreenContainer bottomInset={false}>
        <ScreenHeader eyebrow="Жолооч болох" title="Жолоочийн бүртгэл" back onBack={leave} />
        <LoadingState label="Бүртгэл шалгаж байна…" />
      </ScreenContainer>
    );
  }
  if (access.status === 'error') {
    return (
      <ScreenContainer bottomInset={false}>
        <ScreenHeader eyebrow="Жолооч болох" title="Жолоочийн бүртгэл" back onBack={leave} />
        <ErrorState title="Жолоочийн мэдээлэл уншиж чадсангүй" description={access.errorMessage ?? ''} actionLabel="Дахин оролдох" onAction={access.retry} />
      </ScreenContainer>
    );
  }
  return (
    <DriverRegistrationForm
      key={`${profile.id}:${access.profile?.vehiclePlate ?? ''}`}
      fullName={profile.fullName}
      phone={profile.phone}
      existing={access.status === 'registered' ? access.profile : null}
      onLeave={leave}
    />
  );
}

function DriverRegistrationForm({ fullName: initialName, phone: initialPhone, existing, onLeave }: { fullName: string; phone: string; existing: DriverProfile | null; onLeave: () => void }) {
  const { save, saving } = useSaveDriverProfile();
  const setRole = useDemoStore((state) => state.setRole);
  const [fullName, setFullName] = useState(initialName);
  const [phone, setPhone] = useState(initialPhone);
  const [vehicleModel, setVehicleModel] = useState(existing?.vehicleModel ?? '');
  const [vehiclePlate, setVehiclePlate] = useState(existing?.vehiclePlate ?? '');
  const [seats, setSeats] = useState(existing?.seats ? String(existing.seats) : '');
  const [errors, setErrors] = useState<DriverRegistrationErrors>({});
  const [saveError, setSaveError] = useState<string | null>(null);
  const clear = (field: keyof DriverRegistrationErrors) => setErrors((prev) => ({ ...prev, [field]: undefined }));

  async function submit() {
    setSaveError(null);
    const result = validateDriverRegistration({ fullName, phone, vehicleModel, vehiclePlate, seats });
    if (!result.ok) {
      setErrors(result.errors);
      return;
    }
    const response = await save(result.value);
    if (!response.ok) {
      setSaveError(response.message);
      return;
    }
    setRole('driver');
    router.replace('/driver/documents');
  }

  return (
    <View style={styles.page}>
      <ScreenContainer bottomInset={false}>
        <ScreenHeader eyebrow="Жолооч болох" title={existing ? 'Машины мэдээлэл' : 'Жолоочийн бүртгэл'} back onBack={onLeave} />
        <View style={styles.notice}>
          <AppText weight="900">{existing ? 'Мэдээллээ шинэчлэх' : 'Жолоочийн хэсэг рүү орохын өмнө'}</AppText>
          <AppText size={12} tone="secondary">{existing?.verified ? 'Нэр, машин эсвэл улсын дугаараа солибол баталгаажуулалт цуцлагдаж, баримтаа дахин илгээнэ.' : 'Нэр, утас, машины мэдээллээ оруулна уу. Дараагийн алхамд баримтын зургаа оруулна.'}</AppText>
        </View>
        <View style={styles.form}>
          {saveError ? <FormMessage tone="error" message={saveError} /> : null}
          <AppInput label="Овог нэр" value={fullName} onChangeText={(value) => { setFullName(value); clear('fullName'); }} autoCapitalize="words" maxLength={40} error={errors.fullName} />
          <AppInput label="Утасны дугаар" value={phone} onChangeText={(value) => { setPhone(value); clear('phone'); }} placeholder="8 оронтой дугаар" keyboardType="phone-pad" maxLength={13} error={errors.phone} />
          <AppInput label="Машины марк, загвар" value={vehicleModel} onChangeText={(value) => { setVehicleModel(value); clear('vehicleModel'); }} placeholder="Марк, загвар, өнгө" maxLength={60} error={errors.vehicleModel} />
          <AppInput label="Улсын дугаар" value={vehiclePlate} onChangeText={(value) => { setVehiclePlate(value); clear('vehiclePlate'); }} placeholder="Дугаараа оруулна уу" autoCapitalize="characters" maxLength={10} error={errors.vehiclePlate} />
          <AppInput label={`Зорчигчийн суудал (1–${MAX_SEATS})`} value={seats} onChangeText={(value) => { setSeats(value); clear('seats'); }} placeholder="Тоо" keyboardType="number-pad" maxLength={1} error={errors.seats} />
        </View>
        <AppButton title={existing ? 'Хадгалах' : 'Бүртгүүлээд жолооч болох'} onPress={() => void submit()} loading={saving} />
        <AppButton title="Дараа нь · Зорчигч руу буцах" variant="ghost" onPress={() => { setRole('passenger'); finishFlow('/'); }} />
      </ScreenContainer>
    </View>
  );
}

const styles = StyleSheet.create({
  form: { gap: spacing.md, marginVertical: spacing.lg },
  page: { flex: 1, backgroundColor: colors.background },
  notice: { backgroundColor: colors.warningSoft, borderRadius: radii.lg, padding: spacing.md, gap: spacing.xs },
  progress: { flexDirection: 'row', gap: spacing.xs, marginVertical: spacing.lg },
  progressItem: { flex: 1, height: 6, borderRadius: 3, backgroundColor: colors.border },
  progressActive: { backgroundColor: colors.primary },
  card: { alignItems: 'center', gap: spacing.md, backgroundColor: colors.surface, borderRadius: radii.xl, padding: spacing.xl, marginVertical: spacing.md, borderWidth: 1, borderColor: colors.border },
  document: { width: 150, height: 112, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.mint, borderRadius: radii.lg, borderWidth: 1, borderStyle: 'dashed', borderColor: colors.primary },
  center: { textAlign: 'center' },
  checkRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  check: { width: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.primary },
});
