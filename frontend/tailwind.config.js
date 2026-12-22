/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      fontFamily: {
        sans: ['"Inter"', "system-ui", "-apple-system", "Segoe UI", "sans-serif"],
        display: ['"Plus Jakarta Sans"', '"Inter"', "system-ui", "sans-serif"],
        mono: ['"JetBrains Mono"', "ui-monospace", "SFMono-Regular", "monospace"],
      },
      colors: {
        paper: {
          50: "#F8FAFC",
          100: "#F1F5F9",
          200: "#E2E8F0",
        },
        obsidian: {
          950: "#030712",
          900: "#090F1E",
          850: "#0F172A",
          800: "#172036",
        },
        brand: {
          50: "#EEF2FF",
          100: "#E0E7FF",
          200: "#C7D2FE",
          400: "#818CF8",
          500: "#6366F1",
          600: "#4F46E5",
          700: "#4338CA",
          800: "#3730A3",
        },
      },
      boxShadow: {
        card: "0 1px 2px rgba(3, 7, 18, 0.05), 0 8px 24px -6px rgba(3, 7, 18, 0.08)",
        elevated: "0 20px 50px -12px rgba(3, 7, 18, 0.25), 0 8px 20px -6px rgba(79, 70, 229, 0.14)",
        glow: "0 0 40px -8px rgba(99, 102, 241, 0.35)",
      },
    },
  },
  plugins: [],
};
