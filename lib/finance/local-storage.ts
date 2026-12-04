import { randomUUID } from "node:crypto";
import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import type { DatabaseSync } from "node:sqlite";
import type { DateRange, FinanceStorage } from "./storage";
import type { Expense, Income, Investment } from "./types";

type Entry = Expense | Income | Investment;
type Kind = "expense" | "income" | "investment";

/** SQLite pessoal. A chave única na tabela torna a importação segura entre processos. */
export function createLocalStorage(path: string): FinanceStorage & { close(): void } {
  // O caminho Supabase pode continuar em runtimes sem node:sqlite.
  const sqlite = process.getBuiltinModule?.("node:sqlite") as typeof import("node:sqlite") | undefined;
  if (!sqlite) throw new Error("O banco local do Vault precisa de Node.js 22.13 ou superior.");
  if (path !== ":memory:") mkdirSync(dirname(path), { recursive: true, mode: 0o700 });
  const db: DatabaseSync = new sqlite.DatabaseSync(path);
  db.exec(`
    PRAGMA busy_timeout = 5000;
    CREATE TABLE IF NOT EXISTS entries (
      id TEXT PRIMARY KEY,
      kind TEXT NOT NULL,
      body TEXT NOT NULL,
      occurred_at TEXT GENERATED ALWAYS AS (json_extract(body, '$.occurred_at')) STORED
    );
    CREATE INDEX IF NOT EXISTS entries_by_date ON entries(kind, occurred_at);
  `);
  const insert = db.prepare("INSERT INTO entries (id, kind, body) VALUES (?, ?, ?)");
  const insertOnce = db.prepare("INSERT INTO entries (id, kind, body) VALUES (?, ?, ?) ON CONFLICT(id) DO NOTHING");
  const findExpense = db.prepare("SELECT body FROM entries WHERE id = ? AND kind = 'expense'");
  const byRange = db.prepare("SELECT body FROM entries WHERE kind = ? AND occurred_at BETWEEN ? AND ? ORDER BY occurred_at DESC, id");

  function readExpense(id: string): Expense | null {
    const row = findExpense.get(id);
    return row ? JSON.parse(String(row.body)) as Expense : null;
  }

  function add<T extends Entry>(kind: Kind, input: Omit<T, "id" | "created_at">): T {
    const row = { ...input, id: randomUUID(), created_at: new Date().toISOString() } as T;
    insert.run(row.id, kind, JSON.stringify(row));
    return row;
  }

  function list<T extends Entry>(kind: Kind, range: DateRange): T[] {
    return byRange.all(kind, range.from, range.to).map(row => JSON.parse(String(row.body)) as T);
  }

  return {
    close() { db.close(); },
    async createExpense(input) { return add<Expense>("expense", input); },
    async insertExpenseIfNew(id, input) {
      const row: Expense = { ...input, id, created_at: new Date().toISOString() };
      return insertOnce.run(id, "expense", JSON.stringify(row)).changes === 1;
    },
    async getExpense(id) { return readExpense(id); },
    async listExpenses(range) { return list<Expense>("expense", range); },
    async updateExpense(id, patch) {
      db.exec("BEGIN IMMEDIATE");
      try {
        const previous = readExpense(id);
        if (!previous) throw new Error("Gasto não encontrado.");
        const row = { ...previous, ...patch };
        db.prepare("UPDATE entries SET body = ? WHERE id = ?").run(JSON.stringify(row), id);
        db.exec("COMMIT");
        return row;
      } catch (error) {
        db.exec("ROLLBACK");
        throw error;
      }
    },
    async deleteExpense(id) { db.prepare("DELETE FROM entries WHERE kind = 'expense' AND id = ?").run(id); },
    async createIncome(input) { return add<Income>("income", input); },
    async listIncomes(range) { return list<Income>("income", range); },
    async createInvestment(input) { return add<Investment>("investment", input); },
    async listInvestments(range) { return list<Investment>("investment", range); },
  };
}
