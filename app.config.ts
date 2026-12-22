import type { ConfigContext, ExpoConfig } from 'expo/config';

export default ({ config }: ConfigContext): ExpoConfig => {
  const nativeMapsApiKey = process.env.GOOGLE_MAPS_NATIVE_API_KEY;
  const nativeMapsPlugin: ExpoConfig['plugins'] = nativeMapsApiKey
    ? [[
        'react-native-maps',
        {
          androidGoogleMapsApiKey: nativeMapsApiKey,
          iosGoogleMapsApiKey: nativeMapsApiKey,
        },
      ]]
    : [];

  return {
    ...config,
    name: config.name ?? 'Замдаа',
    slug: config.slug ?? 'zamdaa',
    plugins: [
      ...(config.plugins ?? []),
      [
        'expo-location',
        {
          locationWhenInUsePermission: 'Замдаа эхлэх байршлыг сонгохын тулд таны байршлыг ашиглана.',
        },
      ],
      [
        'expo-image-picker',
        {
          cameraPermission: 'Замдаа жолоочийн баримт, царайны зураг авахад камер ашиглана.',
          photosPermission: 'Замдаа жолоочийн баримтын зураг оруулахад зургийн санг ашиглана.',
          microphonePermission: false,
        },
      ],
      ...nativeMapsPlugin,
    ],
  };
};
