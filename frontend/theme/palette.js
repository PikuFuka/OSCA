/**
 * Theme-aware color palettes for Tailwind.
 *
 * Every palette shade is exposed as a CSS variable (RGB channels, so opacity
 * modifiers like `bg-blue-50/80` keep working). Each shade has three roles,
 * because one hex value cannot serve every job in dark mode:
 *   - bg   : surfaces and fills  (bg-*, from/via/to-*, ring-offset-*)
 *   - fg   : text and icons      (text-*, fill-*, stroke-*, placeholder-*)
 *   - line : borders and rings   (border-*, divide-*, ring-*, outline-*)
 *
 * In light mode all three roles equal the stock Tailwind value, so existing
 * classes render exactly as before. In dark mode (screen only) the roles map
 * to a designed dark palette: tinted, desaturated surfaces and lighter text.
 */
import defaultColors from 'tailwindcss/colors.js';

/* ---------- tiny color helpers ---------- */
const hexToRgb = (hex) => {
  const h = hex.replace('#', '');
  const full = h.length === 3 ? h.split('').map((c) => c + c).join('') : h;
  const n = parseInt(full, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};
const rgbToHex = (rgb) =>
  '#' + rgb.map((v) => Math.round(Math.min(255, Math.max(0, v))).toString(16).padStart(2, '0')).join('');
const channels = (hex) => hexToRgb(hex).join(' ');

/** Blend `hex` over `base` with weight `w` (0..1) of `hex`. */
const mix = (hex, base, w) => {
  const a = hexToRgb(hex);
  const b = hexToRgb(base);
  return rgbToHex(a.map((v, i) => v * w + b[i] * (1 - w)));
};

/** Pull saturation toward gray by `amount` (0..1) while keeping luminance feel. */
const desaturate = (hex, amount) => {
  const [r, g, b] = hexToRgb(hex);
  const gray = 0.299 * r + 0.587 * g + 0.114 * b;
  return rgbToHex([r, g, b].map((v) => v + (gray - v) * amount));
};

/* ---------- design constants ---------- */
export const DARK = {
  bg: '#0F1115',
  surface: '#161A21',
  elevated: '#1E232C',
};

const SHADES = ['50', '100', '200', '300', '400', '500', '600', '700', '800', '900', '950'];

/**
 * Neutral ramp (slate/gray) for dark mode. Hand-tuned rather than computed:
 * light-end backgrounds become subtle raised surfaces, dark-end backgrounds
 * (tooltips, dark buttons) stay dark but elevated, and text inverts.
 */
const NEUTRAL_DARK = {
  bg: {
    50: '#1A1E26', 100: '#1E232C', 200: '#262C36', 300: '#313844', 400: '#475060',
    500: '#5E6776', 600: '#4A5261', 700: '#384050', 800: '#2C333F', 900: '#252B36', 950: '#1B2029',
  },
  fg: {
    // 50-200 are used as light text on dark panels, so they stay light.
    50: '#F1F3F5', 100: '#E6E8EC', 200: '#D1D5DB', 300: '#646C7A', 400: '#868F9C',
    500: '#9AA3AF', 600: '#AEB5BF', 700: '#C4CAD3', 800: '#D9DDE3', 900: '#E6E8EC', 950: '#EEF0F3',
  },
  line: {
    50: '#1D222A', 100: '#222731', 200: '#2A303B', 300: '#353C48', 400: '#4A5262',
    500: '#5F6878', 600: '#4A5262', 700: '#3A414D', 800: '#2E3440', 900: '#262B35', 950: '#1E232B',
  },
};

/** Dark-mode role values for a chromatic palette, derived from stock shades. */
const accentDark = (c) => {
  const S = DARK.surface;
  const d = (hex, a = 0.12) => desaturate(hex, a);
  return {
    bg: {
      50: mix(c[500], S, 0.1), 100: mix(c[500], S, 0.16), 200: mix(c[500], S, 0.24),
      300: mix(c[400], S, 0.4), 400: d(c[400], 0.15), 500: d(c[500]), 600: d(c[600]),
      700: d(c[700]), 800: mix(c[700], S, 0.55), 900: mix(c[800], S, 0.45), 950: mix(c[900], S, 0.35),
    },
    fg: {
      50: c[50], 100: c[100], 200: d(c[200], 0.08), 300: d(c[300], 0.1), 400: d(c[300], 0.1),
      500: d(c[400], 0.1), 600: d(c[400], 0.1), 700: d(c[300], 0.1), 800: d(c[200], 0.08),
      900: c[100], 950: c[50],
    },
    line: {
      50: mix(c[500], S, 0.14), 100: mix(c[500], S, 0.2), 200: mix(c[500], S, 0.3),
      300: mix(c[500], S, 0.45), 400: d(c[400], 0.15), 500: d(c[500]), 600: d(c[500]),
      700: d(c[600]), 800: mix(c[700], S, 0.6), 900: mix(c[800], S, 0.5), 950: mix(c[900], S, 0.4),
    },
  };
};

const ACCENTS = [
  'red', 'orange', 'amber', 'yellow', 'lime', 'green', 'emerald', 'teal', 'cyan',
  'sky', 'blue', 'indigo', 'violet', 'purple', 'fuchsia', 'pink', 'rose',
];
const ROLES = ['bg', 'fg', 'line'];

/**
 * Brand colors used across the app (formerly hard-coded hex values).
 * light = stock value for every role; dark = per-role values.
 */
const BRAND = {
  // iOS system blue (#007aff): fills / accents
  systemBlue: { light: '#007AFF', dark: { bg: '#2F74DE', fg: '#7DB0FA', line: '#4A8AEA' } },
  // Accessible primary (#0066d6): buttons and links
  primary: { light: '#0066D6', dark: { bg: '#2F6FD6', fg: '#82B2F8', line: '#4A86E6' } },
  'primary-hover': { light: '#0055B8', dark: { bg: '#3D7DE3', fg: '#A3C6FA', line: '#5B95EE' } },
  'brand-navy': { light: '#1E3A8A', dark: { bg: '#24345E', fg: '#A9C1F2', line: '#3A4F86' } },
  'brand-accent': { light: '#E87722', dark: { bg: '#C9692A', fg: '#F2A66B', line: '#C9692A' } },
};

const varName = (key, shade, role) => `--c-${key}${shade ? `-${shade}` : ''}-${role}`;
const ref = (key, shade, role) => `rgb(var(${varName(key, shade, role)}) / <alpha-value>)`;

/* ---------- CSS variable blocks ---------- */
const lightVars = {};
const darkVars = {};

// Neutrals: gray shares slate's variables.
SHADES.forEach((s) => {
  ROLES.forEach((role) => {
    lightVars[varName('slate', s, role)] = channels(defaultColors.slate[s]);
    darkVars[varName('slate', s, role)] = channels(NEUTRAL_DARK[role][s]);
  });
});

// White surfaces/borders (text-white stays a true light color).
lightVars[varName('white', '', 'bg')] = '255 255 255';
lightVars[varName('white', '', 'line')] = '255 255 255';
darkVars[varName('white', '', 'bg')] = channels(DARK.surface);
darkVars[varName('white', '', 'line')] = channels(DARK.surface);

ACCENTS.forEach((name) => {
  const stock = defaultColors[name];
  const dark = accentDark(stock);
  SHADES.forEach((s) => {
    ROLES.forEach((role) => {
      lightVars[varName(name, s, role)] = channels(stock[s]);
      darkVars[varName(name, s, role)] = channels(dark[role][s]);
    });
  });
});

Object.entries(BRAND).forEach(([key, v]) => {
  ROLES.forEach((role) => {
    lightVars[varName(key, '', role)] = channels(v.light);
    darkVars[varName(key, '', role)] = channels(v.dark[role]);
  });
});

/* ---------- Tailwind color maps per role ---------- */
const semantic = (role) => ({
  canvas: 'rgb(var(--bg) / <alpha-value>)',
  surface: {
    DEFAULT: 'rgb(var(--surface) / <alpha-value>)',
    elevated: 'rgb(var(--surface-elevated) / <alpha-value>)',
  },
  line: 'rgb(var(--border) / <alpha-value>)',
  fg: {
    DEFAULT: 'rgb(var(--text) / <alpha-value>)',
    muted: 'rgb(var(--text-muted) / <alpha-value>)',
  },
  muted: 'rgb(var(--text-muted) / <alpha-value>)',
  success: 'rgb(var(--success) / <alpha-value>)',
  warning: 'rgb(var(--warning) / <alpha-value>)',
  danger: 'rgb(var(--danger) / <alpha-value>)',
  focus: 'rgb(var(--ring) / <alpha-value>)',
  ...Object.fromEntries(Object.keys(BRAND).map((key) => [key, ref(key, '', role)])),
  'primary-contrast': 'rgb(var(--primary-contrast) / <alpha-value>)',
  // Legacy `brand.*` keys from the original config.
  brand: {
    primary: ref('systemBlue', '', role),
    navy: ref('brand-navy', '', role),
    accent: ref('brand-accent', '', role),
  },
});

const buildRole = (role) => {
  const map = {
    ...semantic(role),
    slate: Object.fromEntries(SHADES.map((s) => [s, ref('slate', s, role)])),
    gray: Object.fromEntries(SHADES.map((s) => [s, ref('slate', s, role)])),
  };
  ACCENTS.forEach((name) => {
    map[name] = Object.fromEntries(SHADES.map((s) => [s, ref(name, s, role)]));
  });
  // White only becomes a token for surfaces and borders.
  if (role !== 'fg') map.white = ref('white', '', role);
  return map;
};

export const roleColors = {
  bg: buildRole('bg'),
  fg: buildRole('fg'),
  line: buildRole('line'),
};

/** Selectors that always render in the light palette (print sheets, ID cards). */
export const FORCE_LIGHT_SELECTORS = [
  '.force-light',
  '.report-a4-sheet',
  '.batch-print-sheet',
  '.id-print-sheet',
  '.id-card-preview',
  '.print-container',
];

/** Tailwind plugin body: emits the palette variables. */
export const paletteBase = ({ addBase }) => {
  // Light values on :root and on force-light scopes. A scope's own declaration
  // beats the inherited dark value, so no extra dark-mode override is needed.
  addBase({
    [[':root', ...FORCE_LIGHT_SELECTORS].join(', ')]: lightVars,
  });
  // Dark values apply on screen only, so printing always uses the light palette.
  addBase({
    '@media screen': {
      ':root[data-theme="dark"]': darkVars,
    },
  });
};

export const __test = { mix, desaturate, hexToRgb, lightVars, darkVars };
