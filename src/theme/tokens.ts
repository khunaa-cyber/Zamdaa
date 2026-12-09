export const colors = {
  primary: '#159A55',
  primaryPressed: '#0E7E43',
  primaryDark: '#0C2C21',
  background: '#F3F0E7',
  surface: '#FFFFFF',
  surfaceMuted: '#F8F6F0',
  textPrimary: '#12251E',
  textSecondary: '#67736C',
  accent: '#F4B41A',
  highlight: '#D6F55B',
  highlightSoft: '#F4FBD9',
  textOnDarkMuted: '#A9B8B0',
  danger: '#D94343',
  border: '#E4E6E1',
  mint: '#E8F6ED',
  mintStrong: '#CBEBD8',
  warningSoft: '#FFF3CE',
  dangerSoft: '#FCE8E8',
  mapBackground: '#EDF6EA',
  mapBuilding: '#CFE8D2',
  mapBuildingLight: '#E8F3E8',
  mapBuildingMuted: '#DCECDC',
  mapBuildingTop: '#F7FBF6',
  mapBuildingStrong: '#B9DFBE',
  // steppe·ride passenger palette
  indigo: '#5B5BD6',
  indigoSoft: '#EEEDFC',
  indigoLine: '#B4B3EE',
  indigoTint: '#F6F6FE',
  accentSoft: '#FDF1DC',
  ink: '#151515',
  chipMuted: '#F2F1EE',
  overlay: 'rgba(12, 44, 33, 0.54)',
  transparent: 'transparent',
} as const;

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
  xxxl: 32,
} as const;

export const radii = { sm: 8, md: 12, lg: 18, xl: 24, pill: 999 } as const;

export const typography = {
  caption: 11,
  bodySmall: 12,
  body: 14,
  bodyLarge: 16,
  title: 22,
  display: 30,
} as const;

export const iconSizes = { sm: 16, md: 20, lg: 24, xl: 32 } as const;

export const shadows = {
  card: {
    shadowColor: colors.primaryDark,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.07,
    shadowRadius: 12,
    elevation: 2,
  },
} as const;

/** Driver mode palette: lime action, indigo selection/price, warm street map. */
export const driverColors = {
  lime: '#D7F36B',
  limePressed: '#C6E655',
  limeSoft: '#F4FBDA',
  limeBorder: '#DDEFA0',
  ink: '#121411',
  inkSoft: '#2A2D29',
  indigo: '#5B4CE6',
  indigoSoft: '#EEECFD',
  indigoBorder: '#CFC9F8',
  success: '#2E9E5B',
  successSoft: '#E4F4EA',
  amber: '#B26A00',
  amberSoft: '#FFF0D4',
  danger: '#D94343',
  page: '#F6F5F1',
  sheet: '#FFFFFF',
  card: '#FFFFFF',
  cardMuted: '#F4F4F2',
  line: '#E9E8E3',
  text: '#121411',
  muted: '#6C706B',
  mapLand: '#F3EEE5',
  mapBlock: '#EAE4D8',
  mapMinor: '#F8E4C2',
  mapArterial: '#EDB396',
  mapPark: '#DCEAD2',
  mapWater: '#B7D6EE',
} as const;
