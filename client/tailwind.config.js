/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        emerald: {
          primary: '#0B3D2E',
          secondary: '#145C43',
        },
        techlifa: {
          bg: '#F7F8F7',
          surface: '#FFFFFF',
          gold: '#C9A86A',
          text: '#17231D',
          muted: '#718078',
          border: '#E3E8E5',
        },
      },
      fontFamily: {
        sans: ['"Plus Jakarta Sans"', 'Inter', 'system-ui', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'ui-monospace', 'monospace'],
      },
      boxShadow: {
        card: '0 1px 3px rgba(11, 61, 46, 0.06), 0 1px 2px rgba(23, 35, 29, 0.04)',
      },
    },
  },
  plugins: [],
};
