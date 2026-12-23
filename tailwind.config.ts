import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        charcoal: "#0B0D10",
        signal: "#F59E0B",
        crimson: "#EF4444",
        telemetry: "#06B6D4",
        cmd: {
          bg: "#0B0D10",
          panel: "#11161E",
          card: "#161D27",
          elevated: "#1D2634",
          border: "#263244",
          accent: "#F59E0B",
        },
      },
      fontFamily: {
        mono: ["ui-monospace", "SFMono-Regular", "Menlo", "Monaco", "Consolas", "monospace"],
      },
    },
  },
  plugins: [],
};

export default config;
