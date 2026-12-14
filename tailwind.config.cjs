/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    './src/renderer/index.html',
    './src/renderer/projector.html',
    './src/renderer/print.html',
    './src/renderer/src/**/*.{ts,tsx}'
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Inter', 'ui-sans-serif', 'system-ui', 'sans-serif'],
        mono: ['JetBrains Mono', 'ui-monospace', 'SFMono-Regular', 'monospace']
      },
      colors: {
        surface: {
          950: '#070b10',
          900: '#0b1118',
          850: '#0f1720',
          800: '#131d28'
        }
      },
      boxShadow: {
        glow: '0 0 0 1px rgba(52, 211, 153, 0.14), 0 20px 70px rgba(0, 0, 0, 0.42)'
      }
    }
  },
  plugins: []
}
