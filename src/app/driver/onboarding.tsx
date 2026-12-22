import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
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
import { ChoiceRow, ColorSwatches, FieldError, FieldLabel, PhotoSlot, PlateInput, StepProgress } from '@/components/driver/OnboardingParts';
import { SelectField } from '@/components/ui/SelectField';
import { useAuthStore } from '@/features/auth/store';
import type { DocumentPhoto } from '@/features/database/driver-verification-repository';
import { pickPhoto } from '@/features/driver/pick-photo';
import {
  MAX_SEATS, MIN_DRIVER_AGE, formatPlateInput, validateDriverPerson, validateDriverVehicle,
  type DriverPersonErrors, type DriverProfile, type DriverVehicleErrors,
} from '@/features/driver/registration';
import { useDriverAccess, useSaveDriverProfile } from '@/features/driver/use-driver-access';
import { useDriverDocuments, useSendDocuments } from '@/features/driver/use-driver-verification';
import { reviewText } from '@/features/driver/verification';
import {
  OTHER_VEHICLE, colorSwatches, composeVehicleModel, findMake, parseVehicleModel, seatLimit, vehicleColors, vehicleMakes, vehicleYears, type VehicleColor,
} from '@/features/driver/vehicles';
import { confirmAction } from '@/features/ui/dialogs';
import { plainError } from '@/features/ui/errors';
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
 * Gate in front of the driver section. A signed-in user goes through the
 * three-step sign-up (saved to driver_kyc); guest demo mode keeps the synthetic checklist.
 */
export default function DriverOnboardingScreen() {
  const access = useDriverAccess();
  const { profile, isLoading } = useProfile();
  // ?section=car: "Машины мэдээлэл" in the profile edits only the car.
  const { section } = useLocalSearchParams<{ section?: string }>();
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
    <DriverWizard
      key={`${profile.id}:${access.profile?.vehiclePlate ?? ''}`}
      phone={profile.phone}
      gender={profile.gender === 'unspecified' ? null : profile.gender}
      existing={access.status === 'registered' ? access.profile : null}
      carOnly={section === 'car' && access.status === 'registered'}
      onLeave={leave}
    />
  );
}

type LocalPhoto = { photo: DocumentPhoto; uri: string };

/**
 * Steps 1 and 2 of 3: who the driver is and which car. Nothing is saved until
 * step 2, so a half-filled form never reaches the database. Step 3 (papers)
 * is /driver/documents.
 */
function DriverWizard({ phone: initialPhone, gender: initialGender, existing, carOnly, onLeave }: {
  phone: string;
  gender: 'female' | 'male' | null;
  existing: DriverProfile | null;
  carOnly: boolean;
  onLeave: () => void;
}) {
  const userId = useAuthStore((state) => state.session?.user.id ?? null);
  const documents = useDriverDocuments(userId);
  const { upload } = useSendDocuments(userId);
  const { save, saving } = useSaveDriverProfile();
  const setRole = useDemoStore((state) => state.setRole);
  const savedCar = parseVehicleModel(existing?.vehicleModel ?? null);

  const [step, setStep] = useState<1 | 2>(carOnly ? 2 : 1);
  // An approved or waiting driver first sees the car as it was checked; changing it starts a new check.
  const checked = existing?.reviewStatus === 'approved' || existing?.reviewStatus === 'submitted';
  const [changingCar, setChangingCar] = useState(!(carOnly && checked));
  const [lastName, setLastName] = useState(existing?.lastName ?? '');
  const [firstName, setFirstName] = useState(existing?.firstName ?? '');
  const [birth, setBirth] = useState<BirthParts>(() => splitDay(existing?.birthDate ?? null));
  const birthDate = joinDay(birth);
  const [gender, setGender] = useState<'female' | 'male' | null>(initialGender);
  const [phone, setPhone] = useState(initialPhone);
  const [face, setFace] = useState<LocalPhoto | null>(null);
  const [personErrors, setPersonErrors] = useState<DriverPersonErrors>({});

  const [make, setMake] = useState(savedCar?.make ?? '');
  const [model, setModel] = useState(savedCar?.model ?? '');
  const [color, setColor] = useState<VehicleColor | null>(savedCar?.color ?? null);
  const [year, setYear] = useState<number | null>(existing?.vehicleYear ?? null);
  const [seats, setSeats] = useState<number | null>(existing?.seats ?? null);
  const [plate, setPlate] = useState(existing?.vehiclePlate ?? '');
  const [carPhoto, setCarPhoto] = useState<LocalPhoto | null>(null);
  const [vehicleErrors, setVehicleErrors] = useState<DriverVehicleErrors>({});
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const limit = make ? Math.min(MAX_SEATS, seatLimit(make, model)) : 0;
  const carName = make && color ? composeVehicleModel({ make, model, color }) : '';
  // A new car or plate removes the saved car photo on the server, so it must be taken again.
  const sameCar = Boolean(existing && carName === existing.vehicleModel && formatPlateInput(plate) === existing.vehiclePlate);
  const faceUri = face?.uri ?? documents.data?.face ?? null;
  const carUri = carPhoto?.uri ?? (sameCar ? documents.data?.vehicle_photo ?? null : null);

  async function take(kind: 'face' | 'vehicle_photo', source: 'camera' | 'library') {
    setProblem(null);
    const picked = await pickPhoto(source, kind === 'face' ? 'front' : 'back');
    if (!picked.ok) {
      if (picked.message) setProblem(picked.message);
      return;
    }
    if (kind === 'face') {
      setFace({ photo: picked.photo, uri: picked.uri });
      setPersonErrors((previous) => ({ ...previous, face: undefined }));
    } else {
      setCarPhoto({ photo: picked.photo, uri: picked.uri });
      setVehicleErrors((previous) => ({ ...previous, photo: undefined }));
    }
  }

  function next() {
    setProblem(null);
    const result = validateDriverPerson({ lastName, firstName, birthDate, gender, phone });
    const errors: DriverPersonErrors = result.ok ? {} : { ...result.errors };
    if (!faceUri) errors.face = 'Царайныхаа зургийг авна уу.';
    setPersonErrors(errors);
    if (Object.keys(errors).length === 0) setStep(2);
  }

  async function finish() {
    if (busy) return;
    setProblem(null);
    const person = validateDriverPerson({ lastName, firstName, birthDate, gender, phone });
    if (!carOnly && !person.ok) {
      setPersonErrors(person.errors);
      setStep(1);
      return;
    }
    const vehicle = validateDriverVehicle({ make, model, color, year, seats, plate });
    const errors: DriverVehicleErrors = vehicle.ok ? {} : { ...vehicle.errors };
    if (!carUri) errors.photo = 'Машиныхаа зургийг авна уу.';
    setVehicleErrors(errors);
    if (!vehicle.ok || Object.keys(errors).length) return;
    if (checked && !carOnly
      && !(await confirmAction('Мэдээллээ солих уу?', 'Нэр, машин эсвэл зураг өөрчлөгдвөл баримтыг тань дахин шалгах хүртэл чиглэл нийтлэх боломжгүй.', 'Хадгалах'))) return;
    setBusy(true);
    try {
      const saved = await save(carOnly || !person.ok ? { vehicle: vehicle.value, vehicleOnly: true } : { ...person.value, vehicle: vehicle.value });
      if (!saved.ok) {
        setProblem(saved.message);
        return;
      }
      if (face) {
        await upload.mutateAsync({ kind: 'face', photo: face.photo });
        setFace(null);
      }
      const newCarPhoto = Boolean(carPhoto);
      if (carPhoto) {
        await upload.mutateAsync({ kind: 'vehicle_photo', photo: carPhoto.photo });
        setCarPhoto(null);
      }
      setRole('driver');
      // Nothing the admin checked changed: back to the profile. Otherwise on to the papers for the new car.
      if (carOnly && saved.profile.reviewStatus === existing?.reviewStatus && !newCarPhoto) goBack('/profile');
      else router.replace('/driver/documents');
    } catch (error) {
      setProblem(plainError(error instanceof Error ? error.message : null));
    } finally {
      setBusy(false);
    }
  }

  function chooseMake(value: string) {
    setMake(value);
    setModel('');
    setSeats(null);
    setVehicleErrors((previous) => ({ ...previous, make: undefined, model: undefined, seats: undefined }));
  }

  function chooseModel(value: string) {
    setModel(value);
    if (seats && seats > Math.min(MAX_SEATS, seatLimit(make, value))) setSeats(null);
    setVehicleErrors((previous) => ({ ...previous, model: undefined }));
  }

  const makeOptions = vehicleMakes.map((item) => ({ value: item.name, label: item.name }));
  const modelOptions = [...(findMake(make)?.models ?? []).map((item) => ({ value: item.name, label: item.name })), { value: OTHER_VEHICLE, label: OTHER_VEHICLE }];
  const yearOptions = vehicleYears().map((value) => ({ value, label: String(value) }));
  const seatOptions = Array.from({ length: limit }, (_, index) => ({ value: index + 1, label: String(index + 1) }));

  return (
    <View style={styles.page}>
      <ScreenContainer bottomInset={false}>
        <ScreenHeader
          eyebrow="Жолооч болох"
          title={step === 1 ? 'Таны мэдээлэл' : 'Машины мэдээлэл'}
          back
          onBack={step === 2 && !carOnly ? () => setStep(1) : carOnly ? () => goBack('/profile') : onLeave}
        />
        {carOnly ? null : <StepProgress step={step} total={3} title={step === 1 ? 'Таны мэдээлэл' : 'Машины мэдээлэл'} />}
        {existing?.reviewStatus === 'approved' && changingCar ? <FormMessage tone="info" message="Машинаа солибол баталгаажуулалт цуцлагдаж, гэрчилгээ, даатгалаа шинээр оруулна. Админ дахин зөвшөөрсний дараа чиглэл нийтэлнэ." /> : null}
        {problem ? <FormMessage tone="error" message={problem} /> : null}

        {!changingCar && existing ? (
          <CarSummary
            existing={existing}
            photo={documents.data?.vehicle_photo ?? null}
            onChange={async () => {
              if (await confirmAction('Машинаа солих уу?', 'Баталгаажуулалт цуцлагдана. Шинэ машины зураг, гэрчилгээ, даатгалаа оруулж илгээсний дараа админ дахин зөвшөөрнө.', 'Солих')) setChangingCar(true);
            }}
          />
        ) : step === 1 ? (
          <View style={styles.form}>
            <PhotoSlot
              label="Нүүрний зураг"
              hint="Урд камераар, нүүрээ ил гаргаж авна. Захиалга нь батлагдсан зорчигчид харагдана."
              uri={faceUri}
              icon="person"
              round
              allowLibrary={false}
              error={personErrors.face}
              onCamera={() => void take('face', 'camera')}
            />
            <AppInput label="Овог" value={lastName} onChangeText={(value) => { setLastName(value); setPersonErrors((previous) => ({ ...previous, lastName: undefined })); }} placeholder="Жишээ: Мөнх" autoCapitalize="words" maxLength={40} error={personErrors.lastName} />
            <AppInput label="Нэр" value={firstName} onChangeText={(value) => { setFirstName(value); setPersonErrors((previous) => ({ ...previous, firstName: undefined })); }} placeholder="Жишээ: Бат" autoCapitalize="words" maxLength={40} error={personErrors.firstName} />
            <View style={styles.field}>
              <FieldLabel>Төрсөн огноо</FieldLabel>
              <View style={styles.dateRow}>
                {(['year', 'month', 'day'] as const).map((part) => (
                  <View key={part} style={part === 'day' ? styles.grow : styles.dateWide}>
                    <SelectField
                      label={partLabels[part]}
                      value={birth[part]}
                      options={birthOptions(part, birth)}
                      placeholder={partLabels[part]}
                      onChange={(value) => {
                        setBirth((previous) => clampDay({ ...previous, [part]: value }));
                        setPersonErrors((previous) => ({ ...previous, birthDate: undefined }));
                      }}
                    />
                  </View>
                ))}
              </View>
              <FieldError message={personErrors.birthDate} />
            </View>
            <View style={styles.field}>
              <FieldLabel>Хүйс</FieldLabel>
              <ChoiceRow label="Хүйс" value={gender} onChange={(value) => { setGender(value); setPersonErrors((previous) => ({ ...previous, gender: undefined })); }} options={[{ value: 'male', label: 'Эрэгтэй' }, { value: 'female', label: 'Эмэгтэй' }]} />
              <FieldError message={personErrors.gender} />
            </View>
            <AppInput label="Утасны дугаар" value={phone} onChangeText={(value) => { setPhone(value); setPersonErrors((previous) => ({ ...previous, phone: undefined })); }} placeholder="8 оронтой дугаар" keyboardType="phone-pad" maxLength={13} error={personErrors.phone} />
            <AppButton title="Үргэлжлүүлэх" onPress={next} />
          </View>
        ) : (
          <View style={styles.form}>
            <SelectField label="Марк" value={make || null} options={makeOptions} placeholder="Марк сонгох" error={vehicleErrors.make} onChange={chooseMake} />
            {make === OTHER_VEHICLE ? (
              <AppInput label="Машины нэр" value={model} onChangeText={(value) => { setModel(value); setVehicleErrors((previous) => ({ ...previous, model: undefined })); }} placeholder="Жишээ: Ford Focus" maxLength={30} error={vehicleErrors.model} />
            ) : (
              <SelectField label="Загвар" value={model || null} options={modelOptions} placeholder={make ? 'Загвар сонгох' : 'Эхлээд маркаа сонгоно уу'} disabled={!make} error={vehicleErrors.model} onChange={chooseModel} />
            )}
            <View style={styles.field}>
              <FieldLabel>Өнгө</FieldLabel>
              <ColorSwatches colors={vehicleColors} swatches={colorSwatches} value={color} onChange={(value) => { setColor(value); setVehicleErrors((previous) => ({ ...previous, color: undefined })); }} />
              <FieldError message={vehicleErrors.color} />
            </View>
            <SelectField label="Үйлдвэрлэсэн он" value={year} options={yearOptions} placeholder="Он сонгох" error={vehicleErrors.year} onChange={(value) => { setYear(value); setVehicleErrors((previous) => ({ ...previous, year: undefined })); }} />
            <View style={styles.field}>
              <FieldLabel>Суудлын тоо (жолоочоос бусад)</FieldLabel>
              {limit ? (
                <>
                  <ChoiceRow label="Суудлын тоо" value={seats} onChange={(value) => { setSeats(value); setVehicleErrors((previous) => ({ ...previous, seats: undefined })); }} options={seatOptions} />
                  {model ? <AppText size={12} tone="secondary">{model === OTHER_VEHICLE ? make : model} — {limit} хүртэл зорчигч</AppText> : null}
                </>
              ) : <AppText size={12} tone="secondary">Эхлээд маркаа сонгоно уу.</AppText>}
              <FieldError message={vehicleErrors.seats} />
            </View>
            <PlateInput value={plate} onChangeText={(value) => { setPlate(formatPlateInput(value)); setVehicleErrors((previous) => ({ ...previous, plate: undefined })); }} error={vehicleErrors.plate} />
            <PhotoSlot
              label="Машины зураг"
              hint="Гаднаас нь, улсын дугаар нь харагдахаар авна."
              uri={carUri}
              icon="car"
              allowLibrary
              error={vehicleErrors.photo}
              onCamera={() => void take('vehicle_photo', 'camera')}
              onLibrary={() => void take('vehicle_photo', 'library')}
            />
            <AppButton title={carOnly ? 'Хадгалах' : 'Үргэлжлүүлэх'} loading={busy || saving} onPress={() => void finish()} />
            {carOnly ? null : <AppButton title="Өмнөх алхам" variant="ghost" onPress={() => setStep(1)} />}
          </View>
        )}
        {carOnly ? null : <AppButton title="Дараа нь · Зорчигч руу буцах" variant="ghost" onPress={() => { setRole('passenger'); finishFlow('/'); }} />}
      </ScreenContainer>
    </View>
  );
}

/** The car as the admin approved it. Read-only; changing it starts a new check. */
function CarSummary({ existing, photo, onChange }: { existing: DriverProfile; photo: string | null; onChange: () => void }) {
  const status = reviewText[existing.reviewStatus];
  return (
    <View style={styles.form}>
      <View style={[styles.summaryStatus, existing.reviewStatus === 'approved' && styles.summaryApproved]}>
        <AppIcon name={existing.reviewStatus === 'approved' ? 'shield' : 'hourglass'} size={22} color={existing.reviewStatus === 'approved' ? colors.primary : colors.brown} />
        <AppText weight="800" style={styles.grow}>{status.label}</AppText>
      </View>
      {photo
        ? <Image source={{ uri: photo }} contentFit="cover" accessibilityLabel="Машины зураг" style={styles.summaryPhoto} />
        : <View style={[styles.summaryPhoto, styles.summaryEmpty]}><AppIcon name="car" size={40} color={colors.textSecondary} /></View>}
      <View style={styles.summaryCard}>
        <SummaryRow label="Машин" value={existing.vehicleModel ?? '—'} />
        <SummaryRow label="Үйлдвэрлэсэн он" value={existing.vehicleYear ? String(existing.vehicleYear) : '—'} />
        <SummaryRow label="Суудал (жолоочоос бусад)" value={existing.seats ? String(existing.seats) : '—'} />
        <SummaryRow label="Улсын дугаар" value={existing.vehiclePlate ?? '—'} last />
      </View>
      <AppButton title="Машин солих" variant="secondary" onPress={onChange} />
    </View>
  );
}

function SummaryRow({ label, value, last = false }: { label: string; value: string; last?: boolean }) {
  return (
    <View style={[styles.summaryRow, last && styles.summaryRowLast]}>
      <AppText size={13} tone="secondary" style={styles.grow}>{label}</AppText>
      <AppText weight="800">{value}</AppText>
    </View>
  );
}

type BirthParts = { year: number | null; month: number | null; day: number | null };
const partLabels = { year: 'Он', month: 'Сар', day: 'Өдөр' } as const;

function splitDay(value: string | null): BirthParts {
  const match = value ? /^(\d{4})-(\d{2})-(\d{2})/.exec(value) : null;
  return match ? { year: Number(match[1]), month: Number(match[2]), day: Number(match[3]) } : { year: null, month: null, day: null };
}

/** YYYY-MM-DD once all three are chosen; '' until then, which the check reports as missing. */
function joinDay({ year, month, day }: BirthParts): string {
  if (!year || !month || !day) return '';
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

function daysIn(year: number | null, month: number | null): number {
  return month ? new Date(Date.UTC(year ?? 2000, month, 0)).getUTCDate() : 31;
}

/** 31 March → 28/29 February when the month changes. */
function clampDay(parts: BirthParts): BirthParts {
  return parts.day && parts.day > daysIn(parts.year, parts.month) ? { ...parts, day: daysIn(parts.year, parts.month) } : parts;
}

function birthOptions(part: keyof BirthParts, parts: BirthParts): { value: number; label: string }[] {
  if (part === 'year') {
    const newest = new Date().getFullYear() - MIN_DRIVER_AGE;
    return Array.from({ length: 73 }, (_, index) => ({ value: newest - index, label: String(newest - index) }));
  }
  if (part === 'month') return Array.from({ length: 12 }, (_, index) => ({ value: index + 1, label: `${index + 1}-р сар` }));
  return Array.from({ length: daysIn(parts.year, parts.month) }, (_, index) => ({ value: index + 1, label: String(index + 1) }));
}

const styles = StyleSheet.create({
  form: { gap: spacing.lg, marginBottom: spacing.md },
  field: { gap: spacing.xs },
  grow: { flex: 1 },
  dateRow: { flexDirection: 'row', gap: spacing.sm },
  summaryStatus: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.lg, borderRadius: radii.lg, backgroundColor: colors.warningSoft },
  summaryApproved: { backgroundColor: colors.mint },
  summaryPhoto: { width: '100%', height: 200, borderRadius: radii.lg, backgroundColor: colors.surfaceMuted },
  summaryEmpty: { alignItems: 'center', justifyContent: 'center' },
  summaryCard: { paddingHorizontal: spacing.lg, borderRadius: radii.lg, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  summaryRow: { minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: spacing.md, borderBottomWidth: 1, borderBottomColor: colors.border },
  summaryRowLast: { borderBottomWidth: 0 },
  dateWide: { flex: 1.35 },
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
