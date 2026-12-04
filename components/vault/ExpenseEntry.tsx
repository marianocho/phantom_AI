"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { registerExpenseAction, suggestExpenseCategoryAction } from "@/app/setor/financeiro/actions";
import { CATEGORIES, getCategory } from "@/lib/finance/categories";
import type { CategorizeResult } from "@/lib/finance/categorizer";
import { FUNDING_SOURCES } from "@/lib/finance/funding";
import { formatBRL, parseExpenseAmount } from "@/lib/finance/types";

type Suggestion = CategorizeResult & { provider: "local" | "openai" };

/** Duas etapas: sugere a categoria e só registra após a confirmação do usuário. */
export default function ExpenseEntry() {
  const [review, setReview] = useState(false);
  const [suggestion, setSuggestion] = useState<Suggestion | null>(null);
  const [category, setCategory] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");
  const amountInput = useRef<HTMLInputElement>(null);
  const descriptionInput = useRef<HTMLInputElement>(null);
  const categoryInput = useRef<HTMLSelectElement>(null);
  const inFlight = useRef(false);
  const requestId = useRef<string | null>(null);

  useEffect(() => {
    if (review) categoryInput.current?.focus();
  }, [review]);

  function resetReview() {
    requestId.current = null;
    setReview(false);
    setSuggestion(null);
    setCategory("");
    setError("");
    setStatus("");
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (inFlight.current) return;
    const form = event.currentTarget;
    const data = new FormData(form);
    const amount = String(data.get("amount") ?? "").trim();
    const cents = parseExpenseAmount(amount);

    setError("");
    setStatus("");
    if (!String(data.get("description") ?? "").trim()) {
      setError("Escreva a descrição do gasto.");
      descriptionInput.current?.focus();
      return;
    }
    if (cents === null) {
      setError("Informe um valor em reais, como 25,90.");
      amountInput.current?.focus();
      return;
    }

    inFlight.current = true;
    setBusy(true);
    try {
      if (!review) {
        const result = await suggestExpenseCategoryAction(data);
        setSuggestion(result.ok ? result.data : null);
        setCategory(result.ok ? result.data.category : "");
        setReview(true);
        if (!result.ok) setError("A sugestão está indisponível. Escolha a categoria abaixo para continuar.");
      } else {
        requestId.current ??= crypto.randomUUID();
        data.set("requestId", requestId.current);
        if (suggestion && category === suggestion.category && suggestion.subcategory) {
          data.set("subcategory", suggestion.subcategory);
        }
        const result = await registerExpenseAction(data);
        if (!result.ok) {
          setError(result.fieldErrors ? Object.values(result.fieldErrors).join(". ") : result.error);
          return;
        }
        resetReview();
        form.reset();
        setStatus(`Gasto de ${formatBRL(result.data.amount_cents)} registrado.`);
        requestAnimationFrame(() => descriptionInput.current?.focus());
      }
    } catch {
      if (!review) {
        setReview(true);
        setError("A sugestão está indisponível. Escolha a categoria abaixo para continuar.");
      } else {
        setError("Não foi possível confirmar o registro. Confira os lançamentos antes de tentar novamente.");
      }
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }

  return (
    <section className="vault-panel vault-form-panel" aria-labelledby="new-expense-title">
      <h2 id="new-expense-title">Novo gasto</h2>
      <form onSubmit={submit} aria-label="Novo gasto">
        <fieldset disabled={busy} className="vault-fields">
          <label>Descrição
            <input ref={descriptionInput} name="description" maxLength={200} placeholder="Ex. Uber para casa" required onChange={resetReview} />
          </label>
          <div className="vault-field-pair">
            <label>Valor
              <span className="vault-currency">
                <span aria-hidden="true">R$</span>
                <input ref={amountInput} name="amount" aria-label="Valor em reais" inputMode="decimal" autoComplete="off" placeholder="0,00" required onChange={resetReview} />
              </span>
            </label>
            <label>Pagamento
              <select aria-label="Pagamento" name="funding" defaultValue="self">
                {FUNDING_SOURCES.map((item) => <option value={item.id} key={item.id}>{item.label}</option>)}
              </select>
            </label>
          </div>
          {review && (
            <div className="vault-category-review">
              <label>Categoria
                <select ref={categoryInput} aria-label="Categoria" name="category" value={category} required onChange={(event) => setCategory(event.target.value)}>
                  <option value="" disabled>Selecione a categoria</option>
                  {CATEGORIES.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
                </select>
              </label>
              {suggestion && (
                <p>{suggestion.provider === "openai" ? "Sugestão da IA" : "Sugestão local"} · {getCategory(suggestion.category)?.label}</p>
              )}
            </div>
          )}
          {error && <p role="alert" className="vault-alert">{error}</p>}
          <button className="vault-primary" type="submit">
            <span>{review ? (busy ? "Salvando…" : "Salvar gasto") : (busy ? "Revisando…" : "Revisar categoria")}</span>
            <span aria-hidden="true">{review ? "✓" : "→"}</span>
          </button>
        </fieldset>
      </form>
      <p role="status" className="vault-success">{status}</p>
    </section>
  );
}
