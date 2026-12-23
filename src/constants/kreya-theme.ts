export const palette = {
  canvas: '#FAF8F3',
  white: '#FFFFFF',
  ink: '#18251F',
  muted: '#66736C',
  green: '#164C3A',
  greenSoft: '#E2F0E9',
  mint: '#8ED6B6',
  coral: '#F06A4F',
  peach: '#FDE8DF',
  sand: '#F1EBDD',
  yellow: '#F4C95D',
  blue: '#3976C4',
  blueSoft: '#E5EFFB',
  line: '#E5E2DA',
  danger: '#B8403A',
  plum: '#332D58',
  lilac: '#C8BFFF',
  live: '#E5484D',
  liveSoft: '#FDE4E4',
} as const;

/** Ombre douce pour les cartes : donne du relief sans alourdir. */
export const softShadow = '0 6px 18px rgba(24, 37, 31, 0.07)';

/** Couleurs chaudes pour les avatars, choisies selon le nom. */
export const avatarColors = [
  { background: '#FDE8DF', text: '#B4462F' },
  { background: '#E2F0E9', text: '#164C3A' },
  { background: '#E5EFFB', text: '#2B5C9A' },
  { background: '#F4E7F3', text: '#7A3E72' },
  { background: '#FBF0D2', text: '#8A6410' },
  { background: '#E7E4FB', text: '#4B3FA0' },
] as const;

export const layout = {
  maxWidth: 760,
  pagePadding: 20,
} as const;
