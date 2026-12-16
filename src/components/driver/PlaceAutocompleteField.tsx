import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { AppIcon, type IconName } from '@/components/ui/AppIcon';
import { getCurrentPlace } from '@/features/maps/google-maps-service';
import { autocompletePlaces, formatDistance, newSessionToken, resolvePrediction, type PlacePrediction } from '@/features/maps/place-autocomplete';
import type { GeoPoint, PlaceSuggestion } from '@/features/maps/types';
import { driverColors as c } from '@/theme/tokens';

type Props = {
  label: string;
  icon: IconName;
  value: string;
  placeholder: string;
  /** Typing clears the chosen place: only a suggestion (or a map tap) sets coordinates. */
  onChangeText: (text: string) => void;
  onSelect: (place: PlaceSuggestion) => void;
  /** Suggestions are ranked by distance from here (the driver's position). */
  near?: GeoPoint | null;
  error?: string;
  helper?: string;
  selected?: boolean;
  allowCurrentLocation?: boolean;
  onFocus?: () => void;
  maxLength?: number;
};

const DEBOUNCE_MS = 220;

/** Address field that suggests places from the first letter, like the Google Maps search box. */
export function PlaceAutocompleteField({ label, icon, value, placeholder, onChangeText, onSelect, near, error, helper, selected, allowCurrentLocation, onFocus, maxLength }: Props) {
  const [focused, setFocused] = useState(false);
  const [typing, setTyping] = useState(false);
  const [predictions, setPredictions] = useState<PlacePrediction[]>([]);
  const [loading, setLoading] = useState(false);
  const [resolving, setResolving] = useState<string | null>(null);
  const [searchError, setSearchError] = useState<string | null>(null);
  const session = useRef(newSessionToken());
  const nearRef = useRef(near);
  useEffect(() => {
    nearRef.current = near;
  }, [near]);

  useEffect(() => {
    const query = value.trim();
    if (!typing || !query) return undefined;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      setLoading(true);
      autocompletePlaces(query, { sessionToken: session.current, near: nearRef.current, signal: controller.signal })
        .then((result) => {
          setPredictions(result.predictions);
          setSearchError(result.error);
          setLoading(false);
        })
        .catch((cause: unknown) => {
          if (cause instanceof Error && cause.name === 'AbortError') return;
          setSearchError(cause instanceof Error ? cause.message : 'Хайлт ажилласангүй.');
          setLoading(false);
        });
    }, DEBOUNCE_MS);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [typing, value]);

  function type(text: string) {
    setTyping(true);
    if (!text.trim()) {
      setPredictions([]);
      setLoading(false);
    }
    onChangeText(text);
  }

  function finish(place: PlaceSuggestion) {
    setTyping(false);
    setPredictions([]);
    setSearchError(null);
    session.current = newSessionToken();
    onSelect(place);
  }

  async function choose(prediction: PlacePrediction) {
    setResolving(prediction.placeId);
    try {
      finish(await resolvePrediction(prediction, session.current));
    } catch (cause) {
      setSearchError(cause instanceof Error ? cause.message : 'Газрын мэдээлэл авч чадсангүй.');
    } finally {
      setResolving(null);
    }
  }

  async function pickCurrentLocation() {
    setResolving('here');
    try {
      finish(await getCurrentPlace());
    } catch (cause) {
      setSearchError(cause instanceof Error ? cause.message : 'Одоогийн байршил авч чадсангүй.');
    } finally {
      setResolving(null);
    }
  }

  const open = typing && value.trim().length > 0;
  const showHere = allowCurrentLocation && focused && !open;

  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label} <Text style={styles.required}>*</Text></Text>
      <View style={[styles.inputBox, focused && styles.inputFocused, error ? styles.inputError : null]}>
        <AppIcon name={icon} color={c.indigoBright} />
        <TextInput
          accessibilityLabel={label}
          value={value}
          onChangeText={type}
          onFocus={() => { setFocused(true); onFocus?.(); }}
          // A short delay lets a tap on a suggestion land before the list closes (web blurs first).
          onBlur={() => setTimeout(() => setFocused(false), 150)}
          placeholder={placeholder}
          placeholderTextColor={c.muted}
          autoCorrect={false}
          autoCapitalize="none"
          maxLength={maxLength}
          returnKeyType="search"
          onSubmitEditing={() => { if (predictions[0]) void choose(predictions[0]); }}
          style={styles.input}
        />
        {loading || resolving ? <ActivityIndicator size="small" color={c.indigoBright} /> : null}
        {!loading && !resolving && selected ? <AppIcon name="check" size={18} color={c.success} /> : null}
        {value.length > 0 && !resolving ? (
          <Pressable accessibilityRole="button" accessibilityLabel={`${label} цэвэрлэх`} hitSlop={10} onPress={() => type('')}>
            <AppIcon name="close" size={16} color={c.muted} />
          </Pressable>
        ) : null}
      </View>

      {showHere ? (
        <Pressable accessibilityRole="button" accessibilityLabel="Одоогийн байршил ашиглах" onPress={() => void pickCurrentLocation()} style={[styles.list, styles.option]}>
          <View style={styles.optionIcon}><AppIcon name="locate" size={16} color={c.indigoBright} /></View>
          <Text style={styles.main}>Одоогийн байршил</Text>
        </Pressable>
      ) : null}

      {open && predictions.length > 0 ? (
        <View style={styles.list} accessibilityRole="list">
          {predictions.map((prediction, index) => (
            <Pressable
              key={prediction.placeId}
              accessibilityRole="button"
              accessibilityLabel={`${prediction.main}, ${prediction.secondary}`}
              onPress={() => void choose(prediction)}
              style={({ pressed }) => [styles.option, index > 0 && styles.optionDivider, pressed && styles.pressed]}>
              <View style={styles.optionIcon}><AppIcon name="pin" size={16} color={c.indigoBright} /></View>
              <View style={styles.grow}>
                <Text style={styles.main} numberOfLines={1}>{prediction.main}</Text>
                {prediction.secondary ? <Text style={styles.secondary} numberOfLines={1}>{prediction.secondary}</Text> : null}
              </View>
              {resolving === prediction.placeId ? <ActivityIndicator size="small" color={c.indigoBright} /> : <Text style={styles.distance}>{formatDistance(prediction.distanceMeters)}</Text>}
            </Pressable>
          ))}
        </View>
      ) : null}
      {open && !loading && predictions.length === 0 && !searchError ? <Text style={styles.helper}>Тохирох газар олдсонгүй. Өөрөөр бичээд үзээрэй эсвэл газрын зураг дээр дарна уу.</Text> : null}

      <Text style={[styles.helper, (error || searchError) ? styles.errorText : null]}>{error ?? searchError ?? helper ?? ''}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  field: { marginBottom: 4 },
  label: { fontSize: 15, fontWeight: '800', color: c.text, marginBottom: 8, marginTop: 6 },
  required: { color: c.danger },
  inputBox: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 56, paddingHorizontal: 16, borderRadius: 6, borderWidth: 2, borderColor: c.indigoBorder, backgroundColor: '#FFFFFF' },
  inputFocused: { borderColor: c.indigoBright },
  inputError: { borderColor: c.danger },
  input: { flex: 1, minHeight: 52, fontSize: 16, color: c.text },
  list: { marginTop: 6, borderRadius: 12, borderWidth: 1, borderColor: c.line, backgroundColor: '#FFFFFF', overflow: 'hidden' },
  option: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 56, paddingHorizontal: 14, paddingVertical: 8 },
  optionDivider: { borderTopWidth: 1, borderTopColor: c.line },
  optionIcon: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: c.indigoSoft },
  pressed: { backgroundColor: c.indigoSoft },
  grow: { flex: 1 },
  main: { fontSize: 15, fontWeight: '700', color: c.text },
  secondary: { fontSize: 12, color: c.muted, marginTop: 1 },
  distance: { fontSize: 12, fontWeight: '700', color: c.muted },
  helper: { fontSize: 12, lineHeight: 16, color: c.muted, marginTop: 6, minHeight: 16 },
  errorText: { color: c.danger },
});
