import Link from "next/link";

/**
 * Barra superior global do Phantom — logo (sigla + nome) à esquerda,
 * nav primário no centro, indicador de status à direita.
 *
 * Server component — sem hooks, sem JS no cliente. Itens com `opacity-30`
 * são placeholders intencionais (Briefing / Agentes) sinalizando features
 * no roadmap sem disponibilizá-las ainda.
 */
export default function TopBar() {
  return (
    <header className="relative z-20 mx-auto flex w-full max-w-7xl items-center justify-between px-6 py-6 sm:px-10">
      <Link href="/" className="group flex items-center gap-3" aria-label="Phantom">
        <span className="relative inline-flex h-7 w-7 items-center justify-center" aria-hidden>
          <span className="absolute inset-0 rounded-full border hairline" />
          <span className="relative h-1.5 w-1.5 rounded-full bg-white" />
        </span>
        <span className="font-display text-base tracking-widest">
          PHANTOM
          <span className="ml-2 align-top text-[9px] uppercase tracking-mega text-ink-50">
            v0
          </span>
        </span>
      </Link>

      <nav
        aria-label="Navegação principal"
        className="hidden items-center gap-8 text-[10px] uppercase tracking-mega text-ink-50 sm:flex"
      >
        <Link href="/" className="transition-colors hover:text-white">
          Início
        </Link>
        <span className="opacity-30">Briefing</span>
        <span className="opacity-30">Agentes</span>
      </nav>

      <div className="flex items-center gap-3 text-[10px] uppercase tracking-mega text-ink-50">
        <span className="relative inline-flex h-1.5 w-1.5">
          <span className="absolute inset-0 rounded-full bg-white opacity-80" />
        </span>
        <span className="font-mono">online</span>
      </div>
    </header>
  );
}
