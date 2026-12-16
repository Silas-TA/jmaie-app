import type { Config } from "tailwindcss";

const c = (v: string) => `rgb(var(--${v}) / <alpha-value>)`;

const config: Config = {
  content: ["./src/**/*.{ts,tsx}"],
  darkMode: ["class", '[data-theme="dark"]'],
  theme: {
    extend: {
      colors: {
        bg: c("bg"),
        panel: c("panel"),
        raised: c("raised"),
        line: c("line"),
        ink: c("ink"),
        muted: c("muted"),
        accent: c("accent"),
        "accent-soft": c("accent-soft"),
        good: c("good"),
        "good-soft": c("good-soft"),
        bad: c("bad"),
        "bad-soft": c("bad-soft"),
        warn: c("warn"),
      },
      borderRadius: { xl: "12px", "2xl": "16px" },
      boxShadow: { soft: "0 2px 3px rgb(40 40 60 / 0.03)" },
      letterSpacing: { display: "-0.03em" },
    },
  },
  plugins: [],
};
export default config;
