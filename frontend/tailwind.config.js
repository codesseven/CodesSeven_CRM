/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        brand: {
          50: '#eef8ff',
          100: '#d9efff',
          200: '#bce2ff',
          300: '#8ed1ff',
          400: '#57b7ff',
          500: '#2d96ff',
          600: '#1575f7',
          700: '#0e5fe4',
          800: '#114cb9',
          900: '#144291',
          950: '#0d2859',
        },
        navy: {
          800: '#0f172a',
          900: '#090d16',
          950: '#040711',
        },
        accent: {
          cyan: '#00d2ff',
          blue: '#0070f3',
        }
      },
    },
  },
  plugins: [],
}
