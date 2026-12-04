"use client";

import { useState } from "react";
import { getCategory } from "@/lib/finance/categories";
import { FUNDING_SOURCES, type FundingSource } from "@/lib/finance/funding";
import { breakdownByCategory } from "@/lib/finance/summary";
import { formatBRL, type Expense } from "@/lib/finance/types";

const scopes = [{ id: "all", label: "Todos" }, ...FUNDING_SOURCES] as const;
const percentage = new Intl.NumberFormat("pt-BR", { style: "percent", maximumFractionDigits: 1 });

/** Distribuição do mês por categoria, com participação relativa ao pagamento escolhido. */
export default function CategorySpending({ expenses }: { expenses: Expense[] }) {
  const [scope, setScope] = useState<"all" | FundingSource>("all");
  const selected = scope === "all" ? expenses : expenses.filter(expense => (expense.funding ?? "self") === scope);
  const rows = breakdownByCategory(selected);
  const total = rows.reduce((sum, row) => sum + row.totalCents, 0);

  return (
    <section className="vault-panel vault-categories" aria-labelledby="vault-categories-title">
      <h2 id="vault-categories-title">Gastos por categoria</h2>
      <div className="vault-scope" role="group" aria-label="Filtrar categorias por pagamento">
        {scopes.map(({ id, label }) => (
          <button key={id} type="button" aria-pressed={scope === id} onClick={() => setScope(id)}>
            {label}
          </button>
        ))}
      </div>
      {rows.length > 0 ? (
        <>
          <ol className="vault-category-bars">
            {rows.map(({ category, totalCents, count }) => {
              const share = total > 0 ? totalCents / total : 0;
              return (
                <li key={category}>
                  <div className="vault-category-line">
                    <strong>{getCategory(category)?.label ?? category}</strong>
                    <span>{formatBRL(totalCents)}</span>
                  </div>
                  <div className="vault-bar-track" aria-hidden="true"><i style={{ width: `${share * 100}%` }} /></div>
                  <div className="vault-category-line vault-category-detail">
                    <span>{count} {count === 1 ? "gasto" : "gastos"}</span>
                    <span>{percentage.format(share)}</span>
                  </div>
                </li>
              );
            })}
          </ol>
          <div className="vault-category-line vault-category-subtotal">
            <span>Total selecionado</span><strong>{formatBRL(total)}</strong>
          </div>
        </>
      ) : (
        <p className="vault-category-empty">
          {expenses.length ? "Nenhum gasto neste meio de pagamento no mês." : "As categorias aparecem aqui depois do primeiro gasto do mês."}
        </p>
      )}
    </section>
  );
}
