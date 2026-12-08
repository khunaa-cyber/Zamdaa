import { StyleSheet, View } from 'react-native';

import { hasGoogleMapsApiKey } from '@/features/maps/google-maps-service';
import type { PlaceSuggestion } from '@/features/maps/types';
import { colors, radii, shadows, spacing } from '@/theme/tokens';
import { AppText } from '../ui/AppText';
import { PlaceSearchField } from './PlaceSearchField';

type Props = {
  pickup: string;
  destination: string;
  onPickupChange: (value: string) => void;
  onDestinationChange: (value: string) => void;
  /** Receives null when the text is edited after a place was selected. */
  onPickupPlaceChange: (place: PlaceSuggestion | null) => void;
  onDestinationPlaceChange: (place: PlaceSuggestion | null) => void;
  pickupError?: string;
  destinationError?: string;
};

export function RouteSearchCard({
  pickup,
  destination,
  onPickupChange,
  onDestinationChange,
  onPickupPlaceChange,
  onDestinationPlaceChange,
  pickupError,
  destinationError,
}: Props) {
  return (
    <View style={styles.wrapper}>
      <View style={styles.card}>
        <View style={styles.pickup}>
          <PlaceSearchField
            label="Эхлэх газар"
            placeholder="Жишээ: МУИС, Сүхбаатарын талбай"
            value={pickup}
            markerColor={colors.primary}
            allowCurrentLocation
            error={pickupError}
            onChangeText={(text) => { onPickupChange(text); onPickupPlaceChange(null); }}
            onSelect={(place) => { onPickupChange(place.name); onPickupPlaceChange(place); }}
          />
        </View>
        <PlaceSearchField
          label="Очих газар"
          placeholder="Очих газар, хаягаа хайх"
          value={destination}
          markerColor={colors.accent}
          error={destinationError}
          onChangeText={(text) => { onDestinationChange(text); onDestinationPlaceChange(null); }}
          onSelect={(place) => { onDestinationChange(place.name); onDestinationPlaceChange(place); }}
        />
      </View>
      {!hasGoogleMapsApiKey() ? (
        <View style={styles.warning}>
          <AppText weight="900">Демо байршлууд ашиглаж байна</AppText>
          <AppText size={11} tone="secondary">Талбар дээр дараад жагсаалтаас сонгоно уу. Зай нь ойролцоо тооцоо. Бодит хайлтад .env файлд EXPO_PUBLIC_GOOGLE_MAPS_API_KEY нэмээд Expo-г дахин асаана уу.</AppText>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: { zIndex: 20, gap: spacing.sm },
  card: { zIndex: 20, gap: spacing.md, padding: spacing.md, borderRadius: radii.lg, backgroundColor: colors.surface, ...shadows.card },
  pickup: { zIndex: 40 },
  warning: { padding: spacing.md, borderRadius: radii.lg, backgroundColor: colors.warningSoft },
});
