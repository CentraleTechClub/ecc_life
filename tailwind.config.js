/** @type {import('tailwindcss').Config} */
export default {
  content: ['./resources/views/**/*.blade.php', './resources/js/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        ecc: {
          navy: '#0B3B46',
          'navy-dark': '#072A32',
          'navy-soft': '#1A5360',
          muted: '#4B656D',
          teal: '#0F9D84',
          'teal-dark': '#0B826D',
          'teal-tint': '#E6F5F2',
          'teal-border': '#9ED8CC',
          gold: '#F4C430',
          lavender: '#A799FF',
          canvas: '#F4F7F7',
          surface: '#FFFFFF',
          border: '#CBD5E1',
          'border-strong': '#0B3B46',
          amber: '#92400E',
          'amber-tint': '#FEF6DC',
          'amber-border': '#F4C430',
          danger: '#B91C1C',
          'danger-tint': '#FDF0F0',
          'danger-border': '#F2C4C4',
        },
      },
      fontFamily: {
        display: ['"Plus Jakarta Sans"', 'system-ui', '-apple-system', 'sans-serif'],
        sans: ['"Inter"', 'system-ui', '-apple-system', 'BlinkMacSystemFont', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },
      fontSize: {
        'display-xl': ['clamp(2rem, 4vw, 3.25rem)', { lineHeight: '1.06', letterSpacing: '-0.03em', fontWeight: '800' }],
        'display-lg': ['clamp(1.65rem, 2.8vw, 2.35rem)', { lineHeight: '1.1', letterSpacing: '-0.025em', fontWeight: '800' }],
        'display-md': ['clamp(1.25rem, 1.8vw, 1.5rem)', { lineHeight: '1.2', letterSpacing: '-0.02em', fontWeight: '700' }],
        'display-sm': ['1.125rem', { lineHeight: '1.25', letterSpacing: '-0.015em', fontWeight: '700' }],
        eyebrow: ['0.75rem', { lineHeight: '1.2', letterSpacing: '0.1em', fontWeight: '700' }],
      },
      letterSpacing: {
        editorial: '-0.03em',
        'editorial-sm': '-0.02em',
      },
      borderRadius: {
        pill: '0px',
        card: '0px',
        control: '2px',
      },
      transitionTimingFunction: {
        ecc: 'cubic-bezier(0.2, 0, 0, 1)',
      },
    },
  },
  plugins: [],
};
