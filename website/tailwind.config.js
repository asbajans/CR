import typography from '@tailwindcss/typography';

/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        background: '#0b1220',
        foreground: '#eef6ff',
        card: 'rgba(17, 27, 45, 0.6)',
        border: 'rgba(56, 189, 248, 0.18)',
        input: 'rgba(255, 255, 255, 0.15)',
        ring: '#38bdf8',
        glow: '#0ea5e9',
        primary: {
          DEFAULT: '#38bdf8',
          foreground: '#0b1220',
        },
        secondary: {
          DEFAULT: '#101a2e',
          foreground: '#eef6ff',
        },
        muted: {
          DEFAULT: '#0f192c',
          foreground: '#8fa6c4',
        },
        accent: {
          DEFAULT: '#7de1f5',
          foreground: '#0b1220',
        },
        destructive: {
          DEFAULT: '#f87171',
          foreground: '#0b1220',
        },
      },
      fontFamily: {
        sans: ['Inter', 'sans-serif'],
        display: ['"Space Grotesk"', 'sans-serif'],
      },
    },
  },
  plugins: [typography],
};
