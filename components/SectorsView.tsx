"use client";

import Link from "next/link";
import { motion } from "framer-motion";
import { SECTORS } from "@/lib/sectors";
import SectorIcon from "./SectorIcon";

const EASE: [number, number, number, number] = [0.22, 1, 0.36, 1];

/**
 * Seção da landing que apresenta TODOS os setores como células — cada setor é
 * uma esfera (analogia a célula viva: membrana, núcleo, citoplasma). Substitui
 * o grid 2x2 de cards retangulares por 4 esferas em 2x2.
 *
 * Anatomia da célula:
 * - Membrana externa: borda fina hairline (reforça no hover).
 * - Membrana interna: anel tracejado a ~88% do raio.
 * - Núcleo: radial-gradient central (intensifica no hover).
 * - Conteúdo padrão (frente): ícone + codinome + role + nome.
 * - Conteúdo de hover (verso): tagline + descrição + CTA.
 *
 * Transição: cross-fade entre frente e verso via group-hover. Sem flip 3D —
 * fica mais limpo e legível em monocromático estrito.
 *
 * Layout: grid 1col (mobile) → 2col (sm+), cada célula com aspect-square e
 * max-w-[320px] pra não estourar.
 */
export default function SectorsView() {
  return (
    <section
      className="relative flex min-h-screen items-center justify-center px-6 py-20 sm:px-12 sm:py-24"
      aria-labelledby="sectors-heading"
    >
      <div className="mx-auto w-full max-w-6xl">
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: false, amount: 0.3 }}
          transition={{ duration: 0.8, ease: EASE }}
          className="mb-12 sm:mb-16"
        >
          <div className="flex items-center gap-4 text-[10px] uppercase tracking-mega text-ink-50">
            <span className="tick" />
            <span className="font-mono">setores</span>
            <span className="opacity-50">04 ramos · 01 orquestrador</span>
          </div>
          <h2
            id="sectors-heading"
            className="mt-6 font-display text-4xl font-light tracking-tight sm:text-6xl"
          >
            A equipe.
          </h2>
          <p className="mt-3 max-w-xl text-balance text-[14px] leading-relaxed text-white/65 sm:text-[15px]">
            Cada setor opera como uma célula autônoma — com sua função, agentes
            e ferramentas. Phantom sintetiza e prioriza.
          </p>
        </motion.div>

        <div className="grid grid-cols-1 place-items-center gap-8 sm:grid-cols-2 sm:gap-12">
          {SECTORS.map((s, i) => (
            <motion.div
              key={s.id}
              initial={{ opacity: 0, scale: 0.85 }}
              whileInView={{ opacity: 1, scale: 1 }}
              viewport={{ once: false, amount: 0.2 }}
              transition={{
                duration: 0.85,
                delay: 0.18 + i * 0.1,
                ease: EASE,
              }}
              className="w-full max-w-[320px]"
            >
              <Link
                href={s.href}
                className="group relative block aspect-square w-full rounded-full transition-transform duration-700 hover:scale-[1.03] focus-visible:outline-none"
                aria-label={`${s.name} — ${s.role}`}
              >
                <span
                  aria-hidden
                  className="absolute inset-0 rounded-full border hairline transition-colors duration-700 group-hover:border-white/25 group-focus-visible:border-white/40"
                />
                <span
                  aria-hidden
                  className="absolute inset-[6%] rounded-full border border-dashed border-white/[0.05] transition-colors duration-700 group-hover:border-white/[0.12]"
                />
                <span
                  aria-hidden
                  className="absolute inset-0 rounded-full opacity-60 transition-opacity duration-700 group-hover:opacity-100"
                  style={{
                    background:
                      "radial-gradient(circle at 50% 50%, rgba(255,255,255,0.085) 0%, rgba(255,255,255,0.025) 42%, rgba(255,255,255,0) 72%)",
                  }}
                />

                <span className="absolute left-1/2 top-[10%] -translate-x-1/2 font-mono text-[10px] uppercase tracking-mega text-ink-50">
                  {String(i + 1).padStart(2, "0")}
                </span>

                <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 px-10 text-center transition-opacity duration-500 group-hover:opacity-0">
                  <SectorIcon
                    icon={s.icon}
                    className="h-8 w-8 stroke-white/80"
                  />
                  <div>
                    <h3 className="font-display text-[34px] font-light leading-none tracking-tight sm:text-[38px]">
                      {s.codename}
                    </h3>
                    <p className="mt-2 text-[10px] uppercase tracking-mega text-ink-50">
                      {s.role}
                    </p>
                  </div>
                  <div className="flex items-baseline gap-2">
                    <span className="h-px w-5 bg-white/25" />
                    <span className="text-[10px] uppercase tracking-widest text-white/65">
                      {s.name}
                    </span>
                  </div>
                </div>

                <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 px-10 text-center opacity-0 transition-opacity duration-500 group-hover:opacity-100">
                  <p className="text-[13px] leading-relaxed text-white/85">
                    {s.tagline}
                  </p>
                  <p className="text-[12px] leading-relaxed text-white/55">
                    {s.description}
                  </p>
                  <div className="mt-1 flex items-center gap-2 text-[10px] uppercase tracking-mega text-white">
                    <span>entrar</span>
                    <svg
                      viewBox="0 0 24 24"
                      className="h-3 w-3 transition-transform duration-500 group-hover:translate-x-1"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.5"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      aria-hidden
                    >
                      <path d="M5 12h14M13 6l6 6-6 6" />
                    </svg>
                  </div>
                </div>
              </Link>
            </motion.div>
          ))}
        </div>
      </div>
    </section>
  );
}
