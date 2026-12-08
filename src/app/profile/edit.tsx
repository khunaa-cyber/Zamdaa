import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { SectionCard } from '@/components/profile/ProfileParts';
import { AppButton } from '@/components/ui/AppButton';
import { AppInput } from '@/components/ui/AppInput';
import { AppText } from '@/components/ui/AppText';
import { ScreenContainer } from '@/components/ui/ScreenContainer';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { LoadingState } from '@/components/ui/StateView';
import { type ProfileFieldErrors, validateProfileDetails } from '@/features/profile/schema';
import { genderLabels } from '@/features/profile/selectors';
import { useProfileStore } from '@/features/profile/store';
import { useProfile } from '@/features/profile/use-profile';
import type { ProfileDetails, ProfileGender } from '@/features/profile/types';
import { colors, radii, spacing } from '@/theme/tokens';

const genderOptions: readonly ProfileGender[] = ['female', 'male', 'unspecified'];

export default function EditProfileScreen() {
  const { profile, isLoading } = useProfile();

  if (isLoading) {
    return (
      <ScreenContainer bottomInset={false}>
        <ScreenHeader back eyebrow="Профайл" title="Мэдээлэл засах" />
        <LoadingState label="Профайл уншиж байна…" />
      </ScreenContainer>
    );
  }

  // Remount the form when the loaded profile changes so fields start from the latest data.
  return <EditProfileForm key={`${profile.id}:${profile.fullName}:${profile.phone}:${profile.gender}`} details={profile} />;
}

function EditProfileForm({ details }: { details: ProfileDetails }) {
  const updateDetails = useProfileStore((state) => state.updateDetails);
  const [fullName, setFullName] = useState(details.fullName);
  const [phone, setPhone] = useState(details.phone);
  const [gender, setGender] = useState<ProfileGender>(details.gender);
  const [errors, setErrors] = useState<ProfileFieldErrors>({});

  function save() {
    const result = validateProfileDetails({ fullName, phone, gender });
    if (!result.ok) {
      setErrors(result.errors);
      return;
    }
    updateDetails(result.value);
    router.back();
  }

  return (
    <ScreenContainer bottomInset={false}>
      <ScreenHeader back eyebrow="Профайл" title="Мэдээлэл засах" />
      <SectionCard>
        <View style={styles.form}>
          <AppInput
            label="Овог нэр"
            value={fullName}
            onChangeText={(value) => { setFullName(value); setErrors((prev) => ({ ...prev, fullName: undefined })); }}
            placeholder="Жишээ: Сараа"
            autoCapitalize="words"
            maxLength={40}
            error={errors.fullName}
          />
          <AppInput
            label="Утасны дугаар"
            value={phone}
            onChangeText={(value) => { setPhone(value); setErrors((prev) => ({ ...prev, phone: undefined })); }}
            placeholder="9911 2233"
            keyboardType="phone-pad"
            maxLength={13}
            error={errors.phone}
          />
          <AppText size={11} tone="secondary">Засвар энэ төхөөрөмж дээр хадгалагдана. Нэвтрэх систем холбогдоогүй тул Supabase руу илгээгдэхгүй, SMS баталгаажуулалт байхгүй.</AppText>
          <View style={styles.genderBlock}>
            <AppText size={12} tone="secondary" weight="700">Хүйс</AppText>
            <View style={styles.chips}>
              {genderOptions.map((option) => {
                const active = option === gender;
                return (
                  <Pressable
                    key={option}
                    accessibilityRole="radio"
                    accessibilityState={{ selected: active }}
                    accessibilityLabel={genderLabels[option]}
                    onPress={() => setGender(option)}
                    style={[styles.chip, active && styles.chipActive]}>
                    <AppText weight="800" style={active ? styles.chipActiveText : undefined}>{genderLabels[option]}</AppText>
                  </Pressable>
                );
              })}
            </View>
            <AppText size={11} tone="secondary">“Зөвхөн эмэгтэй жолооч” шүүлтүүрт ашиглагдана.</AppText>
          </View>
        </View>
      </SectionCard>
      <AppButton title="Хадгалах" onPress={save} />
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
