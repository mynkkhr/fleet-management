module.exports = {
  prefix: 'tw-',
  corePlugins: {
    preflight: false
  },
  content: ['./index.html', './src/**/*.{js,jsx,ts,tsx}'],
  theme: {
    extend: {
      colors: {
        ground: '#F4F6F8',
        surface: '#FFFFFF',
        ink: '#16202A',
        muted: '#556372',
        line: '#DDE2E7',
        accent: '#0F5C8C',
        overdue: '#A12A1B',
        expiring: '#7A4B00',
        indate: '#0E5C45',
        service: '#234E86'
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', 'sans-serif'],
        heading: ['Space Grotesk', 'Inter', 'sans-serif']
      }
    }
  },
  plugins: []
};
