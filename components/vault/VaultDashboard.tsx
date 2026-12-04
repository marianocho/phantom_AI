import type { CSSProperties } from "react";
import { summarize } from "@/lib/finance/summary";
import { formatBRL, type Expense } from "@/lib/finance/types";
import ExpenseEntry from "./ExpenseEntry";
import ExpenseHistory from "./ExpenseHistory";
import NotesInbox from "./NotesInbox";
import CategorySpending from "./CategorySpending";

/** Faz o resumo e a lista compartilharem o mesmo recorte mensal lido no servidor. */
export default function VaultDashboard({ expenses, monthLabel }: { expenses: Expense[]; monthLabel: string }) {
  const summary = summarize(expenses, [], []);
  const selfPercent = summary.totalExpenseCents ? summary.selfExpenseCents / summary.totalExpenseCents * 100 : 0;
  const ringStyle = { "--self-share": `${selfPercent}%` } as CSSProperties;
  return (
    <div className="vault-grid">
      <div className="vault-left">
        <section className="vault-panel vault-summary" aria-labelledby="vault-total-title">
          <div className="vault-summary-body">
            <p className="vault-month">{monthLabel}</p>
            <h2 id="vault-total-title">Total do mês</h2>
            <p className="vault-total">{formatBRL(summary.totalExpenseCents)}</p>
          </div>
          <div className="vault-gauge" data-empty={!summary.expenseCount} style={ringStyle}>
            <div className="vault-gauge-disc">
              <span>{summary.expenseCount}</span>
              <small>{summary.expenseCount === 1 ? "lançamento" : "lançamentos"}</small>
            </div>
          </div>
          <dl className="vault-breakdown">
            <div><dt><i className="vault-swatch-self" />Meu bolso</dt><dd>{formatBRL(summary.selfExpenseCents)}</dd></div>
            <div><dt><i className="vault-swatch-sponsored" />Cartão adicional</dt><dd>{formatBRL(summary.sponsoredExpenseCents)}</dd></div>
          </dl>
        </section>
        <CategorySpending expenses={expenses} />
        <ExpenseHistory expenses={expenses} />
      </div>
      <div className="vault-right">
        <ExpenseEntry />
        <NotesInbox />
      </div>
    </div>
  );
}
