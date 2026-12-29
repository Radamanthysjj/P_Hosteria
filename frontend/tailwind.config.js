/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        brand: {
          navy:   '#0b4f9e',
          navy2:  '#083a75',
          teal:   '#06abc7',
          orange: '#fd8712'
        }
      }
    }
  },
  plugins: []
}
