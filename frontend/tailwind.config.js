/** @type {import('tailwindcss').Config} */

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
  darkMode: 'class',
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
        'ios': '1.25rem', // Standard iOS card radius (20px)
        'ios-lg': '2.25rem', // Large iOS card radius (36px)
        'ios-sm': '0.75rem', // Small iOS element radius (12px)
      },
      colors: {
        systemGray: {
          1: '#8e8e93',
          2: '#aeaeb2',
          3: '#c7c7cc',
          4: '#d1d1d6',
          5: '#e5e5ea',
          6: '#f2f2f7',
        },
        systemBlue: '#007aff',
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
  plugins: [],
};
