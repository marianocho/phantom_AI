import type { CategoryId } from "./categories";
import type { Cents, Expense, Income, Investment } from "./types";

/**
 * Resumo de fluxo de caixa de um período. Estrutura única alimenta o
 * `<CashFlowCard />` do dashboard.
 *
 * **Conceito-chave do saldo**: `balanceCents = totalIncomeCents - selfExpenseCents`.
 * Repare em DUAS exclusões:
 * - **Gastos `sponsored`** (cartão adicional) NÃO entram — não saem do caixa do
 *   usuário. Eles contam só em `totalExpenseCents`/`sponsoredExpenseCents` pra
 *   visão de consumo, não no saldo.
 * - **Investment** NÃO entra — é transferência patrimonial, não consumo.
 *
 * Resultado: três leituras distintas — consumo total (comportamento), gasto do
 * próprio bolso (o que de fato saiu) e despesas cobertas por outro titular.
 */
export type CashFlowSummary = {
  totalIncomeCents: Cents;
  /** Consumo total: self + sponsored. Visão de comportamento ("quanto consumi"). */
  totalExpenseCents: Cents;
  /** Só o que saiu do bolso do usuário. É o que entra no saldo. */
  selfExpenseCents: Cents;
  /** Só o cartão adicional. Subsídio — fora do saldo. */
  sponsoredExpenseCents: Cents;
  totalInvestmentCents: Cents;
  /** income − selfExpense. NÃO desconta sponsored nem investment. */
  balanceCents: Cents;
  expenseCount: number;
  selfExpenseCount: number;
  sponsoredExpenseCount: number;
  incomeCount: number;
  investmentCount: number;
};

/** Linha do breakdown por categoria — alimenta o gráfico de barras do dashboard. */
export type CategoryBreakdownEntry = {
  category: CategoryId;
  totalCents: Cents;
  count: number;
};

/** Uso do cartão adicional contra o teto — alimenta o medidor "% do limite". */
export type SponsoredUsage = {
  usedCents: Cents;
  limitCents: Cents | null;
  /** `max(0, limite − usado)`. Nunca negativo. */
  remainingCents: Cents | null;
  /** `usado / limite` (0..1+). Pode passar de 1 se estourou o teto. 0 se limite ≤ 0. */
  ratio: number | null;
};

/**
 * Agrega entradas/saídas/investimentos num resumo de fluxo de caixa.
 * Pure — não toca em DB, só faz um passe sobre arrays já carregados.
 */
export function summarize(
  expenses: readonly Expense[],
  incomes: readonly Income[],
  investments: readonly Investment[],
): CashFlowSummary {
  let totalExpenseCents = 0;
  let selfExpenseCents = 0;
  let sponsoredExpenseCents = 0;
  let selfExpenseCount = 0;
  let sponsoredExpenseCount = 0;

  for (const e of expenses) {
    totalExpenseCents += e.amount_cents;
    if (e.funding === "sponsored") {
      sponsoredExpenseCents += e.amount_cents;
      sponsoredExpenseCount += 1;
    } else {
      selfExpenseCents += e.amount_cents;
      selfExpenseCount += 1;
    }
  }

  const totalIncomeCents = incomes.reduce((s, i) => s + i.amount_cents, 0);
  const totalInvestmentCents = investments.reduce((s, i) => s + i.amount_cents, 0);

  return {
    totalIncomeCents,
    totalExpenseCents,
    selfExpenseCents,
    sponsoredExpenseCents,
    totalInvestmentCents,
    balanceCents: totalIncomeCents - selfExpenseCents,
    expenseCount: expenses.length,
    selfExpenseCount,
    sponsoredExpenseCount,
    incomeCount: incomes.length,
    investmentCount: investments.length,
  };
}

/**
 * Quebra gastos por categoria, ordenado por valor total descendente.
 *
 * Computa sobre QUALQUER array recebido — o caller decide o escopo: passar
 * todos os gastos dá "consumo total por categoria"; filtrar `funding === "self"`
 * antes dá "gasto do próprio bolso por categoria". Categorias sem gasto não
 * aparecem (UI lida com lista vazia).
 *
 * Complexidade: O(n). Usa Map pra agrupar.
 */
export function breakdownByCategory(
  expenses: readonly Expense[],
): CategoryBreakdownEntry[] {
  const map = new Map<CategoryId, { totalCents: Cents; count: number }>();
  for (const e of expenses) {
    const current = map.get(e.category) ?? { totalCents: 0, count: 0 };
    current.totalCents += e.amount_cents;
    current.count += 1;
    map.set(e.category, current);
  }
  return Array.from(map.entries())
    .map(([category, agg]) => ({ category, ...agg }))
    .sort((a, b) => b.totalCents - a.totalCents);
}

/**
 * Calcula o uso do cartão adicional contra o teto.
 *
 * Se o limite estiver ausente, apenas o total utilizado é conhecido.
 */
export function sponsoredUsage(
  expenses: readonly Expense[],
  limitCents: Cents | null = null,
): SponsoredUsage {
  const usedCents = expenses
    .filter((e) => e.funding === "sponsored")
    .reduce((s, e) => s + e.amount_cents, 0);
  return {
    usedCents,
    limitCents,
    remainingCents: limitCents === null ? null : Math.max(0, limitCents - usedCents),
    ratio: limitCents === null ? null : limitCents > 0 ? usedCents / limitCents : 0,
  };
}
