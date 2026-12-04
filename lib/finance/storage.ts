import type { SupabaseClient } from "@supabase/supabase-js";
import type { Expense, Income, Investment } from "./types";

/**
 * Camada de persistência do Vault — interface única expõe operações sem
 * acoplar à impl concreta. Permite swap fácil entre Supabase (produção),
 * in-memory (testes) e futuras impls (SQLite local, IndexedDB, etc).
 *
 * Convenção de erro: operações lançam Error em falha. Callers tratam com
 * try/catch ou deixam estourar pra um boundary (API Route, server action).
 * Não usamos Result<T,E> — exception keeps signal/noise alto.
 *
 * Schemas {@link Expense} / {@link Income} / {@link Investment} são a fonte
 * de verdade; tabelas no Supabase espelham (ver supabase/schema.sql).
 */
export type FinanceStorage = {
  createExpense(input: CreateExpenseInput): Promise<Expense>;
  /** Retorna false se a captura já foi gravada, preservando correções posteriores. */
  insertExpenseIfNew(id: string, input: CreateExpenseInput): Promise<boolean>;
  listExpenses(range: DateRange): Promise<Expense[]>;
  getExpense(id: string): Promise<Expense | null>;
  updateExpense(id: string, patch: Partial<CreateExpenseInput>): Promise<Expense>;
  deleteExpense(id: string): Promise<void>;

  createIncome(input: CreateIncomeInput): Promise<Income>;
  listIncomes(range: DateRange): Promise<Income[]>;

  createInvestment(input: CreateInvestmentInput): Promise<Investment>;
  listInvestments(range: DateRange): Promise<Investment[]>;
};

/** Entrada do `createExpense` — id e created_at são gerados pelo storage. */
export type CreateExpenseInput = Omit<Expense, "id" | "created_at">;
export type CreateIncomeInput = Omit<Income, "id" | "created_at">;
export type CreateInvestmentInput = Omit<Investment, "id" | "created_at">;

/**
 * Janela temporal (inclusive em ambas as bordas).
 * Strings ISO 8601 porque a comparação lexicográfica funciona como temporal
 * pra timestamps com timezone normalizado.
 */
export type DateRange = {
  from: string;
  to: string;
};

// ============================================================================
// Supabase impl
// ============================================================================

/**
 * Constrói um {@link FinanceStorage} backed pelo Supabase. Recebe o client
 * por injeção pra facilitar troca (server vs anon, mock em testes integração).
 *
 * Use junto de `getServerClient()` de {@link ./supabase}:
 * @example
 *   const storage = createSupabaseStorage(getServerClient());
 *   await storage.createExpense(...)
 */
/**
 * Desempacota uma resposta do Supabase: lança `Error` rotulado em falha,
 * senão devolve `data`. Centraliza o tratamento de erro que antes repetia em
 * cada método (DRY + um só ponto pra evoluir o formato do erro).
 */
function unwrap(
  label: string,
  res: { data: unknown; error: { message: string } | null },
): unknown {
  if (res.error) throw new Error(`${label}: ${res.error.message}`);
  return res.data;
}

export function createSupabaseStorage(client: SupabaseClient): FinanceStorage {
  /** Insere uma linha e devolve o registro criado (com id/created_at do banco). */
  const insertOne = async (
    table: string,
    input: Record<string, unknown>,
  ): Promise<unknown> =>
    unwrap(`create ${table}`, await client.from(table).insert(input).select().single());

  /** Lista por janela temporal, mais recente primeiro. Os 3 tipos compartilham essa query. */
  const listByRange = async (table: string, range: DateRange): Promise<unknown[]> => {
    const rows: unknown[] = [];
    const pageSize = 500;
    for (;;) {
      const result = await client.from(table).select("*")
        .gte("occurred_at", range.from).lte("occurred_at", range.to)
        .order("occurred_at", { ascending: false }).order("id")
        .range(rows.length, rows.length + pageSize - 1);
      const page = unwrap(`list ${table}`, result) as unknown[];
      rows.push(...page);
      if (page.length < pageSize) return rows;
    }
  };

  return {
    async createExpense(input) {
      return (await insertOne("expense", input)) as Expense;
    },
    async insertExpenseIfNew(id, input) {
      const result = await client.from("expense")
        .upsert({ ...input, id }, { onConflict: "id", ignoreDuplicates: true })
        .select("id");
      return (unwrap("import expense", result) as unknown[]).length > 0;
    },
    async listExpenses(range) {
      return (await listByRange("expense", range)) as Expense[];
    },
    async getExpense(id) {
      return (
        (unwrap(
          "getExpense",
          await client.from("expense").select("*").eq("id", id).maybeSingle(),
        ) as Expense | null) ?? null
      );
    },
    async updateExpense(id, patch) {
      return unwrap(
        "updateExpense",
        await client.from("expense").update(patch).eq("id", id).select().single(),
      ) as Expense;
    },
    async deleteExpense(id) {
      unwrap("deleteExpense", await client.from("expense").delete().eq("id", id));
    },

    async createIncome(input) {
      return (await insertOne("income", input)) as Income;
    },
    async listIncomes(range) {
      return (await listByRange("income", range)) as Income[];
    },

    async createInvestment(input) {
      return (await insertOne("investment", input)) as Investment;
    },
    async listInvestments(range) {
      return (await listByRange("investment", range)) as Investment[];
    },
  };
}

// ============================================================================
// In-memory impl (testes + prototipagem rápida)
// ============================================================================

/**
 * Constrói um {@link FinanceStorage} 100% em memória. Não persiste — some
 * quando o processo morre. Uso primário: testes unit (cada `beforeEach`
 * cria uma instância isolada).
 *
 * @param idGen fábrica de IDs custom — default usa contador determinístico
 *              ("mem-1", "mem-2", …) pra testes terem snapshots estáveis.
 */
export function createInMemoryStorage(idGen?: () => string): FinanceStorage {
  let counter = 0;
  const nextId = idGen ?? (() => `mem-${++counter}`);

  const expenses = new Map<string, Expense>();
  const incomes = new Map<string, Income>();
  const investments = new Map<string, Investment>();

  const inRangeDesc = <T extends { occurred_at: string }>(
    items: T[],
    range: DateRange,
  ): T[] =>
    items
      .filter((i) => i.occurred_at >= range.from && i.occurred_at <= range.to)
      .sort((a, b) => b.occurred_at.localeCompare(a.occurred_at));

  return {
    async createExpense(input) {
      const expense: Expense = {
        ...input,
        id: nextId(),
        created_at: new Date().toISOString(),
      };
      expenses.set(expense.id, expense);
      return expense;
    },
    async insertExpenseIfNew(id, input) {
      if (expenses.has(id)) return false;
      expenses.set(id, { ...input, id, created_at: new Date().toISOString() });
      return true;
    },
    async listExpenses(range) {
      return inRangeDesc(Array.from(expenses.values()), range);
    },
    async getExpense(id) {
      return expenses.get(id) ?? null;
    },
    async updateExpense(id, patch) {
      const current = expenses.get(id);
      if (!current) throw new Error(`updateExpense: id ${id} não encontrado`);
      const updated: Expense = { ...current, ...patch };
      expenses.set(id, updated);
      return updated;
    },
    async deleteExpense(id) {
      expenses.delete(id);
    },

    async createIncome(input) {
      const income: Income = {
        ...input,
        id: nextId(),
        created_at: new Date().toISOString(),
      };
      incomes.set(income.id, income);
      return income;
    },
    async listIncomes(range) {
      return inRangeDesc(Array.from(incomes.values()), range);
    },

    async createInvestment(input) {
      const investment: Investment = {
        ...input,
        id: nextId(),
        created_at: new Date().toISOString(),
      };
      investments.set(investment.id, investment);
      return investment;
    },
    async listInvestments(range) {
      return inRangeDesc(Array.from(investments.values()), range);
    },
  };
}
