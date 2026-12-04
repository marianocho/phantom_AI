import type { CategoryId, IncomeSourceId } from "./categories";
import type { FundingSource } from "./funding";

/**
 * Valor monetário em centavos (integer).
 *
 * Por que centavos e não reais (float)?
 * Float quebra contas — `0.1 + 0.2 === 0.30000000000000004`. Em finanças
 * isso vira erros de R$0,01 que se acumulam em totalizações. Integer em
 * centavos resolve.
 *
 * Display formata na borda via {@link formatBRL}. NUNCA exponha cents
 * direto pro usuário.
 */
export type Cents = number;

/**
 * De onde o registro veio. Permite analytics ("quantos % vêm do bot?")
 * e debug quando o auto-categorizer erra.
 */
export type EntrySource = "telegram" | "app" | "csv" | "api" | "apple_notes";

/**
 * Gasto registrado. Schema único pro Postgres (Supabase) — espelhado em
 * `supabase/schema.sql` e acessado via `lib/finance/storage.ts`.
 *
 * `raw_text` guarda o input bruto pra debug/auditoria do categorizer
 * (ex: "50 reais almoço no restaurante" → category=alimentacao, sub=restaurante).
 * Input via app não tem raw_text — vem em campos estruturados.
 */
export type Expense = {
  id: string;
  amount_cents: Cents;
  description: string;
  raw_text: string | null;
  source: EntrySource;
  /**
   * Quem bancou o gasto. `self` = caixa do usuário (entra no saldo);
   * `sponsored` = cartão adicional (consumo, mas fora do saldo).
   * Ver {@link ./funding}.
   */
  funding: FundingSource;
  category: CategoryId;
  subcategory: string | null;
  confidence: number; // 0–1
  occurred_at: string; // ISO 8601 — quando o gasto aconteceu (suporta backdate)
  created_at: string; // ISO 8601 — quando foi registrado no sistema
};

/**
 * Receita. Mesma forma do {@link Expense} mas com `source_kind` em vez de
 * categoria (receita tem taxonomia diferente — ver {@link IncomeSourceId}).
 */
export type Income = {
  id: string;
  amount_cents: Cents;
  description: string;
  source_kind: IncomeSourceId;
  source: EntrySource;
  occurred_at: string;
  created_at: string;
};

/**
 * Aporte / transferência pra investimento — NÃO é gasto.
 *
 * Trackeado pra visibilidade do fluxo total de caixa (você quer saber pra
 * onde o dinheiro vai), mas EXCLUÍDO dos dashboards de gasto e do total
 * "gastei X esse mês". Movimentação patrimonial.
 *
 * `account` é free-form ("xp", "rico", "nubank invest") porque a lista de
 * corretoras é fluida — não vale formalizar union pra isso.
 */
export type Investment = {
  id: string;
  amount_cents: Cents;
  description: string;
  account: string;
  source: EntrySource;
  occurred_at: string;
  created_at: string;
};

/**
 * Converte centavos pra reais (float). Use SÓ na borda de display.
 *
 * @example centsToReais(5030) === 50.3
 */
export function centsToReais(c: Cents): number {
  return c / 100;
}

/** Valor do formulário em pt-BR, limitado ao integer usado pelo banco. */
export function parseExpenseAmount(raw: string): Cents | null {
  const value = raw.trim().replace(/^R\$\s*/i, "");
  const grouped = /^\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?$/.test(value);
  if (!grouped && !/^\d+(?:[.,]\d{1,2})?$/.test(value)) return null;
  const cents = parseBRLToCents(grouped ? value.replace(/\./g, "") : value);
  return cents !== null && cents > 0 && cents <= 2147483647 ? cents : null;
}

/**
 * Converte reais (float) pra centavos (integer). Use SÓ na borda de input.
 *
 * `Math.round` evita imprecisão de float (`50.30 * 100 = 5030.000000000001`
 * em alguns valores).
 *
 * @example reaisToCents(50.3) === 5030
 * @example reaisToCents(0.1 + 0.2) === 30
 */
export function reaisToCents(r: number): Cents {
  return Math.round(r * 100);
}

/**
 * Formata centavos como string BRL ("R$ 50,30").
 *
 * Usa `Intl.NumberFormat` — handles separador de milhar, vírgula decimal e
 * símbolo automaticamente. Output usa non-breaking space entre "R$" e o
 * valor (cuidado em testes).
 */
export function formatBRL(c: Cents): string {
  return new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL",
  }).format(centsToReais(c));
}

/**
 * Parseia uma string de valor monetário (input do form) pra {@link Cents}.
 * Retorna `null` quando não dá pra interpretar — caller decide o erro.
 *
 * Espera uma string AMOUNT-LIKE (dígitos + separadores + "R$" opcional), NÃO
 * texto livre — extrair valor de "almoço 50 reais" é trabalho do parser do
 * Telegram (Fase 3), não daqui.
 *
 * Heurística de separador (perfil pt-BR):
 * - `,` e `.` presentes  → BR: `.` é milhar, `,` é decimal ("1.234,56" → 123456)
 * - só `,`               → decimal ("50,30" → 5030)
 * - só `.` ou só dígitos → decimal/JS-parseável ("50.30" → 5030, "50" → 5000)
 *
 * Limitação conhecida e aceita: "1.234" (só ponto, sem vírgula) é lido como
 * decimal → 123 cents, não 1234 reais. Pra milhar sem decimal, digite "1234"
 * ou "1.234,00". Cobre 99% dos gastos diários (valores < 1000).
 *
 * @example parseBRLToCents("R$ 50,30") === 5030
 * @example parseBRLToCents("abc") === null
 */
export function parseBRLToCents(raw: string): Cents | null {
  const cleaned = raw.replace(/r\$/i, "").replace(/\s/g, "");
  if (cleaned === "") return null;
  const hasComma = cleaned.includes(",");
  const hasDot = cleaned.includes(".");
  let normalized = cleaned;
  if (hasComma && hasDot) {
    normalized = cleaned.replace(/\./g, "").replace(",", ".");
  } else if (hasComma) {
    normalized = cleaned.replace(",", ".");
  }
  const num = Number(normalized);
  if (!Number.isFinite(num) || num < 0) return null;
  return Math.round(num * 100);
}
