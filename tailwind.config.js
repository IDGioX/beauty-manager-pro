// Le sfumature dell'accento derivano da --color-primary: seguono il centro e il tema
const tint = (pct) => `color-mix(in srgb, var(--color-primary) ${pct}%, var(--card-bg))`;
const shade = (pct) => `color-mix(in srgb, var(--color-primary) ${pct}%, black)`;

/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        primary: {
          50: tint(8),
          100: tint(14),
          200: tint(24),
          300: tint(42),
          400: tint(72),
          500: 'var(--color-primary)',
          600: shade(90),
          700: shade(78),
          800: shade(66),
          900: shade(54),
        },
        // Grigi neutri di sistema: i text-gray-* sparsi nelle pagine si allineano da soli
        gray: {
          50: '#F9F9FB',
          100: '#F2F2F7',
          200: '#E5E5EA',
          300: '#D1D1D6',
          400: '#98989D',
          500: '#6E6E73',
          600: '#545458',
          700: '#3A3A3C',
          800: '#2C2C2E',
          900: '#1C1C1E',
          950: '#111113',
        },
      },
      fontFamily: {
        sans: ['-apple-system', 'BlinkMacSystemFont', '"SF Pro Text"', '"Segoe UI Variable Text"', '"Segoe UI"', 'system-ui', 'sans-serif'],
        heading: ['-apple-system', 'BlinkMacSystemFont', '"SF Pro Display"', '"Segoe UI Variable Display"', '"Segoe UI"', 'system-ui', 'sans-serif'],
      },
      fontSize: {
        base: ['var(--font-size-base, 15px)', { lineHeight: '1.45' }],
      },
      borderRadius: {
        sheet: 'var(--radius-sheet)',
      },
      boxShadow: {
        soft: 'var(--shadow-float)',
        subtle: '0 0 0 0.5px var(--glass-border)',
        card: '0 0 0 0.5px var(--glass-border), 0 1px 2px rgb(0 0 0 / 0.04)',
        float: 'var(--shadow-float)',
        sheet: 'var(--shadow-sheet)',
      },
      transitionTimingFunction: {
        out: 'var(--ease-out)',
        spring: 'var(--ease-spring)',
      },
    },
  },
  plugins: [],
}
