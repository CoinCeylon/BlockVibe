/**
 * Centralized design tokens mirroring the Tailwind @theme configuration in src/index.css.
 * Useful for programmatic consumers such as Recharts or dynamic SVG components.
 */
export const THEME_COLORS = {
  primaryNavy: '#0F172A',
  darkNavy: '#020617',
  primaryEmerald: '#10B981',
  darkEmerald: '#059669',
  accentBlue: '#2563EB',
  lightBackground: '#F8FAFC',
  cardBackground: '#FFFFFF',
  secondaryText: '#64748B',
  border: '#E2E8F0',
} as const
