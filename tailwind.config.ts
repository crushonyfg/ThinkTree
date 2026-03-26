import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./app/**/*.{ts,tsx}",
    "./components/**/*.{ts,tsx}",
    "./store/**/*.{ts,tsx}",
    "./lib/**/*.{ts,tsx}"
  ],
  theme: {
    extend: {
      colors: {
        ink: "#101418",
        mist: "#eff3ea",
        pine: "#26413c",
        moss: "#6d8b74",
        clay: "#c4a484",
        paper: "#f8f6f1",
        signal: "#d66a4e"
      },
      boxShadow: {
        panel: "0 12px 40px rgba(16, 20, 24, 0.08)"
      },
      fontFamily: {
        sans: ["'Segoe UI'", "sans-serif"],
        serif: ["Georgia", "serif"]
      }
    }
  },
  plugins: []
};

export default config;
