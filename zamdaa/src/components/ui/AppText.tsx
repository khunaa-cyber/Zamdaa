import { Text, TextProps, TextStyle } from 'react-native';
import { colors, typography } from '@/theme/tokens';

type Props = TextProps & { tone?: 'primary' | 'secondary' | 'inverse'; weight?: TextStyle['fontWeight']; size?: number };
export function AppText({ tone = 'primary', weight = '400', size = typography.body, style, ...props }: Props) {
  const color = tone === 'inverse' ? colors.surface : tone === 'secondary' ? colors.textSecondary : colors.textPrimary;
  return <Text {...props} style={[{ color, fontWeight: weight, fontSize: size, lineHeight: Math.round(size * 1.35) }, style]} />;
}
