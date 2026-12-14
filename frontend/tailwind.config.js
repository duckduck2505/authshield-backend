/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: ['"Be Vietnam Pro"', '"Plus Jakarta Sans"', 'system-ui', '-apple-system', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },
      colors: {
        edu: {
          canvas: '#F4F8FD',
          surface: '#FFFFFF',
          ice: '#EFF6FF',
          'ice-soft': '#F8FBFF',
          border: '#DCE7F5',
          'border-soft': '#E2E8F0',
          ink: '#0F172A',
          body: '#334155',
          muted: '#64748B',
          primary: '#2563EB',
          'primary-hover': '#1D4ED8',
          sky: '#0284C7',
          'sky-soft': '#E0F2FE',
          teal: '#0D9488',
        },
        shield: {
          50: '#F0F9FF',
          100: '#E0F2FE',
          500: '#0284C7',
          600: '#0369A1',
          700: '#075985',
          900: '#0C4A6E',
        },
      },
      boxShadow: {
        card: '0 1px 3px rgba(15, 23, 42, 0.04), 0 4px 14px rgba(37, 99, 235, 0.04)',
        'card-hover': '0 4px 16px rgba(37, 99, 235, 0.08)',
      },
    },
  },
  plugins: [],
};
