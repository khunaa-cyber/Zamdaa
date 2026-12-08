import { useDemoStore } from '@/features/demo/store';
import { GoogleRouteMap } from './GoogleRouteMap';

/** Shows the route chosen for the current trip. */
export function TripMap({ compact = false }: { compact?: boolean }) {
  const pickupPlace = useDemoStore((state) => state.pickupPlace);
  const destinationPlace = useDemoStore((state) => state.destinationPlace);
  const routeDetails = useDemoStore((state) => state.routeDetails);

  return (
    <GoogleRouteMap
      compact={compact}
      origin={pickupPlace?.location}
      destination={destinationPlace?.location}
      routeCoordinates={routeDetails?.coordinates}
    />
  );
}
