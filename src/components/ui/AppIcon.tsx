import { SymbolView, type SymbolViewProps } from 'expo-symbols';
import type { ColorValue } from 'react-native';

import { colors } from '@/theme/tokens';

/** SF Symbols on iOS, Material Symbols on Android and web. Both work in Expo Go. */
const icons = {
  back: { ios: 'chevron.left', android: 'chevron_left', web: 'chevron_left' },
  forward: { ios: 'chevron.right', android: 'chevron_right', web: 'chevron_right' },
  home: { ios: 'house', android: 'home', web: 'home' },
  work: { ios: 'briefcase', android: 'work', web: 'work' },
  bookmark: { ios: 'bookmark', android: 'bookmark', web: 'bookmark' },
  bell: { ios: 'bell', android: 'notifications', web: 'notifications' },
  person: { ios: 'person', android: 'person', web: 'person' },
  people: { ios: 'person.2', android: 'group', web: 'group' },
  addPerson: { ios: 'person.badge.plus', android: 'person_add', web: 'person_add' },
  search: { ios: 'magnifyingglass', android: 'search', web: 'search' },
  swap: { ios: 'arrow.up.arrow.down', android: 'swap_vert', web: 'swap_vert' },
  locate: { ios: 'scope', android: 'my_location', web: 'my_location' },
  pin: { ios: 'mappin.and.ellipse', android: 'location_on', web: 'location_on' },
  bus: { ios: 'bus', android: 'directions_bus', web: 'directions_bus' },
  bolt: { ios: 'bolt', android: 'bolt', web: 'bolt' },
  clock: { ios: 'clock', android: 'schedule', web: 'schedule' },
  walk: { ios: 'figure.walk', android: 'directions_walk', web: 'directions_walk' },
  star: { ios: 'star.fill', android: 'star', web: 'star' },
  starEmpty: { ios: 'star', android: 'star_border', web: 'star_border' },
  info: { ios: 'info.circle', android: 'info', web: 'info' },
  code: { ios: 'rectangle.and.pencil.and.ellipsis', android: 'pin', web: 'pin' },
  close: { ios: 'xmark', android: 'close', web: 'close' },
  check: { ios: 'checkmark', android: 'check', web: 'check' },
  phone: { ios: 'phone', android: 'call', web: 'call' },
  chart: { ios: 'chart.bar.fill', android: 'bar_chart', web: 'bar_chart' },
  money: { ios: 'banknote', android: 'payments', web: 'payments' },
  flag: { ios: 'flag', android: 'flag', web: 'flag' },
  car: { ios: 'car', android: 'directions_car', web: 'directions_car' },
  idCard: { ios: 'person.text.rectangle', android: 'badge', web: 'badge' },
  history: { ios: 'clock.arrow.circlepath', android: 'history', web: 'history' },
  edit: { ios: 'pencil', android: 'edit', web: 'edit' },
  leaf: { ios: 'leaf', android: 'eco', web: 'eco' },
  warning: { ios: 'exclamationmark.triangle', android: 'warning', web: 'warning' },
  document: { ios: 'doc.text', android: 'description', web: 'description' },
  logout: { ios: 'rectangle.portrait.and.arrow.right', android: 'logout', web: 'logout' },
  eye: { ios: 'eye', android: 'visibility', web: 'visibility' },
  eyeSlash: { ios: 'eye.slash', android: 'visibility_off', web: 'visibility_off' },
  arrowUp: { ios: 'arrow.up', android: 'arrow_upward', web: 'arrow_upward' },
  hourglass: { ios: 'hourglass', android: 'hourglass_empty', web: 'hourglass_empty' },
  shield: { ios: 'checkmark.shield', android: 'verified_user', web: 'verified_user' },
} as const satisfies Record<string, SymbolViewProps['name']>;

export type IconName = keyof typeof icons;

/** Decorative: the surrounding control carries the accessibility label. */
export function AppIcon({ name, size = 20, color = colors.textPrimary }: { name: IconName; size?: number; color?: ColorValue }) {
  return (
    <SymbolView
      name={icons[name]}
      size={size}
      tintColor={color}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{ width: size, height: size }}
    />
  );
}
