/**
 * Colors.ts
 * Centralized design token system for BdayReminder.
 * Dark-mode first with vibrant purple/violet accent palette.
 */

export const Colors = {
  // Core backgrounds
  background: '#0F0F1A',
  surface: '#1A1A2E',
  surfaceElevated: '#22223B',
  card: '#1E1E35',

  // Brand gradients (used with expo-linear-gradient)
  gradientPrimary: ['#A855F7', '#6366F1'] as const,
  gradientCard: ['#1E1E35', '#16213E'] as const,
  gradientBirthday: ['#F43F5E', '#A855F7'] as const,
  gradientToday: ['#F59E0B', '#EF4444'] as const,
  gradientSoon: ['#10B981', '#06B6D4'] as const,

  // Accent colors
  primary: '#A855F7',       // Purple
  primaryLight: '#C084FC',
  secondary: '#6366F1',     // Indigo
  accent: '#F43F5E',        // Pink/Red for birthday
  success: '#10B981',       // Green
  warning: '#F59E0B',       // Amber
  error: '#EF4444',         // Red

  // Text
  textPrimary: '#F1F1FF',
  textSecondary: '#A0A0C0',
  textMuted: '#6B6B8A',
  textOnGradient: '#FFFFFF',

  // Relation badge colors
  relations: {
    Family:    { bg: '#F43F5E22', text: '#F43F5E', border: '#F43F5E55' },
    Friend:    { bg: '#A855F722', text: '#C084FC', border: '#A855F755' },
    Colleague: { bg: '#06B6D422', text: '#22D3EE', border: '#06B6D455' },
    Partner:   { bg: '#F59E0B22', text: '#FCD34D', border: '#F59E0B55' },
    Other:     { bg: '#6B6B8A22', text: '#A0A0C0', border: '#6B6B8A55' },
  } as Record<string, { bg: string; text: string; border: string }>,

  // Borders & separators
  border: '#2A2A4A',
  borderLight: '#33335A',

  // Tab bar
  tabBarBackground: '#13132A',
  tabBarActive: '#A855F7',
  tabBarInactive: '#4A4A6A',
};

export type RelationType = 'Family' | 'Friend' | 'Colleague' | 'Partner' | 'Other';
export const RELATION_TYPES: RelationType[] = ['Family', 'Friend', 'Colleague', 'Partner', 'Other'];
