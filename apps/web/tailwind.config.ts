import type { Config } from 'tailwindcss'

const config: Config = {
  content: [
    './app/**/*.{ts,tsx}',
    './components/**/*.{ts,tsx}',
    './hooks/**/*.{ts,tsx}',
  ],
  theme: {
    extend: {
      colors: {
        surface: {
          DEFAULT: '#0f1117',
          raised: '#1a1d27',
          overlay: '#252836',
        },
        accent: {
          DEFAULT: '#5b6cf9',
          hover: '#4a5be8',
        },
      },
      keyframes: {
        'mouth-talk': {
          '0%, 100%': { ry: '3' },
          '50%': { ry: '14' },
        },
        'pulse-ring': {
          '0%': { transform: 'scale(1)', opacity: '0.8' },
          '100%': { transform: 'scale(1.5)', opacity: '0' },
        },
      },
      animation: {
        'mouth-talk': 'mouth-talk 0.18s ease-in-out infinite',
        'pulse-ring': 'pulse-ring 1s cubic-bezier(0.24, 0, 0.38, 1) infinite',
      },
    },
  },
  plugins: [],
}

export default config
