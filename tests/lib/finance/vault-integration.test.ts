// @vitest-environment node
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { toAppleExpenseCapture } from "@/lib/finance/apple-notes";
import { importAppleExpenses } from "@/lib/finance/import-apple-expenses";
import { localCategorizer } from "@/lib/finance/local-categorizer";
import { createLocalStorage } from "@/lib/finance/local-storage";
import { registerExpense, updateExpenseCategory } from "@/lib/finance/operations";
import { parseExpenseAmount } from "@/lib/finance/types";
import { vaultMonth } from "@/lib/finance/vault";

const dir = () => mkdtempSync(join(tmpdir(), "vault-test-"));
let folder: string | undefined;
afterEach(() => { if (folder) rmSync(folder, { force: true, recursive: true }); });
const now = "2026-12-03T12:00:00.000Z";
function capture(text: string) {
  return toAppleExpenseCapture({ id: "nota-de-teste", text, createdAt: now, hasAttachment: false, locked: false });
}

describe("Vault no Mac", () => {
  it("soma ditado e formulário, conserva correção e deduplica após reinício ou concorrência", async () => {
    folder = dir();
    const path = join(folder, "vault.sqlite");
    const storage = createLocalStorage(path);
    const second = createLocalStorage(path);
    const deps = { storage, categorizer: localCategorizer };
    const range = vaultMonth(new Date(now)).range;
    const note = capture("Gastei vinte e cinco reais no Uber");
    const ambiguous = await importAppleExpenses([capture("Uber")], storage, localCategorizer);
    expect(ambiguous.pending).toHaveLength(1);
    expect(await storage.listExpenses(range)).toEqual([]);
    const results = await Promise.all([storage, second].map(db => importAppleExpenses([note], db, localCategorizer)));
    expect(results.map(r => r.imported).sort()).toEqual([0, 1]);
    expect(await storage.getExpense(note.id)).toMatchObject({ category: "transporte", amount_cents: 2500, source: "apple_notes" });
    await updateExpenseCategory(deps, note.id, "lazer");
    for (let attempt = 0; attempt < 2; attempt++) {
      await registerExpense(deps, { description: "Almoço", amount: "32,50" }, { now, requestId: "form-retry" });
    }
    storage.close();
    second.close();
    const reopened = createLocalStorage(path);
    try {
      expect((await importAppleExpenses([note], reopened, localCategorizer)).alreadyImported).toBe(1);
      expect(await reopened.getExpense(note.id)).toMatchObject({ category: "lazer", confidence: 1 });
      const expenses = await reopened.listExpenses(range);
      expect(expenses).toHaveLength(2);
      expect(expenses.reduce((sum, expense) => sum + expense.amount_cents, 0)).toBe(5750);
    } finally { reopened.close(); }
  });

  it("atribui ao mês anterior as últimas horas do último dia em São Paulo", () => {
    expect(vaultMonth(new Date("2026-12-01T02:59:59Z")).range.from).toBe("2026-11-01T03:00:00.000Z");
    expect(vaultMonth(new Date("2026-12-01T03:00:00Z")).range.from).toBe("2026-12-01T03:00:00.000Z");
  });

  it("valida formatos de preço locais antes de sugerir ou salvar", () => {
    expect(["0", "-2", "1e2", "12,345", "2.12,3", "9999999999"].map(parseExpenseAmount)).toEqual(Array(6).fill(null));
    expect(["R$ 1.234", "1.234,50", "10.50", "0,01"].map(parseExpenseAmount)).toEqual([123400, 123450, 1050, 1]);
  });
});
