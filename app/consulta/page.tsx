import Link from "next/link";
import type { Metadata } from "next";
import PilotFeedback from "@/components/phantom/PilotFeedback";
import { requireLocalVault } from "@/lib/finance/vault";
import { readNotesSummary } from "@/lib/finance/notes-summary";
import { formatBRL } from "@/lib/finance/types";
import { readProjectMemory } from "@/lib/sparrow/memory";
import "../setor/financeiro/vault.css";

export const metadata: Metadata = { title: "Consulta pessoal", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";
export const runtime = "nodejs";
const questions = {
  piloto: "O que combinei testar e quantos gastos vieram do Notas?",
  projeto: "Quais decisões ficaram registradas no projeto?",
  gastos: "Quanto registrei pelo Notas em um dia?",
} as const;
const kinds = { decisao: "Decisão", plano: "Plano", relato: "Relato" };
function displayDay(day: string) { return day.split("-").reverse().join("/"); }

/** Consulta guiada com fontes locais. Alterar a data apenas consulta o banco já sincronizado. */
export default async function ConsultPage({ searchParams }: { searchParams: Promise<{ vista?: string; dia?: string }> }) {
  await requireLocalVault();
  const query = await searchParams;
  const mode = query.vista === "projeto" || query.vista === "gastos" ? query.vista : "piloto";
  const memory = mode === "gastos" ? undefined : await readProjectMemory(mode === "projeto" ? "projeto" : "widget");
  const today = new Intl.DateTimeFormat("sv-SE", { timeZone: "America/Sao_Paulo" }).format(new Date());
  const planned = memory?.records.find(record => record.pilotDate)?.pilotDate;
  const day = typeof query.dia === "string" && query.dia ? query.dia : mode === "piloto" ? planned : today;
  const summary = day && mode !== "projeto" ? await readNotesSummary(day).catch(() => null) : undefined;
  return <main className="vault"><div className="vault-shell vault-content">
    <nav aria-label="Navegação" className="mb-8 flex gap-6 text-sm text-white/70"><Link href="/">Phantom</Link><Link href="/setor/financeiro" prefetch={false}>Vault</Link></nav>
    <h1 className="mb-6 font-display text-4xl">Consulta pessoal</h1>
    <div className="vault-grid"><div className="vault-left">
      <section className="vault-panel"><h2>Consultar</h2>
        <form action="/consulta" method="get" className="vault-fields">
          <label>Pergunta<select name="vista" defaultValue={mode}>{Object.entries(questions).map(([value, label]) => <option value={value} key={value}>{label}</option>)}</select></label>
          <label>Data dos gastos (opcional)<input type="date" name="dia" defaultValue={query.dia || ""} /></label>
          <button className="vault-primary" type="submit">Consultar fontes locais</button>
        </form>
      </section>
      <section className="vault-panel" aria-label="Resposta"><h2>{questions[mode]}</h2>
        {memory && <div className="mt-6"><h3 className="font-medium">Memória do Sparrow</h3>
          {memory.status !== "ok" ? <p>A memória deste projeto está indisponível nesta instalação.</p> :
            memory.records.length ? <ul>{memory.records.map(record => <li key={record.id} className="mt-3 border-t border-white/15 pt-3">
              <small className="text-white/60">{kinds[record.kind]} · {displayDay(record.date)} · {record.source}</small>
              <p className="mt-1 whitespace-pre-wrap break-words">{record.text}</p></li>)}</ul> : <p>Nenhuma memória selecionada para este assunto.</p>}
        </div>}
        {mode !== "projeto" && <div className="mt-6 border-t border-white/15 pt-4"><h3 className="font-medium">Gastos registrados pelo Notas</h3>
          {summary?.status === "available" ? <p className="my-3"><strong>{formatBRL(summary.totalCents)}</strong> · {summary.count} {summary.count === 1 ? "lançamento" : "lançamentos"} em {displayDay(summary.day)}.</p> :
            <p className="my-3">{summary?.status === "future" ? "O dia consultado ainda não chegou." : day ? "Não foi possível consultar o Vault para essa data." : "Escolha uma data para conferir os gastos."}</p>}
          <Link className="vault-link" href="/setor/financeiro" prefetch={false}>Conferir no Vault ↗</Link>
        </div>}
      </section>
    </div><div className="vault-right"><PilotFeedback /></div></div>
  </div></main>;
}
