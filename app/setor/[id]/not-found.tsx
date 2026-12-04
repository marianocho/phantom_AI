import Link from "next/link";
import TopBar from "@/components/TopBar";

export default function NotFound() {
  return (
    <main className="relative isolate min-h-screen">
      <TopBar />
      <section className="mx-auto flex max-w-3xl flex-col items-center px-6 pt-32 text-center sm:px-10">
        <p className="text-[10px] uppercase tracking-[0.3em] text-[color:var(--color-mute)]">
          404 · setor desconhecido
        </p>
        <h1 className="mt-3 font-display text-4xl font-light tracking-tight">
          Esse setor não existe no Phantom.
        </h1>
        <Link
          href="/"
          className="mt-8 inline-flex items-center gap-2 text-[12px] uppercase tracking-[0.25em] text-[color:var(--color-fg)]/80 transition-colors hover:text-[color:var(--color-fg)]"
        >
          <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <path d="M19 12H5M11 6l-6 6 6 6" />
          </svg>
          <span>voltar pro núcleo</span>
        </Link>
      </section>
    </main>
  );
}
