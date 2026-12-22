export const colors = {
  primary: '#159A55',
  primaryPressed: '#0E7E43',
  primaryDark: '#0C2C21',
  background: '#F8F7FE',
  surface: '#FFFFFF',
  surfaceMuted: '#F4F2FF',
  textPrimary: '#1B1B24',
  textSecondary: '#5F5D6B',
  accent: '#F4B41A',
  highlight: '#D0FA42',
  highlightSoft: '#F4FBD9',
  textOnDarkMuted: '#A9B8B0',
  danger: '#BA1A1A',
  border: '#E9E7F1',
  mint: '#DCFCE7',
  mintStrong: '#CBEBD8',
  warningSoft: '#FFF3CE',
  dangerSoft: '#FCE8E8',
  mapBackground: '#EDF6EA',
  mapBuilding: '#CFE8D2',
  mapBuildingLight: '#E8F3E8',
  mapBuildingMuted: '#DCECDC',
  mapBuildingTop: '#F7FBF6',
  mapBuildingStrong: '#B9DFBE',
  // Passenger palette: lime action, deep indigo selection, lavender surfaces
  indigo: '#3525CD',
  indigoBright: '#4F46E5',
  indigoSoft: '#F4F2FF',
  indigoLine: '#C3C0F5',
  indigoTint: '#F4F2FF',
  accentSoft: '#FEF0C3',
  brown: '#9A3412',
  routeLine: '#C2541B',
  handle: '#C7C4D8',
  ink: '#151515',
  chipMuted: '#F4F2FF',
  overlay: 'rgba(12, 44, 33, 0.54)',
  /** Disabled buttons: grey surface with dark text (≥ 4.5:1), never a faded brand colour. */
  disabled: '#E4E2EA',
  disabledText: '#5F5D6B',
  /** Outline of empty controls (stars, code boxes), ≥ 3:1 on white. */
  controlLine: '#8A8797',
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
  lime: '#D0FA42',
  limePressed: '#BCE632',
  limeSoft: '#F4FBDA',
  limeBorder: '#DDEFA0',
  ink: '#12121A',
  inkSoft: '#2A2D29',
  indigo: '#3525CD',
  indigoBright: '#4F46E5',
  indigoSoft: '#F4F2FF',
  indigoBorder: '#C3C0F5',
  success: '#0B9E43',
  successSoft: '#DCFCE7',
  amber: '#8A3B12',
  amberSoft: '#FEF0C3',
  danger: '#BA1A1A',
  page: '#FFFFFF',
  sheet: '#FFFFFF',
  card: '#FFFFFF',
  cardMuted: '#F4F2FF',
  line: '#E9E7F1',
  handle: '#C7C4D8',
  text: '#1B1B24',
  muted: '#5F5D6B',
  mapLand: '#F4F3ED',
  mapArterial: '#FAD289',
  mapPark: '#DCEAD2',
  mapWater: '#B0D2EE',
} as const;
