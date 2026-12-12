/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx,js,jsx}'],
  theme: {
    extend: {
      colors: {
        ivory: '#FAFCFA',
        surface: {
          DEFAULT: '#FFFFFF',
          secondary: '#EFF4F0',
          muted: '#F6F8F5',
        },
        brand: {
          DEFAULT: '#087F5B',
          hover: '#066B4D',
          light: '#E7F5EE',
          soft: '#D5EDE1',
        },
        forest: {
          DEFAULT: '#064E3B',
          dark: '#052E25',
          muted: '#145C48',
        },
        ink: {
          DEFAULT: '#102A21',
          secondary: '#53665E',
          muted: '#82948B',
        },
        hairline: {
          DEFAULT: '#E3EBE5',
          strong: '#C8D6CD',
        },
      },
      borderRadius: {
        sm: '6px',
        md: '10px',
        lg: '14px',
        xl: '20px',
        '2xl': '24px',
      },
      boxShadow: {
        soft: '0 1px 3px rgba(5, 46, 37, 0.04), 0 4px 12px rgba(5, 46, 37, 0.03)',
        card: '0 4px 20px rgba(5, 46, 37, 0.05), 0 1px 3px rgba(5, 46, 37, 0.04)',
        elevated: '0 20px 50px rgba(5, 46, 37, 0.11)',
      },
    },
  },
  plugins: [],
};
