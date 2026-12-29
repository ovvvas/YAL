import type { AccentPreset } from '../types';

export const ACCENT_PRESETS: AccentPreset[] = [
  {
    id: 'vermilion',
    hex: '#EA580C',
    hoverHex: '#C2410C',
    softLight: 'rgba(234, 88, 12, 0.10)',
    softDark: 'rgba(234, 88, 12, 0.20)',
    ring: 'rgba(234, 88, 12, 0.35)',
    foreground: '#FFFFFF',
    labelKey: 'accent.vermilion',
  },
  {
    id: 'emerald',
    hex: '#059669',
    hoverHex: '#047857',
    softLight: 'rgba(5, 150, 105, 0.10)',
    softDark: 'rgba(5, 150, 105, 0.20)',
    ring: 'rgba(5, 150, 105, 0.35)',
    foreground: '#FFFFFF',
    labelKey: 'accent.emerald',
  },
  {
    id: 'cobalt',
    hex: '#2563EB',
    hoverHex: '#1D4ED8',
    softLight: 'rgba(37, 99, 235, 0.10)',
    softDark: 'rgba(37, 99, 235, 0.22)',
    ring: 'rgba(37, 99, 235, 0.35)',
    foreground: '#FFFFFF',
    labelKey: 'accent.cobalt',
  },
  {
    id: 'crimson',
    hex: '#DC2626',
    hoverHex: '#B91C1C',
    softLight: 'rgba(220, 38, 38, 0.10)',
    softDark: 'rgba(220, 38, 38, 0.20)',
    ring: 'rgba(220, 38, 38, 0.35)',
    foreground: '#FFFFFF',
    labelKey: 'accent.crimson',
  },
  {
    id: 'amber',
    hex: '#D97706',
    hoverHex: '#B45309',
    softLight: 'rgba(217, 119, 6, 0.12)',
    softDark: 'rgba(217, 119, 6, 0.22)',
    ring: 'rgba(217, 119, 6, 0.35)',
    foreground: '#FFFFFF',
    labelKey: 'accent.amber',
  },
  {
    id: 'violet',
    hex: '#7C3AED',
    hoverHex: '#6D28D9',
    softLight: 'rgba(124, 58, 237, 0.10)',
    softDark: 'rgba(124, 58, 237, 0.22)',
    ring: 'rgba(124, 58, 237, 0.35)',
    foreground: '#FFFFFF',
    labelKey: 'accent.violet',
  },
];

export function findAccentPreset(hex: string): AccentPreset {
  const normalized = hex.toUpperCase();
  return (
    ACCENT_PRESETS.find((preset) => preset.hex.toUpperCase() === normalized) ?? ACCENT_PRESETS[0]
  );
}
