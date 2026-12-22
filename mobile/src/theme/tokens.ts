export const colors = {
  bg: '#070B14',
  surface: '#0D1424',
  card: '#131C2E',
  cardElevated: '#1A253B',
  border: '#1F2C44',
  borderStrong: '#2A3B5B',

  accent: '#7C9BFF',
  accentDark: '#5B7CFA',
  accentSoft: 'rgba(124, 155, 255, 0.16)',

  textPrimary: '#F8FAFC',
  textSecondary: '#94A3B8',
  textMuted: '#64748B',
  textOnAccent: '#070B14',

  success: '#34D399',
  successSoft: 'rgba(52, 211, 153, 0.14)',

  warning: '#FBBF24',
  warningSoft: 'rgba(251, 191, 36, 0.14)',

  danger: '#F87171',
  dangerSoft: 'rgba(248, 113, 113, 0.16)',

  info: '#60A5FA',
  infoSoft: 'rgba(96, 165, 250, 0.16)',

  channels: {
    WHATSAPP: '#25D366',
    INSTAGRAM: '#E1306C',
    MESSENGER: '#0084FF',
    SMS: '#60A5FA',
    EMAIL: '#94A3B8',
    WEBCHAT: '#34D399',
    PBX: '#A78BFA',
  } as Record<string, string>,
};

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
  xxxl: 32,
};

export const radius = {
  sm: 10,
  md: 14,
  lg: 18,
  xl: 24,
  pill: 999,
};

export const typography = {
  titleLg: {
    fontSize: 28,
    fontWeight: '700' as const,
    color: colors.textPrimary,
    letterSpacing: -0.5,
  },
  title: {
    fontSize: 22,
    fontWeight: '700' as const,
    color: colors.textPrimary,
    letterSpacing: -0.3,
  },
  heading: {
    fontSize: 17,
    fontWeight: '600' as const,
    color: colors.textPrimary,
  },
  body: {
    fontSize: 15,
    fontWeight: '400' as const,
    color: colors.textPrimary,
  },
  bodyMedium: {
    fontSize: 15,
    fontWeight: '600' as const,
    color: colors.textPrimary,
  },
  caption: {
    fontSize: 13,
    fontWeight: '400' as const,
    color: colors.textSecondary,
  },
  label: {
    fontSize: 11,
    fontWeight: '700' as const,
    color: colors.textMuted,
    letterSpacing: 1,
    textTransform: 'uppercase' as const,
  },
};
