import { beforeEach, describe, expect, it } from "vitest";
import {
  createInMemoryStorage,
  type CreateExpenseInput,
  type FinanceStorage,
} from "@/lib/finance/storage";

const baseExpense: CreateExpenseInput = {
  amount_cents: 5030,
  description: "Almoço",
  raw_text: null,
  source: "app",
  funding: "self",
  category: "alimentacao",
  subcategory: "restaurante",
  confidence: 0.94,
  occurred_at: "2026-05-21T12:00:00.000Z",
};

describe("FinanceStorage — in-memory impl", () => {
  let storage: FinanceStorage;

  beforeEach(() => {
    storage = createInMemoryStorage();
  });

  describe("expense CRUD", () => {
    it("createExpense gera id + created_at e preserva o input", async () => {
      const created = await storage.createExpense(baseExpense);
      expect(created.id).toBeTruthy();
      expect(created.created_at).toBeTruthy();
      expect(created.amount_cents).toBe(5030);
      expect(created.category).toBe("alimentacao");
      expect(created.subcategory).toBe("restaurante");
    });

    it("getExpense retorna o registro criado", async () => {
      const created = await storage.createExpense(baseExpense);
      const fetched = await storage.getExpense(created.id);
      expect(fetched).toEqual(created);
    });

    it("getExpense retorna null pra id inexistente", async () => {
      expect(await storage.getExpense("nope")).toBeNull();
    });

    it("updateExpense aplica patch parcial e preserva o id", async () => {
      const created = await storage.createExpense(baseExpense);
      const updated = await storage.updateExpense(created.id, {
        amount_cents: 6000,
        subcategory: "delivery",
      });
      expect(updated.id).toBe(created.id);
      expect(updated.amount_cents).toBe(6000);
      expect(updated.subcategory).toBe("delivery");
      // campos não-patchados preservados
      expect(updated.category).toBe("alimentacao");
      expect(updated.description).toBe("Almoço");
    });

    it("updateExpense lança pra id inexistente", async () => {
      await expect(storage.updateExpense("nope", {})).rejects.toThrow(
        /não encontrado/,
      );
    });

    it("deleteExpense remove e idempotente", async () => {
      const created = await storage.createExpense(baseExpense);
      await storage.deleteExpense(created.id);
      expect(await storage.getExpense(created.id)).toBeNull();
      // segunda chamada não lança
      await expect(storage.deleteExpense(created.id)).resolves.toBeUndefined();
    });
  });

  describe("listExpenses", () => {
    beforeEach(async () => {
      const dates = [
        "2026-05-10T00:00:00.000Z",
        "2026-05-15T00:00:00.000Z",
        "2026-05-20T00:00:00.000Z",
        "2026-05-25T00:00:00.000Z",
      ];
      for (const occurred_at of dates) {
        await storage.createExpense({ ...baseExpense, occurred_at });
      }
    });

    it("filtra por range inclusive", async () => {
      const result = await storage.listExpenses({
        from: "2026-05-12T00:00:00.000Z",
        to: "2026-05-22T00:00:00.000Z",
      });
      expect(result).toHaveLength(2);
    });

    it("ordena por occurred_at desc (mais recente primeiro)", async () => {
      const result = await storage.listExpenses({
        from: "2026-05-01T00:00:00.000Z",
        to: "2026-05-31T00:00:00.000Z",
      });
      expect(result.map((e) => e.occurred_at)).toEqual([
        "2026-05-25T00:00:00.000Z",
        "2026-05-20T00:00:00.000Z",
        "2026-05-15T00:00:00.000Z",
        "2026-05-10T00:00:00.000Z",
      ]);
    });

    it("inclui as bordas do range (from e to)", async () => {
      const result = await storage.listExpenses({
        from: "2026-05-10T00:00:00.000Z",
        to: "2026-05-25T00:00:00.000Z",
      });
      expect(result).toHaveLength(4);
    });

    it("retorna [] quando vazio", async () => {
      const empty = createInMemoryStorage();
      expect(
        await empty.listExpenses({
          from: "2000-01-01T00:00:00.000Z",
          to: "2099-12-31T00:00:00.000Z",
        }),
      ).toEqual([]);
    });
  });

  describe("income", () => {
    it("cria e lista", async () => {
      const created = await storage.createIncome({
        amount_cents: 150000,
        description: "Bolsa estágio maio",
        source_kind: "estagio",
        source: "app",
        occurred_at: "2026-05-15T00:00:00.000Z",
      });
      expect(created.source_kind).toBe("estagio");

      const list = await storage.listIncomes({
        from: "2026-05-01T00:00:00.000Z",
        to: "2026-05-31T00:00:00.000Z",
      });
      expect(list).toHaveLength(1);
      expect(list[0].id).toBe(created.id);
    });
  });

  describe("investment", () => {
    it("cria e lista", async () => {
      const created = await storage.createInvestment({
        amount_cents: 30000,
        description: "Aporte mensal XP",
        account: "xp",
        source: "app",
        occurred_at: "2026-05-20T00:00:00.000Z",
      });
      expect(created.account).toBe("xp");

      const list = await storage.listInvestments({
        from: "2026-05-01T00:00:00.000Z",
        to: "2026-05-31T00:00:00.000Z",
      });
      expect(list).toHaveLength(1);
      expect(list[0].id).toBe(created.id);
    });
  });

  describe("isolamento entre instâncias", () => {
    it("instâncias separadas não compartilham estado", async () => {
      const a = createInMemoryStorage();
      const b = createInMemoryStorage();
      await a.createExpense(baseExpense);

      const aList = await a.listExpenses({
        from: "2000-01-01T00:00:00.000Z",
        to: "2099-12-31T00:00:00.000Z",
      });
      const bList = await b.listExpenses({
        from: "2000-01-01T00:00:00.000Z",
        to: "2099-12-31T00:00:00.000Z",
      });
      expect(aList).toHaveLength(1);
      expect(bList).toHaveLength(0);
    });

    it("idGen customizado é usado", async () => {
      const custom = createInMemoryStorage(() => "fixed-id");
      const created = await custom.createExpense(baseExpense);
      expect(created.id).toBe("fixed-id");
    });
  });
});
