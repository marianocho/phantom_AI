import type { FinanceStorage } from "./storage";
import type { Categorizer } from "./categorizer";
import {
  isCategoryId,
  isIncomeSourceId,
  type CategoryId,
  type IncomeSourceId,
} from "./categories";
import { DEFAULT_FUNDING, isFundingSource, type FundingSource } from "./funding";
import {
  parseBRLToCents,
  type EntrySource,
  type Expense,
  type Income,
  type Investment,
} from "./types";

/**
 * Operações do Vault — orquestram validação → categorização → persistência.
 *
 * Camada PURA com injeção de dependência: recebem `storage`/`categorizer` por
 * parâmetro, nunca importam os clients reais. Isso mantém os testes sem rede
 * (in-memory storage + mock categorizer) e deixa o wrapper `"use server"` em
 * `app/setor/financeiro/actions.ts` fino — só conecta deps reais e chama
 * `revalidatePath`.
 *
 * Validação é hand-rolled (sem Zod): a superfície é pequena (string não-vazia,
 * enum, valor/data parseável) e não justifica a dependência. Reavaliar se os
 * forms crescerem.
 *
 * Erros voltam como {@link ActionResult} (`ok:false`), nunca como exception —
 * a UI recebe um resultado serializável e previsível.
 */
export type ActionResult<T> =
  | { ok: true; data: T }
  | { ok: false; error: string; fieldErrors?: Record<string, string> };

type WithStorage = { storage: FinanceStorage };
type WithStorageAndCategorizer = WithStorage & { categorizer: Categorizer };

/** Input cru (vindo de FormData ou de chamada programática). Valores `unknown` — validamos aqui. */
type RawInput = Record<string, unknown>;

type Opts = { now?: string };

const VALID_SOURCES: readonly EntrySource[] = ["telegram", "app", "csv", "api"];

// ============================================================================
// Resolvers de campo — populam `errors` e retornam null em falha
// ============================================================================

function requiredString(
  raw: unknown,
  errors: Record<string, string>,
  field: string,
  label: string,
  max = 200,
): string | null {
  const v = String(raw ?? "").trim();
  if (!v) {
    errors[field] = `${label} obrigatório`;
    return null;
  }
  if (v.length > max) {
    errors[field] = `${label} muito longo (máx ${max})`;
    return null;
  }
  return v;
}

function resolveAmount(raw: unknown, errors: Record<string, string>): number | null {
  const cents = parseBRLToCents(String(raw ?? ""));
  if (cents === null || cents <= 0) {
    errors.amount = "Valor deve ser maior que zero";
    return null;
  }
  return cents;
}

function resolveOccurredAt(
  raw: unknown,
  now: string,
  errors: Record<string, string>,
): string | null {
  if (raw == null || raw === "") return now;
  const d = new Date(String(raw));
  if (Number.isNaN(d.getTime())) {
    errors.occurred_at = "Data inválida";
    return null;
  }
  return d.toISOString();
}

/** Source default "app". Valores fora do enum caem em "app" silenciosamente (defesa). */
function resolveSource(raw: unknown): EntrySource {
  const s = raw == null || raw === "" ? "app" : String(raw);
  return (VALID_SOURCES as readonly string[]).includes(s) ? (s as EntrySource) : "app";
}

/**
 * Funding default "self". Ausente/inválido cai em "self" (defesa + conservador:
 * contar no próprio bolso nunca subestima o gasto do usuário no saldo).
 */
function resolveFunding(raw: unknown): FundingSource {
  const f = raw == null || raw === "" ? DEFAULT_FUNDING : String(raw);
  return isFundingSource(f) ? f : DEFAULT_FUNDING;
}

function hasErrors(errors: Record<string, string>): boolean {
  return Object.keys(errors).length > 0;
}

/** Resolve o "agora" — `opts.now` injetável pra testes determinísticos. */
function resolveNow(opts: Opts): string {
  return opts.now ?? new Date().toISOString();
}

/** Resposta de falha de validação padrão. `never` é assignável a qualquer `ActionResult<T>`. */
function fail(fieldErrors: Record<string, string>): ActionResult<never> {
  return { ok: false, error: "Dados inválidos", fieldErrors };
}

// ============================================================================
// Gastos
// ============================================================================

/**
 * Registra um gasto. Se `category` vier no input, é override manual (confidence
 * = 1, categorizer não é chamado). Senão, chama o {@link Categorizer}.
 *
 * **Resiliência**: se o categorizer lançar (LLM fora do ar), o gasto NÃO é
 * perdido — cai em `outros`/confidence 0, que já é o bucket de revisão manual.
 * O usuário vê e corrige depois. Falha de persistência (storage) sim retorna
 * `ok:false` — aí não tem o que salvar.
 *
 * Aceita `source`/`raw_text` opcionais pra reuso pelo webhook do Telegram
 * (Fase 3): da web vêm como "app"/null.
 */
export async function registerExpense(
  deps: WithStorageAndCategorizer,
  raw: RawInput,
  opts: Opts & { requestId?: string } = {},
): Promise<ActionResult<Expense>> {
  const now = resolveNow(opts);
  const errors: Record<string, string> = {};

  const description = requiredString(raw.description, errors, "description", "Descrição");
  const amount_cents = resolveAmount(raw.amount, errors);
  const occurred_at = resolveOccurredAt(raw.occurred_at, now, errors);

  let override: CategoryId | null = null;
  if (raw.category != null && raw.category !== "") {
    if (!isCategoryId(String(raw.category))) errors.category = "Categoria inválida";
    else override = String(raw.category) as CategoryId;
  }
  const overrideSub =
    raw.subcategory != null && String(raw.subcategory).trim() !== ""
      ? String(raw.subcategory).trim()
      : null;

  const source = resolveSource(raw.source);
  const funding = resolveFunding(raw.funding);
  const raw_text = raw.raw_text != null ? String(raw.raw_text) : null;

  // Checagem explícita de null estreita os tipos (sem `!` adiante).
  if (description === null || amount_cents === null || occurred_at === null || hasErrors(errors)) {
    return fail(errors);
  }

  let category: CategoryId;
  let subcategory: string | null;
  let confidence: number;
  if (override) {
    category = override;
    subcategory = overrideSub;
    confidence = 1;
  } else {
    try {
      const r = await deps.categorizer.categorize({ description, amount_cents });
      category = r.category;
      subcategory = r.subcategory;
      confidence = r.confidence;
    } catch {
      category = "outros";
      subcategory = null;
      confidence = 0;
    }
  }

  try {
    const input = {
      amount_cents,
      description,
      raw_text,
      source,
      funding,
      category,
      subcategory,
      confidence,
      occurred_at,
    };
    if (opts.requestId) {
      await deps.storage.insertExpenseIfNew(opts.requestId, input);
      const saved = await deps.storage.getExpense(opts.requestId);
      if (!saved || saved.source !== source || saved.amount_cents !== amount_cents || saved.description !== description || saved.funding !== funding) {
        return { ok: false, error: "Confira os lançamentos antes de repetir esse gasto." };
      }
      return { ok: true, data: saved };
    }
    const created = await deps.storage.createExpense(input);
    return { ok: true, data: created };
  } catch (e) {
    return { ok: false, error: `Falha ao salvar gasto: ${(e as Error).message}` };
  }
}

/**
 * Atualiza a categoria de um gasto (correção manual inline). Seta confidence=1
 * porque é decisão humana. `subcategory` opcional vira null se vazia.
 */
export async function updateExpenseCategory(
  deps: WithStorage,
  id: string,
  category: string,
  subcategory?: string | null,
): Promise<ActionResult<Expense>> {
  if (!id) return { ok: false, error: "id obrigatório" };
  if (!isCategoryId(category)) {
    return {
      ok: false,
      error: "Categoria inválida",
      fieldErrors: { category: "Categoria inválida" },
    };
  }
  const sub =
    subcategory != null && String(subcategory).trim() !== ""
      ? String(subcategory).trim()
      : null;
  try {
    const updated = await deps.storage.updateExpense(id, {
      category,
      subcategory: sub,
      confidence: 1,
    });
    return { ok: true, data: updated };
  } catch (e) {
    return { ok: false, error: `Falha ao atualizar: ${(e as Error).message}` };
  }
}

/** Remove um gasto. */
export async function deleteExpense(
  deps: WithStorage,
  id: string,
): Promise<ActionResult<{ id: string }>> {
  if (!id) return { ok: false, error: "id obrigatório" };
  try {
    await deps.storage.deleteExpense(id);
    return { ok: true, data: { id } };
  } catch (e) {
    return { ok: false, error: `Falha ao remover: ${(e as Error).message}` };
  }
}

// ============================================================================
// Receitas
// ============================================================================

/** Registra uma receita. Sem categorizer — income tem taxonomia própria (`source_kind`). */
export async function registerIncome(
  deps: WithStorage,
  raw: RawInput,
  opts: Opts = {},
): Promise<ActionResult<Income>> {
  const now = resolveNow(opts);
  const errors: Record<string, string> = {};

  const description = requiredString(raw.description, errors, "description", "Descrição");
  const amount_cents = resolveAmount(raw.amount, errors);
  const occurred_at = resolveOccurredAt(raw.occurred_at, now, errors);

  let source_kind: IncomeSourceId | null = null;
  const rawKind = String(raw.source_kind ?? "").trim();
  if (!rawKind) errors.source_kind = "Origem obrigatória";
  else if (!isIncomeSourceId(rawKind)) errors.source_kind = "Origem inválida";
  else source_kind = rawKind;

  const source = resolveSource(raw.source);

  if (
    description === null ||
    amount_cents === null ||
    occurred_at === null ||
    source_kind === null ||
    hasErrors(errors)
  ) {
    return fail(errors);
  }

  try {
    const created = await deps.storage.createIncome({
      amount_cents,
      description,
      source_kind,
      source,
      occurred_at,
    });
    return { ok: true, data: created };
  } catch (e) {
    return { ok: false, error: `Falha ao salvar entrada: ${(e as Error).message}` };
  }
}

// ============================================================================
// Investimentos
// ============================================================================

/** Registra um aporte. `account` é free-form (corretora). Não conta como gasto. */
export async function registerInvestment(
  deps: WithStorage,
  raw: RawInput,
  opts: Opts = {},
): Promise<ActionResult<Investment>> {
  const now = resolveNow(opts);
  const errors: Record<string, string> = {};

  const description = requiredString(raw.description, errors, "description", "Descrição");
  const amount_cents = resolveAmount(raw.amount, errors);
  const occurred_at = resolveOccurredAt(raw.occurred_at, now, errors);
  const account = requiredString(raw.account, errors, "account", "Conta", 60);

  const source = resolveSource(raw.source);

  if (
    description === null ||
    amount_cents === null ||
    occurred_at === null ||
    account === null ||
    hasErrors(errors)
  ) {
    return fail(errors);
  }

  try {
    const created = await deps.storage.createInvestment({
      amount_cents,
      description,
      account,
      source,
      occurred_at,
    });
    return { ok: true, data: created };
  } catch (e) {
    return { ok: false, error: `Falha ao salvar investimento: ${(e as Error).message}` };
  }
}
