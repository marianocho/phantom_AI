import Link from "next/link";
import ConstellationField from "@/components/ConstellationField";
import TopBar from "@/components/TopBar";
import PhantomCore from "@/components/PhantomCore";
import SectorsView from "@/components/SectorsView";

/**
 * Landing do Phantom (rota `/`).
 *
 * Página única e fluída: o usuário rola naturalmente do hero do Phantom
 * (CEO / orquestrador, núcleo wireframe) pra apresentação dos setores
 * (células esféricas 2x2). Sem scroll-snap, sem side-nav.
 *
 * Por que sem scroll-snap?
 * Snap por viewport ficou rígido demais — agora a transição entre Phantom e
 * Setores acontece de forma contínua, deixando o usuário em controle do ritmo.
 *
 * Fundo de constelação procedural cobre tudo via posicionamento fixed.
 *
 * Server component — só os componentes interativos (ConstellationField,
 * PhantomCore, SectorsView) são client.
 */
export default function Home() {
  return (
    <div className="relative min-h-screen w-full bg-void-950 text-white">
      <ConstellationField />
      <TopBar />

      <main className="relative w-full" aria-label="Landing do Phantom">
        <section
          id="phantom"
          className="relative flex min-h-screen flex-col items-center justify-center px-6 text-center sm:px-12"
          aria-labelledby="phantom-heading"
        >
          <div className="flex items-center gap-4 text-[10px] uppercase tracking-mega text-ink-50">
            <span className="tick" />
            <span className="font-mono">orquestrador</span>
          </div>

          <div className="mt-12">
            <PhantomCore size={240} />
          </div>

          <h1
            id="phantom-heading"
            className="mt-12 font-display text-5xl font-light tracking-tight sm:text-7xl"
          >
            Phantom
          </h1>
          <p className="mt-3 max-w-md text-balance text-[14px] leading-relaxed text-white/65 sm:text-[15px]">
            Seu assistente pessoal para retomar decisões e consultar os gastos registrados no Vault.
          </p>

          <Link href="/consulta" prefetch={false} className="mt-6 rounded-lg border hairline px-5 py-3 text-sm hover:bg-white/10">Consultar o Phantom</Link>

          <div className="mt-16 flex items-center gap-6 text-[10px] uppercase tracking-mega text-ink-50">
            <span>scroll</span>
            <span className="h-px w-10 bg-white/30" />
            <span>conheça a equipe</span>
          </div>

          <div aria-hidden className="mt-6 animate-drift-slow text-white/40">
            <svg
              viewBox="0 0 24 24"
              className="h-4 w-4"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M12 4v16M6 14l6 6 6-6" />
            </svg>
          </div>
        </section>

        <div id="setores">
          <SectorsView />
        </div>
      </main>
    </div>
  );
}
