/** @type {import('tailwindcss').Config} */
import plugin from 'tailwindcss/plugin.js';
import { roleColors, paletteBase } from './theme/palette.js';

// Motion tokens live in motion/motion.css (CSS vars) + motion/tokens.ts (JS).
// Tailwind's duration/easing scales are remapped onto those tokens so every
// existing `duration-150` / `ease-out` class resolves to the shared system.
const motionDurations = {
  0: '0ms',
  75: 'var(--motion-instant)',
  100: 'var(--motion-fast)',
  150: 'var(--motion-fast)',
  200: 'var(--motion-base)',
  300: 'var(--motion-slow)',
  500: 'var(--motion-page)',
  700: 'var(--motion-emphasis)',
  1000: 'var(--motion-emphasis)',
  DEFAULT: 'var(--motion-fast)',
  instant: 'var(--motion-instant)',
  fast: 'var(--motion-fast)',
  base: 'var(--motion-base)',
  slow: 'var(--motion-slow)',
  page: 'var(--motion-page)',
  emphasis: 'var(--motion-emphasis)',
};

const motionEasings = {
  DEFAULT: 'var(--ease-out)',
  linear: 'linear',
  in: 'var(--ease-in)',
  out: 'var(--ease-out)',
  'in-out': 'var(--ease-in-out)',
  spring: 'var(--ease-spring)',
  standard: 'var(--ease-standard)',
};

export default {
  // `dark:` variants match either `.dark` or `[data-theme="dark"]` on <html>,
  // apply on screen only (print stays light), and skip `.force-light` scopes.
  darkMode: [
    'variant',
    '@media screen { &:is(:where(.dark, [data-theme="dark"]) *):not(.force-light, .force-light *) }',
  ],
  content: [
    './index.html',
    './App.{js,ts,jsx,tsx}',
    './index.{js,ts,jsx,tsx}',
    './components/**/*.{js,ts,jsx,tsx}',
    './context/**/*.{js,ts,jsx,tsx}',
    './features/**/*.{js,ts,jsx,tsx}',
    './services/**/*.{js,ts,jsx,tsx}',
    './shared/**/*.{js,ts,jsx,tsx}',
    './motion/**/*.{js,ts,jsx,tsx}',
    './utils/**/*.{js,ts,jsx,tsx}',
    './hooks/**/*.{js,ts,jsx,tsx}',
  ],
  theme: {
    transitionDuration: motionDurations,
    transitionTimingFunction: motionEasings,
    // Role-aware, theme-reactive palettes (see theme/palette.js). Text-like
    // utilities use the `fg` role, surfaces `bg`, and borders/rings `line`.
    textColor: ({ theme }) => ({ ...theme('colors'), ...roleColors.fg }),
    fill: ({ theme }) => ({ none: 'none', ...theme('colors'), ...roleColors.fg }),
    stroke: ({ theme }) => ({ none: 'none', ...theme('colors'), ...roleColors.fg }),
    placeholderColor: ({ theme }) => ({ ...theme('colors'), ...roleColors.fg }),
    caretColor: ({ theme }) => ({ ...theme('colors'), ...roleColors.fg }),
    accentColor: ({ theme }) => ({ ...theme('colors'), ...roleColors.fg, auto: 'auto' }),
    textDecorationColor: ({ theme }) => ({ ...theme('colors'), ...roleColors.fg }),
    backgroundColor: ({ theme }) => ({ ...theme('colors'), ...roleColors.bg }),
    gradientColorStops: ({ theme }) => ({ ...theme('colors'), ...roleColors.bg }),
    ringOffsetColor: ({ theme }) => ({ ...theme('colors'), ...roleColors.bg }),
    boxShadowColor: ({ theme }) => ({ ...theme('colors'), ...roleColors.bg }),
    borderColor: ({ theme }) => ({
      ...theme('colors'),
      ...roleColors.line,
      DEFAULT: 'rgb(var(--border) / <alpha-value>)',
    }),
    divideColor: ({ theme }) => theme('borderColor'),
    outlineColor: ({ theme }) => ({ ...theme('colors'), ...roleColors.line }),
    ringColor: ({ theme }) => ({
      ...theme('colors'),
      ...roleColors.line,
      DEFAULT: 'rgb(var(--ring) / <alpha-value>)',
    }),
    extend: {
      // Press/hover feedback uses the independent `scale` / `translate`
      // properties, so include them in Tailwind's common transition groups.
      transitionProperty: {
        DEFAULT:
          'color, background-color, border-color, text-decoration-color, fill, stroke, opacity, box-shadow, transform, filter, backdrop-filter, scale, translate',
        colors: 'color, background-color, border-color, text-decoration-color, fill, stroke, scale, translate',
        transform: 'transform, scale, translate',
      },
      fontFamily: {
        sans: ['Noto Sans', 'system-ui', '-apple-system', 'BlinkMacSystemFont', 'Segoe UI', 'Roboto', 'Helvetica Neue', 'Arial', 'sans-serif'],
      },
      borderRadius: {
        'ios-sm': '0.5rem', // Tier 1: buttons, inputs, compact controls (8px)
        'ios': '1rem', // Tier 2: standard cards and panels (16px)
        'ios-lg': '1.5rem', // Tier 3: modals, dialogs, feature cards (24px)
      },
      colors: {
        // Semantic + brand tokens (fg role by default; utilities above remap).
        ...roleColors.fg,
        systemGray: {
          1: '#8e8e93',
          2: '#aeaeb2',
          3: '#c7c7cc',
          4: '#d1d1d6',
          5: '#e5e5ea',
          6: '#f2f2f7',
        },
        systemRed: '#ff3b30',
        systemGreen: '#34c759',
      },
      boxShadow: {
        'ios': '0 2px 12px rgba(0, 0, 0, 0.08), 0 0 1px rgba(0, 0, 0, 0.12)',
        'ios-lg': '0 15px 45px -12px rgba(0, 0, 0, 0.1), 0 0 1px rgba(0, 0, 0, 0.1)',
      },
      backdropBlur: {
        'ios': '20px',
      }
    },
  },
  plugins: [plugin(paletteBase)],
};
