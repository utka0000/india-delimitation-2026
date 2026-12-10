/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: { extend: { colors: { ink: '#0f1114', paper: '#f1eeea', signal: '#197a56', lime: '#9af77d', mint: '#29ba74', deep: '#03522d' }, fontFamily: { slab: ['"Roboto Slab"', 'Georgia', 'serif'] } } },
  plugins: [],
};
