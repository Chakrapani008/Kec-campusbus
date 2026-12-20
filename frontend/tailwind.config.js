/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        display: ['"Bricolage Grotesque"', '"Space Grotesk"', 'sans-serif'],
        sans: ['"Space Grotesk"', '"Bricolage Grotesque"', 'sans-serif'],
      },
      colors: {
        kec: {
          bg: '#FAFBF1',
          darkBg: '#141414',
          darkCard: '#1F1F1F',
          yellow: '#FFDF00',
          blue: '#A2DCF3',
          green: '#B9EFA5',
          pink: '#FFA1AD',
          ink: '#111111',
        },
      },
    },
  },
  plugins: [],
};
