import type { Config } from 'tailwindcss';

const config: Config = {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        midnight: '#101522',
        navy: '#192235',
        slate: {
          DEFAULT: '#29364B',
          surface: '#1F2A3F',
          hover: '#253248',
          line: '#29364B',
        },
        electric: {
          DEFAULT: '#528BFF',
          hover: '#6699FF',
          muted: 'rgba(82, 139, 255, 0.14)',
        },
        violet: {
          soft: '#9878FF',
          muted: 'rgba(152, 120, 255, 0.14)',
        },
        cyan: {
          atlas: '#54D6D0',
          muted: 'rgba(84, 214, 208, 0.14)',
        },
        offwhite: '#E9EDF5',
        mutedgrey: '#8793A8',
        amber: {
          warn: '#F2B45C',
          muted: 'rgba(242, 180, 92, 0.14)',
        },
        critical: {
          DEFAULT: '#E55353',
          muted: 'rgba(229, 83, 83, 0.14)',
        },
      },
      fontFamily: {
        display: ['"Space Grotesk"', 'system-ui', 'sans-serif'],
        sans: ['Inter', 'system-ui', '-apple-system', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },
      boxShadow: {
        panel: '0 1px 2px 0 rgba(4, 8, 18, 0.45)',
        dialog: '0 20px 48px -12px rgba(4, 8, 18, 0.72)',
      },
      borderRadius: {
        sm: '0.375rem',
        md: '0.5rem',
        lg: '0.625rem',
        xl: '0.75rem',
      },
    },
  },
  plugins: [],
};

export default config;
