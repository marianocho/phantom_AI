import type { Config } from "tailwindcss";

/**
 * Phantom — paleta monocromática.
 *
 * Direção: preto puro + variações de branco com alfa. Sem cyan/violet/neon.
 * Diferenciação entre setores acontece por intensidade/composição, não cor.
 */
const config: Config = {
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        void: {
          950: "#000000",
          900: "#050507",
          800: "#0a0a0d",
          700: "#101015",
        },
        ink: {
          0: "rgba(255,255,255,1)",
          90: "rgba(255,255,255,0.9)",
          70: "rgba(255,255,255,0.7)",
          50: "rgba(255,255,255,0.5)",
          30: "rgba(255,255,255,0.3)",
          15: "rgba(255,255,255,0.15)",
          8: "rgba(255,255,255,0.08)",
          4: "rgba(255,255,255,0.04)",
        },
      },
      fontFamily: {
        display: ["var(--font-display)", "system-ui", "sans-serif"],
        sans: ["var(--font-sans)", "system-ui", "sans-serif"],
        mono: ["var(--font-mono)", "ui-monospace", "monospace"],
      },
      letterSpacing: {
        wider: "0.05em",
        widest: "0.25em",
      },
      animation: {
        "drift-slow": "drift 24s ease-in-out infinite",
        "rotate-slow": "rotate-slow 80s linear infinite",
        "rotate-rev": "rotate-rev 120s linear infinite",
        "fade-in": "fade-in 1.6s ease-out forwards",
      },
      keyframes: {
        drift: {
          "0%, 100%": { transform: "translate3d(0,0,0)" },
          "50%": { transform: "translate3d(6px,-4px,0)" },
        },
        "rotate-slow": {
          to: { transform: "rotate(360deg)" },
        },
        "rotate-rev": {
          to: { transform: "rotate(-360deg)" },
        },
        "fade-in": {
          "0%": { opacity: "0" },
          "100%": { opacity: "1" },
        },
      },
    },
  },
  plugins: [],
};

export default config;
