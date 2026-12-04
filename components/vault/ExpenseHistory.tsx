"use client";

import { useState, type FormEvent } from "react";
import { updateExpenseCategoryAction } from "@/app/setor/financeiro/actions";
import { CATEGORIES, getCategory } from "@/lib/finance/categories";
import { formatBRL, type Expense } from "@/lib/finance/types";

const dates = new Intl.DateTimeFormat("pt-BR", {
  timeZone: "America/Sao_Paulo", day: "2-digit", month: "short",
});

const sourceNames: Record<string, string> = {
  app: "Vault", apple_notes: "Notas da Apple", telegram: "Telegram", csv: "CSV", api: "API",
};

function ExpenseRow({ expense }: { expense: Expense }) {
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notification, setNotification] = useState("");
  const label = getCategory(expense.category)?.label ?? "Outros";

  async function correct(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const category = String(new FormData(event.currentTarget).get("category"));
    if (saving) return;
    if (category === expense.category) {
      setEditing(false);
      return;
    }
    setSaving(true);
    setError("");
    try {
      const result = await updateExpenseCategoryAction(expense.id, category, null);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setEditing(false);
      setNotification("Categoria atualizada.");
    } catch {
      setError("Não foi possível confirmar a alteração. Confira a categoria antes de tentar novamente.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <li className="vault-row">
      <div className="vault-row-main">
        <div>
          <strong>{expense.description}</strong>
          <p className="vault-meta">
            <time dateTime={expense.occurred_at}>{dates.format(new Date(expense.occurred_at))}</time>
            <span aria-hidden="true">·</span>
            <span>{sourceNames[expense.source] ?? expense.source}</span>
          </p>
        </div>
        <div className="vault-row-end">
          <span className="vault-expense-amount">{formatBRL(expense.amount_cents)}</span>
          {!editing && (
            <button className="vault-category-link" aria-label={`Alterar categoria de ${expense.description}, atual ${label}`} onClick={() => {
              setEditing(true);
              setError("");
              setNotification("");
            }}>
              {label}<span aria-hidden="true">↗</span>
            </button>
          )}
        </div>
      </div>
      {editing && (
        <form onSubmit={correct} className="vault-inline-edit">
          <label>Categoria
            <select aria-label="Categoria" name="category" defaultValue={expense.category} disabled={saving} autoFocus>
              {CATEGORIES.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
            </select>
          </label>
          <div>
            <button type="submit" className="vault-small-button" disabled={saving}>{saving ? "Salvando…" : "Salvar categoria"}</button>
            <button type="button" className="vault-link" disabled={saving} onClick={() => setEditing(false)}>Cancelar</button>
          </div>
          {error && <p role="alert" className="vault-alert">{error}</p>}
        </form>
      )}
      <p role="status" className="vault-row-status">{notification}</p>
    </li>
  );
}

/** Lista todas as despesas do mês, com a origem e a correção de categoria em cada linha. */
export default function ExpenseHistory({ expenses }: { expenses: Expense[] }) {
  const recentFirst = [...expenses].sort((a, b) => Date.parse(b.occurred_at) - Date.parse(a.occurred_at));
  return (
    <section className="vault-panel vault-history" aria-labelledby="vault-history-title">
      <h2 id="vault-history-title">Lançamentos do mês</h2>
      {recentFirst.length ? (
        <ul>{recentFirst.map((expense) => <ExpenseRow key={expense.id} expense={expense} />)}</ul>
      ) : (
        <div className="vault-empty">
          <span className="vault-empty-ledger" aria-hidden="true"><i /><i /><i /></span>
          <h3>Nenhum gasto neste mês</h3>
          <p>Registre seu primeiro gasto pelo formulário ou pelo iPhone.</p>
        </div>
      )}
    </section>
  );
}
