import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, TextInput, View } from 'react-native';

import { searchDemoPlaces } from '@/features/maps/demo-places';
import { getCurrentPlace, hasGoogleMapsApiKey, searchPlaces } from '@/features/maps/google-maps-service';
import type { PlaceSuggestion } from '@/features/maps/types';
import { colors, radii, shadows, spacing } from '@/theme/tokens';
import { AppText } from '../ui/AppText';
import { AppIcon } from '../ui/AppIcon';

type Props = {
  label: string;
  placeholder: string;
  value: string;
  markerColor: string;
  onChangeText: (value: string) => void;
  onSelect: (place: PlaceSuggestion) => void;
  error?: string;
  allowCurrentLocation?: boolean;
};

export function PlaceSearchField({ label, placeholder, value, markerColor, onChangeText, onSelect, error, allowCurrentLocation = false }: Props) {
  const [editing, setEditing] = useState(false);
  const [results, setResults] = useState<PlaceSuggestion[]>([]);
  const [loading, setLoading] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);

  const demoMode = !hasGoogleMapsApiKey();

  useEffect(() => {
    // Google needs 3+ characters; demo places can be listed right away.
    if (!editing || (!demoMode && value.trim().length < 3)) {
      return;
    }
    const controller = new AbortController();
    const timer = setTimeout(() => {
      setLoading(true);
      setSearchError(null);
      searchPlaces(value, controller.signal)
        .then(setResults)
        .catch((cause: unknown) => {
          if (cause instanceof Error && cause.name === 'AbortError') return;
          setSearchError(cause instanceof Error ? cause.message : 'Байршил хайж чадсангүй.');
        })
        .finally(() => setLoading(false));
    }, demoMode ? 0 : 500);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [demoMode, editing, value]);

  function select(place: PlaceSuggestion) {
    setEditing(false);
    setResults([]);
    onSelect(place);
  }

  async function useCurrentLocation() {
    setLoading(true);
    setSearchError(null);
    try {
      select(await getCurrentPlace());
    } catch (cause) {
      setSearchError(cause instanceof Error ? cause.message : 'Одоогийн байршил авч чадсангүй.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <View style={styles.wrapper}>
      <AppText size={11} tone="secondary" weight="700">{label}</AppText>
      <View style={[styles.field, error && styles.errorBorder]}>
        <View style={[styles.marker, { backgroundColor: markerColor }]} />
        <TextInput
          accessibilityLabel={label}
          autoCorrect={false}
          onChangeText={(text) => { setEditing(true); setResults([]); setSearchError(null); onChangeText(text); }}
          onFocus={() => { if (demoMode) setEditing(true); }}
          placeholder={placeholder}
          placeholderTextColor={colors.textSecondary}
          style={styles.input}
          value={value}
        />
        {loading ? <ActivityIndicator color={colors.primary} size="small" /> : null}
      </View>
      {allowCurrentLocation ? <Pressable accessibilityRole="button" hitSlop={8} onPress={useCurrentLocation} style={styles.linkRow}><AppIcon name="locate" size={12} color={colors.primary} /><AppText size={11} weight="800" style={styles.link}>Одоогийн байршил ашиглах</AppText></Pressable> : null}
      {error ? <AppText size={11} style={styles.errorText}>{error}</AppText> : null}
      {searchError ? <AppText size={11} style={styles.errorText}>{searchError}</AppText> : null}
      {editing && demoMode && value.trim().length > 0 && searchDemoPlaces(value).length === 0 ? <AppText size={11} tone="secondary">Демо байршил олдсонгүй. Жишээ нь: Баянхошуу, МУИС, Шангри-Ла</AppText> : null}
      {results.length > 0 ? (
        <View style={styles.results}>
          {results.map((place) => (
            <Pressable key={place.id} accessibilityRole="button" onPress={() => select(place)} style={styles.result}>
              <View style={styles.grow}><AppText weight="800">{place.name}</AppText><AppText size={11} tone="secondary" numberOfLines={2}>{place.address}</AppText></View>
              <AppText size={20}>›</AppText>
            </Pressable>
          ))}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: { position: 'relative', gap: spacing.xs, zIndex: 10 },
  field: { minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingHorizontal: spacing.md, borderRadius: radii.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  errorBorder: { borderColor: colors.danger },
  marker: { width: 10, height: 10, borderRadius: 5 },
  input: { flex: 1, paddingVertical: spacing.md, color: colors.textPrimary, fontSize: 14, fontWeight: '700' },
  link: { color: colors.primary },
  linkRow: { flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'flex-start' },
  errorText: { color: colors.danger },
  results: { position: 'absolute', top: 74, left: 0, right: 0, zIndex: 30, borderRadius: radii.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, ...shadows.card },
  result: { minHeight: 58, flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingHorizontal: spacing.md, paddingVertical: spacing.sm, borderBottomWidth: 1, borderBottomColor: colors.border },
  grow: { flex: 1 },
});
