import { useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { ProfileHero } from '@/components/profile/ProfileHero';
import { MenuRow, SectionCard, SegmentedControl, StatTile, ToggleRow } from '@/components/profile/ProfileParts';
import { AppButton } from '@/components/ui/AppButton';
import { AppText } from '@/components/ui/AppText';
import { ScreenContainer } from '@/components/ui/ScreenContainer';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { LoadingState } from '@/components/ui/StateView';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { signOut } from '@/features/auth/service';
import { useAuthStore } from '@/features/auth/store';
import { isSupabaseConfigured } from '@/features/database/supabase';
import { forgetDriverApproval } from '@/features/demo/driver-approval';
import { useDemoStore } from '@/features/demo/store';
import { useDriverStore } from '@/features/driver/store';
import { useDriverAccess } from '@/features/driver/use-driver-access';
import { demoDriverVehicle } from '@/features/profile/fixtures';
import { calculateProfileStats, initialsOf, maskPhone, tripCountLabel } from '@/features/profile/selectors';
import { useProfileStore } from '@/features/profile/store';
import { useProfile } from '@/features/profile/use-profile';
import { useTripHistory } from '@/features/profile/use-trip-history';
import { finishFlow, goBack } from '@/features/ui/navigation';
import { formatMnt } from '@/features/ui/format';
import { colors, spacing } from '@/theme/tokens';

type Role = 'passenger' | 'driver';
const roleOptions = [
  { value: 'passenger', label: 'Зорчигч' },
  { value: 'driver', label: 'Жолооч' },
] as const satisfies readonly { value: Role; label: string }[];

export default function ProfileScreen() {
  const role = useDemoStore((state) => state.role);
  const womenOnly = useDemoStore((state) => state.womenOnly);
  const setRole = useDemoStore((state) => state.setRole);
  const setWomenOnly = useDemoStore((state) => state.setWomenOnly);
  const resetDemo = useDemoStore((state) => state.resetDemo);
  const { profile, email, mode, source, isLoading, errorMessage, hasLocalEdits, retry } = useProfile();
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

  return (
    <View style={styles.page}>
      <ScreenContainer bottomInset={false}>
        <ScreenHeader title="Миний профайл" back onBack={leave} demo={mode === 'demo'} />
        {isLoading ? (
          <View style={styles.loading}><LoadingState label="Профайл уншиж байна…" /></View>
        ) : (
          <ProfileHero
            eyebrow={isDriver ? 'ЗАМДАА · ЖОЛООЧ' : 'ЗАМДАА · ЗОРЧИГЧ'}
            name={profile.fullName}
            initials={initialsOf(profile.fullName)}
            subtitle={profile.phone ? maskPhone(profile.phone) : email ?? maskPhone(profile.phone)}
            rating={profile.rating}
            verified={isDriver ? driverAccess.verified : profile.isVerified}
            onEdit={() => router.push('/profile/edit')}
          />
        )}
        {errorMessage ? (
          <View style={styles.errorCard}>
            <AppText size={12} weight="900" style={styles.errorText}>Supabase-аас профайл уншиж чадсангүй</AppText>
            <AppText size={12} tone="secondary">{errorMessage} {mode === 'account' ? 'Бүртгэлийн үндсэн мэдээллийг харуулж байна.' : 'Одоогоор демо мэдээлэл харуулж байна.'}</AppText>
            <AppButton title="Дахин оролдох" variant="secondary" onPress={retry} />
          </View>
        ) : null}

        <SegmentedControl options={roleOptions} value={role} onChange={changeRole} />

        <View style={styles.stats}>
          <StatTile value={String(stats.completedTrips)} label="Дууссан аялал" />
          {isDriver
            ? <StatTile value={formatMnt(stats.driverRevenueMnt)} label="Орлого" highlighted />
            : <StatTile value={formatMnt(stats.totalSavedMnt)} label="Таксинаас хэмнэсэн" highlighted />}
          <StatTile value={`${stats.totalCo2SavedKg} кг`} label="CO₂ бууруулсан" />
        </View>

        {isDriver ? (
          <SectionCard title="Миний машин">
            {driverAccess.status === 'registered' ? <AppButton title="Жолоочийн хэсэг рүү орох" onPress={enterDriverSection} style={styles.enterDriverButton} /> : null}
            {driverAccess.status === 'none' ? (
              <AppButton title={mode === 'account' ? 'Жолоочоор бүртгүүлэх' : 'Демо баталгаажуулалт хийх'} onPress={() => router.push('/driver/onboarding')} style={styles.enterDriverButton} />
            ) : null}
            {driverAccess.status === 'loading' ? <LoadingState label="Жолоочийн бүртгэл шалгаж байна…" /> : null}
            {driverAccess.status === 'error' ? (
              <View style={styles.driverError}>
                <AppText weight="800">Жолоочийн мэдээлэл уншиж чадсангүй</AppText>
                <AppText size={12} tone="secondary">{driverAccess.errorMessage}</AppText>
                <AppButton title="Дахин оролдох" variant="secondary" onPress={driverAccess.retry} />
              </View>
            ) : null}
            <View style={styles.vehicle}>
              <View style={styles.flex}>
                {mode === 'account' ? (
                  <>
                    <AppText weight="900">{driverProfile?.vehicleModel ?? (driverAccess.status === 'none' ? 'Жолоочоор бүртгүүлээгүй' : 'Машины мэдээлэл')}</AppText>
                    <AppText size={12} tone="secondary">
                      {driverApproved && driverProfile
                        ? `${driverProfile.vehiclePlate}${driverProfile.seats ? ` · ${driverProfile.seats} суудал` : ''}`
                        : 'Жолоочийн хэсэг рүү орохын өмнө машинаа бүртгүүлнэ үү'}
                    </AppText>
                  </>
                ) : driverApproved ? (
                  <>
                    <AppText weight="900">{demoDriverVehicle.model}</AppText>
                    <AppText size={12} tone="secondary">{demoDriverVehicle.plateNumber} · {demoDriverVehicle.seats} суудал</AppText>
                  </>
                ) : (
                  <AppText weight="900">Демо баталгаажуулалт хийгээгүй</AppText>
                )}
              </View>
              <StatusBadge
                label={driverAccess.status === 'loading' ? 'Шалгаж байна' : driverAccess.status === 'error' ? 'Алдаа' : !driverApproved ? 'Бүртгэлгүй' : driverAccess.verified ? 'Зөвшөөрөгдсөн' : 'Шалгагдаж байна'}
                tone={!driverApproved ? 'warning' : driverAccess.verified ? 'positive' : 'warning'}
              />
            </View>
            {mode === 'account' ? (
              <MenuRow icon="car" title={driverApproved ? 'Машины мэдээлэл' : 'Жолоочоор бүртгүүлэх'} detail={driverApproved ? 'Марк, улсын дугаар, суудал' : 'Нэр, утас, машинаа оруулна'} onPress={() => router.push('/driver/onboarding')} last={!driverApproved} />
            ) : (
              <MenuRow icon="idCard" title="Баталгаажуулалт" detail={driverApproved ? '5/5 алхам дууссан' : 'Демо баримтаа илгээнэ үү'} onPress={() => router.push('/driver/onboarding')} last={!driverApproved} />
            )}
            {driverApproved ? <MenuRow icon="money" title="Орлогын тайлан" detail="7 хоногийн орлого, зардал" onPress={() => router.push('/driver/earnings')} last /> : null}
          </SectionCard>
        ) : null}

        <SectionCard title="Аялал">
          <MenuRow icon="history" title="Аяллын түүх" detail={tripCountLabel(trips, role)} onPress={() => router.push({ pathname: '/profile/trips', params: { role } })} />
          <MenuRow icon="edit" title="Хувийн мэдээлэл" detail="Нэр, утас, хүйс" onPress={() => router.push('/profile/edit')} last={isDriver} />
          {isDriver ? null : <MenuRow icon="car" title="Жолооч болох" detail="Замдаа зорчигч аваад зардлаа хуваа" onPress={() => { setRole('driver'); openDriverFlow(); }} last />}
        </SectionCard>

        <SectionCard title="Тохиргоо">
          <ToggleRow icon="bell" title="Мэдэгдэл" detail="Жолооч ирэх, аялал эхлэх үед" value={notificationsEnabled} onValueChange={setNotificationsEnabled} />
          <ToggleRow icon="women" title="Зөвхөн эмэгтэй жолооч" detail="Тохирох жолоочийг шүүнэ" value={womenOnly} onValueChange={setWomenOnly} last />
        </SectionCard>

        {mode === 'account' ? (
          <SectionCard title="Бүртгэл">
            <View style={styles.account}>
              <AppText size={12} tone="secondary">Нэвтэрсэн и-мэйл</AppText>
              <AppText weight="800">{email}</AppText>
            </View>
            {signOutError ? <AppText size={12} style={styles.errorText}>{signOutError}</AppText> : null}
            <AppButton title="Гарах" variant="secondary" onPress={handleSignOut} loading={signingOut} style={styles.accountButton} />
          </SectionCard>
        ) : null}

        <View style={styles.demoNote}>
          <AppText size={12} weight="900">{source === 'supabase' ? 'Профайл: Supabase' : 'Профайл: демо өгөгдөл'}</AppText>
          <AppText size={12} tone="secondary">
            {mode === 'account'
              ? 'Профайл, захиалга, аяллын түүх таны бүртгэлд хадгалагдана. Төлбөр, жолоочийн баталгаажуулалт, SMS, SOS демо хэвээр.'
              : `${hasLocalEdits ? 'Таны засвар зөвхөн энэ төхөөрөмж дээр хадгалагдсан. ' : ''}Демо горимд засвар DB-д хадгалагдахгүй. Аяллын түүх, төлбөр, SMS, SOS демо хэвээр.`}
          </AppText>
        </View>
        {mode === 'demo' && isSupabaseConfigured ? (
          <AppButton title="Нэвтрэх / Бүртгүүлэх" onPress={openSignIn} style={styles.signInButton} />
        ) : null}
        {mode === 'demo' ? <AppButton title="Демо төлөвийг шинэчлэх" variant="secondary" onPress={resetAll} /> : null}
      </ScreenContainer>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.background },
  loading: { marginBottom: spacing.md },
  errorCard: { gap: spacing.sm, padding: spacing.lg, borderRadius: 18, backgroundColor: colors.dangerSoft, marginBottom: spacing.md },
  errorText: { color: colors.danger },
  stats: { flexDirection: 'row', gap: spacing.sm, marginBottom: spacing.md },
  driverError: { gap: spacing.xs, marginBottom: spacing.sm },
  enterDriverButton: { marginVertical: spacing.sm },
  vehicle: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: spacing.sm, borderBottomWidth: 1, borderBottomColor: colors.border },
  flex: { flex: 1 },
  account: { gap: 2, paddingVertical: spacing.sm },
  accountButton: { marginBottom: spacing.sm },
  signInButton: { marginBottom: spacing.sm },
  demoNote: { gap: spacing.xs, padding: spacing.lg, borderRadius: 18, backgroundColor: colors.highlightSoft, marginBottom: spacing.md },
});
