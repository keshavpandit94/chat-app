/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        chat: {
          bg: '#060913',
          panel: 'rgba(15, 23, 42, 0.55)',
          bubbleSelf: '#4f46e5',
          bubbleOther: 'rgba(30, 41, 59, 0.6)',
          input: 'rgba(30, 41, 59, 0.5)',
          accent: '#22d3ee',
          subtext: '#94a3b8',
          border: 'rgba(255, 255, 255, 0.08)'
        }
      },
      boxShadow: {
        'glow-accent': '0 0 28px -5px rgba(34, 211, 238, 0.35)',
        'glow-sm': '0 0 16px -3px rgba(99, 102, 241, 0.3)',
        'glow-blue': '0 0 25px -5px rgba(59, 130, 246, 0.35)',
      }
    },
  },
  plugins: [],
}
