import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { FormMessage } from '@/components/auth/AuthShell';
import { SectionCard } from '@/components/profile/ProfileParts';
import { AppButton } from '@/components/ui/AppButton';
import { AppInput } from '@/components/ui/AppInput';
import { AppText } from '@/components/ui/AppText';
import { ScreenContainer } from '@/components/ui/ScreenContainer';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { LoadingState } from '@/components/ui/StateView';
import { type ProfileFieldErrors, validateProfileDetails } from '@/features/profile/schema';
import { genderLabels } from '@/features/profile/selectors';
import { useProfile, useSaveProfile } from '@/features/profile/use-profile';
import type { ProfileDetails, ProfileGender } from '@/features/profile/types';
import { colors, radii, spacing } from '@/theme/tokens';

const genderOptions: readonly ProfileGender[] = ['female', 'male', 'unspecified'];

export default function EditProfileScreen() {
  const { profile, isLoading, mode } = useProfile();

  if (isLoading) {
    return (
      <ScreenContainer bottomInset={false}>
        <ScreenHeader back eyebrow="Профайл" title="Мэдээлэл засах" />
        <LoadingState label="Профайл уншиж байна…" />
      </ScreenContainer>
    );
  }

  // Remount the form when the loaded profile changes so fields start from the latest data.
  return <EditProfileForm key={`${profile.id}:${profile.fullName}:${profile.phone}:${profile.gender}`} details={profile} savesToAccount={mode === 'account'} />;
}

function EditProfileForm({ details, savesToAccount }: { details: ProfileDetails; savesToAccount: boolean }) {
  const { save: saveProfile, saving } = useSaveProfile();
  const [saveError, setSaveError] = useState<string | null>(null);
  const [fullName, setFullName] = useState(details.fullName);
  const [phone, setPhone] = useState(details.phone);
  const [gender, setGender] = useState<ProfileGender>(details.gender);
  const [errors, setErrors] = useState<ProfileFieldErrors>({});
  // Women-only routes rely on it, so the database lets an account choose once.
  const genderLocked = savesToAccount && details.gender !== 'unspecified';

  async function save() {
    setSaveError(null);
    const result = validateProfileDetails({ fullName, phone, gender });
    if (!result.ok) {
      setErrors(result.errors);
      return;
    }
    const response = await saveProfile(result.value);
    if (response.ok) router.back();
    else setSaveError(response.message);
  }

  return (
    <ScreenContainer bottomInset={false}>
      <ScreenHeader back eyebrow="Профайл" title="Мэдээлэл засах" />
      <SectionCard>
        <View style={styles.form}>
          {saveError ? <FormMessage tone="error" message={saveError} /> : null}
          <AppInput
            label="Овог нэр"
            value={fullName}
            onChangeText={(value) => { setFullName(value); setErrors((prev) => ({ ...prev, fullName: undefined })); }}
            placeholder="Нэрээ оруулна уу"
            autoCapitalize="words"
            maxLength={40}
            error={errors.fullName}
          />
          <AppInput
            label="Утасны дугаар"
            value={phone}
            onChangeText={(value) => { setPhone(value); setErrors((prev) => ({ ...prev, phone: undefined })); }}
            placeholder="Утасны дугаар (заавал биш)"
            keyboardType="phone-pad"
            maxLength={13}
            error={errors.phone}
          />
          <AppText size={11} tone="secondary">
            {savesToAccount
              ? 'Таны бүртгэлд хадгалагдана. Утасны дугаарыг SMS-ээр баталгаажуулахгүй.'
              : 'Демо горим: засвар зөвхөн энэ төхөөрөмж дээр түр хадгалагдана.'}
          </AppText>
          <View style={styles.genderBlock}>
            <AppText size={12} tone="secondary" weight="700">Хүйс</AppText>
            <View style={styles.chips}>
              {genderOptions.map((option) => {
                const active = option === gender;
                return (
                  <Pressable
                    key={option}
                    accessibilityRole="radio"
                    accessibilityState={{ selected: active, disabled: genderLocked }}
                    disabled={genderLocked}
                    accessibilityLabel={genderLabels[option]}
                    onPress={() => setGender(option)}
                    style={[styles.chip, active && styles.chipActive]}>
                    <AppText weight="800" style={active ? styles.chipActiveText : undefined}>{genderLabels[option]}</AppText>
                  </Pressable>
                );
              })}
            </View>
            <AppText size={11} tone="secondary">{genderLocked ? 'Хүйсээ нэг удаа сонгосон тул өөрчлөх боломжгүй.' : 'Заавал биш. Жолоочид харагдана. Нэг удаа сонгосны дараа өөрчлөх боломжгүй.'}</AppText>
          </View>
        </View>
      </SectionCard>
      <AppButton title="Хадгалах" onPress={save} loading={saving} />
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  form: { gap: spacing.md, paddingVertical: spacing.md },
  genderBlock: { gap: spacing.sm },
  chips: { flexDirection: 'row', gap: spacing.sm },
  chip: { flex: 1, minHeight: 44, alignItems: 'center', justifyContent: 'center', borderRadius: radii.pill, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  chipActive: { backgroundColor: colors.primaryDark, borderColor: colors.primaryDark },
  chipActiveText: { color: colors.highlight },
});
