/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        // Rename nested colors to flat structure for better Tailwind v4 compatibility
        'primary-bg': "#0A0C0F",
        'secondary-bg': "#111418",
        'safe': "#00FF88",
        'fail': "#FF3B3B",
        'warning': "#FFAA00",
        'neutral': "#3B9EFF",
        'primary-text': "#E8EDF2",
        'muted-text': "#556070",
        'mono-text': "#7FDBCA",
        'default-border': "#1E2530",
      },
      fontFamily: {
        heading: ["Syne", "Space Mono", "sans-serif"],
        body: ["DM Sans", "Neue Haas Grotesk", "sans-serif"],
        mono: ["JetBrains Mono", "monospace"],
      },
      fontSize: {
        xs: ["12px", { lineHeight: "16px" }],
        sm: ["14px", { lineHeight: "20px" }],
        base: ["16px", { lineHeight: "24px" }],
        lg: ["18px", { lineHeight: "28px" }],
        xl: ["20px", { lineHeight: "28px" }],
        "2xl": ["24px", { lineHeight: "32px" }],
        "3xl": ["30px", { lineHeight: "36px" }],
        "4xl": ["36px", { lineHeight: "44px" }],
      },
      keyframes: {
        pulse: {
          "0%, 100%": { opacity: "1" },
          "50%": { opacity: "0.5" },
        },
        "pulse-slow": {
          "0%, 100%": { opacity: "1" },
          "50%": { opacity: "0.3" },
        },
        "glow-red": {
          "0%, 100%": { boxShadow: "0 0 0 0 rgba(255, 59, 59, 0.7)" },
          "50%": { boxShadow: "0 0 0 10px rgba(255, 59, 59, 0)" },
        },
        "glow-green": {
          "0%, 100%": { boxShadow: "0 0 0 0 rgba(0, 255, 136, 0.7)" },
          "50%": { boxShadow: "0 0 0 10px rgba(0, 255, 136, 0)" },
        },
        "slide-up": {
          "0%": { transform: "translateY(100%)", opacity: "0" },
          "100%": { transform: "translateY(0)", opacity: "1" },
        },
        "slide-in-right": {
          "0%": { transform: "translateX(100%)", opacity: "0" },
          "100%": { transform: "translateX(0)", opacity: "1" },
        },
        "assemble": {
          "0%": { opacity: "0", transform: "scale(0)" },
          "100%": { opacity: "1", transform: "scale(1)" },
        },
      },
      animation: {
        "pulse": "pulse 2s cubic-bezier(0.4, 0, 0.6, 1) infinite",
        "pulse-slow": "pulse-slow 3s cubic-bezier(0.4, 0, 0.6, 1) infinite",
        "glow-red": "glow-red 2s infinite",
        "glow-green": "glow-green 2s infinite",
        "slide-up": "slide-up 0.2s ease-in",
        "slide-in-right": "slide-in-right 0.3s ease-out",
        "assemble": "assemble 0.5s cubic-bezier(0.34, 1.56, 0.64, 1)",
      },
      boxShadow: {
        "glow-green": "0 0 20px rgba(0, 255, 136, 0.3), inset 0 0 20px rgba(0, 255, 136, 0.1)",
        "glow-red": "0 0 20px rgba(255, 59, 59, 0.3), inset 0 0 20px rgba(255, 59, 59, 0.1)",
        "glow-amber": "0 0 20px rgba(255, 170, 0, 0.3), inset 0 0 20px rgba(255, 170, 0, 0.1)",
      },
    },
  },
  plugins: [],
}
