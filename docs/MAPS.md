# Google Maps setup

## Expo Go demo

`react-native-maps` is included in Expo Go. Android uses Google Maps, while iOS uses Apple Maps as the Expo Go-compatible native fallback. A custom iOS build can select Google Maps after its native SDK key is configured. Place search and real driving distance require a Google Maps key with these APIs available:

- Places API (New)
- Routes API
- Maps JavaScript API (interactive web map)

Create `.env` from `.env.example` and set a quota-limited demo key:

```bash
cp .env.example .env
```

```text
EXPO_PUBLIC_GOOGLE_MAPS_API_KEY=your_demo_key
```

The web app uses a real interactive Google Map with drag, zoom, markers, and
route geometry. You can optionally configure a Google Cloud map style ID:

```text
EXPO_PUBLIC_GOOGLE_MAPS_MAP_ID=your_web_map_id
```

Without a custom map ID, the MVP uses Google's demo map ID for advanced
markers. Restrict the public key to the web origins used for the demo and set
quota and billing alerts in Google Cloud.

Restart Expo after changing environment variables:

```bash
npx expo start --clear
```

The public key is embedded in the JavaScript bundle. It is suitable only for a controlled capstone demo with strict API restrictions, quota, and billing alerts. A production mobile client must call authenticated Zamdaa server endpoints; the server then calls Places/Routes with a server-held key.

## Development and store builds

Enable Maps SDK for Android and Maps SDK for iOS. Add a separate application-restricted key:

```text
GOOGLE_MAPS_NATIVE_API_KEY=your_native_sdk_key
```

`app.config.ts` passes this value to the `react-native-maps` config plugin. Android restrictions must include package name and signing SHA-1; iOS restrictions must include the bundle identifier. Creating a new binary is required after changing native map configuration.

## Behavior

- Text search is biased to a 45 km circle around Ulaanbaatar and returns at most five results.
- Choose both locations from Google results (or use current location for the origin) to draw a route. Without a key or a selection, the demo flow continues with typed text and fixture distances.
- All passenger and driver trip screens show the selected route; the illustrated map is only the fallback for unsupported platforms.
- Routes API computes traffic-aware driving distance, duration, and encoded route geometry.
- Distance and duration are displayed before driver matching and carried through the passenger screens.
- Demo fare is recalculated from the returned road distance. Production fare remains server-authoritative.
