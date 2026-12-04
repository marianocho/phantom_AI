import type { Sector } from "@/lib/sectors";

type Props = {
  icon: Sector["icon"];
  className?: string;
};

/**
 * Glifo SVG de cada setor. Stroke segue `currentColor` — herda a cor do
 * container, então o accent fica nas mãos do `SectorCard`/`SectorPage`.
 *
 * Por que não uma lib de ícones (lucide/heroicons)?
 * - Bundle: 4 SVGs inline custam < 1KB. Lib genérica adiciona ~20KB+.
 * - Identidade: glifos são feitos pra refletir a persona de cada C-level.
 */
export default function SectorIcon({ icon, className }: Props) {
  const common = {
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.2,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
  };
  switch (icon) {
    case "atlas":
      return (
        <svg viewBox="0 0 24 24" className={className} {...common} aria-hidden>
          <path d="M4 18.5l8-13 8 13" />
          <path d="M8.5 13.5h7" />
          <circle cx="12" cy="5.5" r="0.9" fill="currentColor" stroke="none" />
        </svg>
      );
    case "aurora":
      return (
        <svg viewBox="0 0 24 24" className={className} {...common} aria-hidden>
          <path d="M3 17c2-7 6-9 9-9s7 2 9 9" />
          <path d="M6 17c1-4 3-6 6-6s5 2 6 6" />
          <path d="M9 17c.6-2 1.6-3 3-3s2.4 1 3 3" />
        </svg>
      );
    case "echo":
      return (
        <svg viewBox="0 0 24 24" className={className} {...common} aria-hidden>
          <path d="M12 21c-3.5-3.5-7-6.2-7-10a5 5 0 019-3 5 5 0 019 3c0 3.8-3.5 6.5-7 10z" />
          <circle cx="12" cy="11" r="1.2" fill="currentColor" stroke="none" />
        </svg>
      );
    case "vault":
      return (
        <svg viewBox="0 0 24 24" className={className} {...common} aria-hidden>
          <rect x="3.5" y="5.5" width="17" height="13" rx="2.5" />
          <circle cx="12" cy="12" r="3.5" />
          <path d="M12 8.5v1M12 14.5v1M8.5 12h1M14.5 12h1" />
        </svg>
      );
  }
}
