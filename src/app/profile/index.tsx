import { useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { DangerRow, ListCard, MenuRow, ProfileIdentity, SegmentedControl, ToggleRow } from '@/components/profile/ProfileParts';
import { AppIcon } from '@/components/ui/AppIcon';
import { AppButton } from '@/components/ui/AppButton';
import { AppText } from '@/components/ui/AppText';
import { LoadingState } from '@/components/ui/StateView';
import { signOut } from '@/features/auth/service';
import { useAuthStore } from '@/features/auth/store';
import { isSupabaseConfigured } from '@/features/database/supabase';
import { forgetDriverApproval } from '@/features/demo/driver-approval';
import { useDemoStore } from '@/features/demo/store';
import { useDriverStore } from '@/features/driver/store';
import { useDriverAccess } from '@/features/driver/use-driver-access';
import { reviewText } from '@/features/driver/verification';
import { demoDriverVehicle } from '@/features/profile/fixtures';
import { calculateProfileStats, genderLabels, initialsOf, maskPhone, tripCountLabel } from '@/features/profile/selectors';
import { useProfileStore } from '@/features/profile/store';
import { useProfile } from '@/features/profile/use-profile';
import { useTripHistory } from '@/features/profile/use-trip-history';
import { useSavedRoutesStore } from '@/features/passenger/saved-routes-store';
import { finishFlow, goBack } from '@/features/ui/navigation';
import { formatMnt } from '@/features/ui/format';
import { colors, radii, spacing } from '@/theme/tokens';

type Role = 'passenger' | 'driver';
const roleOptions = [
  { value: 'passenger', label: 'Зорчигч' },
  { value: 'driver', label: 'Жолооч' },
] as const satisfies readonly { value: Role; label: string }[];

export default function ProfileScreen() {
  const insets = useSafeAreaInsets();
  const role = useDemoStore((state) => state.role);
  const setRole = useDemoStore((state) => state.setRole);
  const resetDemo = useDemoStore((state) => state.resetDemo);
  const { profile, email, mode, isLoading, errorMessage, hasLocalEdits, retry } = useProfile();
  const leaveDemo = useAuthStore((state) => state.leaveDemo);
  const queryClient = useQueryClient();
  const [signingOut, setSigningOut] = useState(false);
  const [signOutError, setSignOutError] = useState<string | null>(null);
  const notificationsEnabled = useProfileStore((state) => state.notificationsEnabled);
  const setNotificationsEnabled = useProfileStore((state) => state.setNotificationsEnabled);
  const resetProfile = useProfileStore((state) => state.resetProfile);

  const driverAccess = useDriverAccess();
  // Only a real driver profile (or the finished demo checklist in guest mode) opens the driver section.
  const driverApproved = driverAccess.status === 'registered';
  const driverProfile = driverAccess.profile;
  const { trips } = useTripHistory();
  const savedRouteCount = useSavedRoutesStore((state) => state.routes.length);
  const isDriver = role === 'driver';
  const [initialRole] = useState(role);
  const stats = calculateProfileStats(trips, role);

  function openDriverFlow() {
    router.push(driverApproved ? '/driver' : '/driver/onboarding');
  }

  function enterDriverSection() {
    setRole('driver');
    finishFlow('/driver');
  }

  // Choosing Жолооч opens the driver section straight away once the account is a registered driver.
  function changeRole(next: typeof role) {
    setRole(next);
    if (next === 'driver' && driverApproved && role !== 'driver') finishFlow('/driver');
  }

  // After a role switch the previous screen belongs to the other mode, so open the new role's home.
  function leave() {
    if (role === initialRole) {
      goBack(isDriver && driverApproved ? '/driver' : '/');
      return;
    }
    if (isDriver && driverApproved) {
      finishFlow('/driver');
      return;
    }
    setRole('passenger');
    finishFlow('/');
  }

  function resetAll() {
    forgetDriverApproval();
    resetDemo();
    resetProfile();
    useDriverStore.getState().reset();
    finishFlow('/');
  }

  async function handleSignOut() {
    setSignOutError(null);
    setSigningOut(true);
    const result = await signOut();
    setSigningOut(false);
    if (!result.ok) {
      setSignOutError(result.message);
      return;
    }
    // The auth listener moves to the sign-in screen; clear per-user state left behind.
    resetDemo();
    resetProfile();
    useDriverStore.getState().reset();
    queryClient.clear();
  }

  function openSignIn() {
    resetProfile();
    leaveDemo();
  }

  const summary = [
    `${stats.completedTrips} аялал`,
    isDriver ? `${formatMnt(stats.driverRevenueMnt)} орлого` : null,
    stats.totalCo2SavedKg > 0 ? `${stats.totalCo2SavedKg} кг CO₂ бууруулсан` : null,
  ].filter(Boolean).join(' · ');
  const verified = isDriver ? driverAccess.verified : profile.isVerified;
  const driverStatus = driverAccess.status === 'loading' ? 'Шалгаж байна'
    : driverAccess.status === 'error' ? 'Уншиж чадсангүй'
    : !driverApproved ? 'Бүртгэлгүй'
    : driverProfile ? reviewText[driverProfile.reviewStatus].label : 'Зөвшөөрөгдсөн';
  const vehicleLine = mode === 'account'
    ? (driverApproved && driverProfile ? `${driverProfile.vehicleModel ?? 'Машин'} · ${driverProfile.vehiclePlate}${driverProfile.seats ? ` · ${driverProfile.seats} суудал` : ''}` : 'Машинаа бүртгүүлээгүй')
    : (driverApproved ? `${demoDriverVehicle.model} · ${demoDriverVehicle.plateNumber}` : 'Демо баталгаажуулалт хийгээгүй');

  return (
    <View style={styles.page}>
      <View style={[styles.topBar, { paddingTop: insets.top + spacing.xs }]}>
        <Pressable accessibilityRole="button" accessibilityLabel="Буцах" onPress={leave} style={styles.topSide}>
          <AppIcon name="back" size={26} />
        </Pressable>
        <AppText size={18} weight="700" style={styles.topTitle}>Профайл</AppText>
        <View style={[styles.topSide, styles.topRight]}>
          {mode === 'account' ? (
            <Pressable accessibilityRole="button" accessibilityLabel="Гарах" onPress={() => void handleSignOut()} disabled={signingOut} style={styles.topSide}>
              <AppIcon name="logout" size={24} />
            </Pressable>
          ) : null}
        </View>
      </View>

      <ScrollView contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + spacing.xxl }]}>
        {isLoading ? (
          <View style={styles.loading}><LoadingState label="Профайл уншиж байна…" /></View>
        ) : (
          <ProfileIdentity
            name={profile.fullName}
            initials={initialsOf(profile.fullName)}
            phone={profile.phone || null}
            maskedPhone={profile.phone ? maskPhone(profile.phone) : email ?? maskPhone(profile.phone)}
            summary={summary}
            badge={verified ? 'Баталгаажсан' : undefined}
            onEdit={() => router.push('/profile/edit')}
          />
        )}
        {errorMessage ? (
          <View style={styles.errorCard}>
            <AppText size={13} weight="800" style={styles.errorText}>Профайл уншиж чадсангүй</AppText>
            <AppText size={13} tone="secondary">{mode === 'account' ? 'Бүртгэлийн үндсэн мэдээллийг харуулж байна.' : 'Одоогоор демо мэдээлэл харуулж байна.'}</AppText>
            <AppButton title="Дахин оролдох" variant="secondary" onPress={retry} />
          </View>
        ) : null}

        <SegmentedControl options={roleOptions} value={role} onChange={changeRole} />

        {isDriver ? (
          <ListCard title="Жолооч">
            {driverAccess.status === 'registered' ? <MenuRow icon="car" title="Жолоочийн хэсэг рүү орох" detail={`${vehicleLine} · ${driverStatus}`} onPress={enterDriverSection} /> : null}
            {driverAccess.status === 'none' ? (
              <MenuRow icon="car" title={mode === 'account' ? 'Жолоочоор бүртгүүлэх' : 'Демо баталгаажуулалт хийх'} detail="3 алхам: та, машин, баримт" onPress={() => router.push('/driver/onboarding')} />
            ) : null}
            {driverAccess.status === 'loading' ? <View style={styles.inlineState}><LoadingState label="Жолоочийн бүртгэл шалгаж байна…" /></View> : null}
            {driverAccess.status === 'error' ? <MenuRow icon="warning" title="Жолоочийн мэдээлэл уншиж чадсангүй" detail="Дахин оролдох" onPress={driverAccess.retry} /> : null}
            {driverApproved ? <MenuRow icon={mode === 'account' ? 'idCard' : 'document'} title={mode === 'account' ? 'Машины мэдээлэл' : 'Баталгаажуулалт'} detail={mode === 'account' ? 'Марк, өнгө, улсын дугаар, суудал' : '5/5 алхам дууссан'} onPress={() => router.push(mode === 'account' ? { pathname: '/driver/onboarding', params: { section: 'car' } } : '/driver/onboarding')} /> : null}
            {driverApproved && driverProfile ? (
              driverProfile.reviewStatus === 'approved' || driverProfile.reviewStatus === 'submitted'
                ? <MenuRow icon="document" title="Баримт үзэх" detail={driverStatus} onPress={() => router.push('/driver/documents')} />
                : <MenuRow icon="document" title="Баримт баталгаажуулах" detail={driverStatus} onPress={() => router.push('/driver/onboarding')} />
            ) : null}
            {driverApproved ? <MenuRow icon="money" title="Орлогын тайлан" detail="7 хоногийн орлого, зардал" onPress={() => router.push('/driver/earnings')} last /> : null}
          </ListCard>
        ) : null}

        <ListCard>
          <MenuRow icon="idCard" title="Хувийн мэдээлэл" detail={`${profile.fullName} · ${genderLabels[profile.gender]}`} onPress={() => router.push('/profile/edit')} />
          <MenuRow icon="history" title="Аяллын түүх" detail={tripCountLabel(trips, role)} onPress={() => router.push({ pathname: '/profile/trips', params: { role } })} />
          <MenuRow icon="bookmark" title="Хадгалсан маршрут" detail={savedRouteCount ? `${savedRouteCount} маршрут · хөдлөхөөс өмнө сануулна` : 'Байнга явдаг замаа хадгалж сануулга авах'} onPress={() => router.push('/passenger/saved-routes')} last={isDriver} />
          {isDriver ? null : <MenuRow icon="car" title="Жолооч болох" detail="Замдаа зорчигч аваад зардлаа хуваа" onPress={() => { setRole('driver'); openDriverFlow(); }} last />}
        </ListCard>

        {mode === 'account' && profile.isAdmin ? (
          <ListCard title="Админ">
            <MenuRow icon="shield" title="Админ дашбоард" detail="Жолоочийн баримт шалгаж зөвшөөрөх" onPress={() => router.push('/admin/drivers')} last />
          </ListCard>
        ) : null}

        <ListCard title="Тохиргоо">
          <ToggleRow icon="bell" title="Мэдэгдэл" detail="Жолооч ирэх, аялал эхлэх үед" value={notificationsEnabled} onValueChange={setNotificationsEnabled} last />
        </ListCard>

        {mode === 'demo' ? (
          <View style={styles.demoNote}>
            <AppText size={13} tone="secondary">
              {`${hasLocalEdits ? 'Таны засвар зөвхөн энэ төхөөрөмж дээр хадгалагдсан. ' : ''}Демо горим: өгөгдөл хадгалагдахгүй, төлбөр, SMS, SOS жинхэнэ биш.`}
            </AppText>
          </View>
        ) : null}

        <ListCard>
          {mode === 'account' ? (
            <>
              <View style={styles.accountRow}>
                <AppText size={13} tone="secondary">Нэвтэрсэн и-мэйл</AppText>
                <AppText size={15}>{email}</AppText>
              </View>
              <DangerRow icon="logout" title="Гарах" busy={signingOut} onPress={() => void handleSignOut()} last />
            </>
          ) : (
            <>
              {isSupabaseConfigured ? <MenuRow icon="person" title="Нэвтрэх / Бүртгүүлэх" onPress={openSignIn} /> : null}
              <DangerRow icon="history" title="Демо төлөвийг шинэчлэх" onPress={resetAll} last />
            </>
          )}
        </ListCard>
        {signOutError ? <AppText size={13} style={styles.errorText}>{signOutError}</AppText> : null}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.background },
  topBar: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: spacing.md, paddingBottom: spacing.sm, backgroundColor: colors.surface, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.handle },
  topSide: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  topRight: { alignItems: 'flex-end' },
  topTitle: { flex: 1, textAlign: 'center' },
  content: { width: '100%', maxWidth: 560, alignSelf: 'center', paddingHorizontal: spacing.lg },
  loading: { marginVertical: spacing.lg },
  inlineState: { padding: spacing.md },
  errorCard: { gap: spacing.sm, padding: spacing.lg, borderRadius: radii.lg, backgroundColor: colors.dangerSoft, marginBottom: spacing.lg },
  errorText: { color: colors.danger },
  accountRow: { gap: 2, paddingHorizontal: spacing.lg, paddingVertical: spacing.md, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.handle },
  demoNote: { padding: spacing.lg, borderRadius: radii.lg, backgroundColor: colors.highlightSoft, marginBottom: spacing.lg },
});
