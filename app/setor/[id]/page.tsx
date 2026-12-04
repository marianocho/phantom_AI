import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";

import ConstellationField from "@/components/ConstellationField";
import TopBar from "@/components/TopBar";
import SectorIcon from "@/components/SectorIcon";
import { SECTORS, getSector, type SectorId } from "@/lib/sectors";

type Params = { id: string };

/**
 * Pré-gera os setores informativos. O Vault tem uma rota dinâmica própria.
 * Qualquer outro id cai no `not-found.tsx`.
 */
export function generateStaticParams(): Params[] {
  return SECTORS.filter((s) => s.id !== "financeiro").map((s) => ({ id: s.id }));
}

export async function generateMetadata(
  { params }: { params: Promise<Params> }
): Promise<Metadata> {
  const { id } = await params;
  const sector = getSector(id as SectorId);
  if (!sector) return { title: "Setor não encontrado" };
  return {
    title: `${sector.name} · ${sector.codename}`,
    description: sector.description,
  };
}

/**
 * Página dinâmica de um setor. UMA rota serve os 4 setores —
 * o conteúdo é lido de `lib/sectors.ts`.
 *
 * Quando os módulos reais de cada setor existirem (Atlas, Aurora, Echo, Vault),
 * a renderização vai delegar para um componente por setor — por enquanto é só
 * placeholder informativo.
 */
export default async function SectorPage({
  params,
}: {
  params: Promise<Params>;
}) {
  const { id } = await params;
  const sector = getSector(id as SectorId);
  if (!sector) notFound();

  return (
    <main className="relative isolate min-h-screen overflow-hidden bg-void-950 text-white">
      <ConstellationField />
      <TopBar />

      <section className="relative mx-auto w-full max-w-5xl px-6 pt-16 sm:px-10">
        <Link
          href="/"
          className="inline-flex items-center gap-2 text-[10px] uppercase tracking-mega text-ink-50 transition-colors hover:text-white"
        >
          <svg
            viewBox="0 0 24 24"
            className="h-3 w-3"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.6"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden
          >
            <path d="M19 12H5M11 6l-6 6 6 6" />
          </svg>
          <span>voltar ao núcleo</span>
        </Link>

        <div className="mt-12 flex items-start gap-6">
          <div
            className="relative flex h-20 w-20 items-center justify-center rounded-2xl border hairline"
            aria-hidden
          >
            <SectorIcon icon={sector.icon} className="h-9 w-9 stroke-white/85" />
          </div>
          <div>
            <p className="text-[10px] uppercase tracking-mega text-ink-50">
              {sector.role}
            </p>
            <h1 className="mt-2 font-display text-5xl font-light tracking-tight sm:text-6xl">
              {sector.codename}
            </h1>
            <p className="mt-2 font-mono text-[11px] uppercase tracking-widest text-ink-50">
              {sector.name}
            </p>
          </div>
        </div>

        <p className="mt-10 max-w-2xl text-balance text-[15px] leading-relaxed text-white/80">
          {sector.tagline}
        </p>
        <p className="mt-3 max-w-2xl text-balance text-[14px] leading-relaxed text-white/55">
          {sector.description}
        </p>

        <div className="mt-16 rounded-2xl border hairline p-6">
          <div className="flex items-center gap-3 text-[10px] uppercase tracking-mega text-ink-50">
            <span className="tick" />
            <span>módulo em construção</span>
          </div>
          <p className="mt-3 text-[14px] leading-relaxed text-white/75">
            Aqui é onde {sector.codename} vai operar. O próximo passo é definir
            os agentes (gerentes e operários) e as ferramentas escopadas
            desse setor.
          </p>
        </div>
      </section>

      <footer className="relative mx-auto w-full max-w-5xl px-6 pb-10 pt-24 sm:px-10">
        <div className="flex flex-col items-center justify-between gap-3 border-t hairline pt-6 text-[10px] uppercase tracking-mega text-ink-50 sm:flex-row">
          <span className="font-mono">phantom // {sector.codename.toLowerCase()}</span>
          <Link href="/" className="transition-colors hover:text-white">
            voltar ao núcleo
          </Link>
        </div>
      </footer>
    </main>
  );
}
