import type { Metadata } from "next";
import Link from "next/link";
import SectorIcon from "@/components/SectorIcon";
import VaultDashboard from "@/components/vault/VaultDashboard";
import { loadVaultMonth } from "@/lib/finance/vault";
import "./vault.css";

export const metadata: Metadata = { title: "Vault · Financeiro" };
export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/** Carrega os lançamentos do mês do Vault em cada visita. */
export default async function FinancePage() {
  let month;
  try {
    month = await loadVaultMonth();
  } catch {
    // Uma falha na leitura nunca deve aparecer como gasto mensal de zero.
  }

  return (
    <main className="vault">
      <header className="vault-nav">
        <div className="vault-shell vault-nav-inner">
          <Link href="/" className="vault-brand" aria-label="Phantom, início">
            <span className="vault-orbit" aria-hidden="true" />
            PHANTOM
          </Link>
          <span className="vault-breadcrumb">/</span>
          <span>Financeiro</span>
          <Link className="vault-link ml-auto" href="/consulta" prefetch={false}>Consulta pessoal</Link>
        </div>
      </header>
      <div className="vault-shell vault-content">
        <div className="vault-title">
          <div className="vault-emblem"><SectorIcon icon="vault" /></div>
          <div>
            <h1>Vault</h1>
            <p>Controle de gastos</p>
          </div>
        </div>
        {month ? <VaultDashboard expenses={month.expenses} monthLabel={month.monthLabel} /> : (
          <section className="vault-panel vault-error-panel" role="alert">
            <h2>Não foi possível abrir o Vault</h2>
            <p>Abra a página neste Mac e confira a conexão com o armazenamento de gastos.</p>
            <a href="/setor/financeiro" className="vault-link">Tentar novamente</a>
          </section>
        )}
      </div>
    </main>
  );
}
