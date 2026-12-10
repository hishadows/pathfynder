/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        'bg': 'rgb(var(--c-bg) / <alpha-value>)',
        'surface': 'rgb(var(--c-surface) / <alpha-value>)',
        'surface2': 'rgb(var(--c-surface2) / <alpha-value>)',
        'surface3': 'rgb(var(--c-surface3) / <alpha-value>)',
        'border': 'rgb(var(--c-border) / <alpha-value>)',
        'border2': 'rgb(var(--c-border2) / <alpha-value>)',
        'accent': 'rgb(var(--c-accent) / <alpha-value>)',
        'green': 'rgb(var(--c-green) / <alpha-value>)',
        'amber': 'rgb(var(--c-amber) / <alpha-value>)',
        'red': 'rgb(var(--c-red) / <alpha-value>)',
        'purple': 'rgb(var(--c-purple) / <alpha-value>)',
        'cyan': 'rgb(var(--c-cyan) / <alpha-value>)',
        'txt': 'rgb(var(--c-txt) / <alpha-value>)',
        'txt-dim': 'rgb(var(--c-txt-dim) / <alpha-value>)',
        'txt-muted': 'rgb(var(--c-txt-muted) / <alpha-value>)',
      },
      fontFamily: {
        display: ['Space Grotesk', 'sans-serif'],
        body: ['Inter', 'sans-serif'],
      },
    },
  },
  plugins: [],
}
