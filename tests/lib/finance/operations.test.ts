import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  deleteExpense,
  registerExpense,
  registerIncome,
  registerInvestment,
  updateExpenseCategory,
} from "@/lib/finance/operations";
import {
  createInMemoryStorage,
  type FinanceStorage,
} from "@/lib/finance/storage";
import { createMockCategorizer } from "@/lib/finance/categorizer";

const NOW = "2026-05-24T12:00:00.000Z";

/** Categorizer mock que sempre devolve alimentacao/delivery 0.95. */
const happyCategorizer = createMockCategorizer(() => ({
  category: "alimentacao",
  subcategory: "delivery",
  confidence: 0.95,
}));

describe("registerExpense", () => {
  let storage: FinanceStorage;

  beforeEach(() => {
    storage = createInMemoryStorage();
  });

  it("auto-categoriza quando category não é informada", async () => {
    const result = await registerExpense(
      { storage, categorizer: happyCategorizer },
      { description: "iFood", amount: "50,30" },
      { now: NOW },
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.data.category).toBe("alimentacao");
    expect(result.data.subcategory).toBe("delivery");
    expect(result.data.confidence).toBe(0.95);
    expect(result.data.amount_cents).toBe(5030);
    expect(result.data.source).toBe("app");
    expect(result.data.occurred_at).toBe(NOW);
  });

  it("override manual de category seta confidence 1 e NÃO chama o categorizer", async () => {
    const spy = vi.fn(() => ({
      category: "lazer" as const,
      subcategory: null,
      confidence: 0.5,
    }));
    const result = await registerExpense(
      { storage, categorizer: createMockCategorizer(spy) },
      {
        description: "Mercado",
        amount: "230",
        category: "alimentacao",
        subcategory: "mercado",
      },
      { now: NOW },
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.data.category).toBe("alimentacao");
    expect(result.data.subcategory).toBe("mercado");
    expect(result.data.confidence).toBe(1);
    expect(spy).not.toHaveBeenCalled();
  });

  it("category override inválida → ok:false com fieldError", async () => {
    const result = await registerExpense(
      { storage, categorizer: happyCategorizer },
      { description: "X", amount: "50", category: "inexistente" },
      { now: NOW },
    );
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.fieldErrors?.category).toBeTruthy();
  });

  it("valor inválido → ok:false", async () => {
    const result = await registerExpense(
      { storage, categorizer: happyCategorizer },
      { description: "X", amount: "abc" },
      { now: NOW },
    );
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.fieldErrors?.amount).toBeTruthy();
  });

  it("valor zero ou negativo → ok:false", async () => {
    for (const amount of ["0", "-5"]) {
      const r = await registerExpense(
        { storage, categorizer: happyCategorizer },
        { description: "X", amount },
        { now: NOW },
      );
      expect(r.ok).toBe(false);
    }
  });

  it("descrição vazia → ok:false", async () => {
    const result = await registerExpense(
      { storage, categorizer: happyCategorizer },
      { description: "   ", amount: "50" },
      { now: NOW },
    );
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.fieldErrors?.description).toBeTruthy();
  });

  it("acumula múltiplos fieldErrors numa só resposta", async () => {
    const result = await registerExpense(
      { storage, categorizer: happyCategorizer },
      { description: "", amount: "" },
      { now: NOW },
    );
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.fieldErrors?.description).toBeTruthy();
    expect(result.fieldErrors?.amount).toBeTruthy();
  });

  it("data explícita é normalizada pra ISO", async () => {
    const result = await registerExpense(
      { storage, categorizer: happyCategorizer },
      { description: "X", amount: "10", occurred_at: "2026-05-20" },
      { now: NOW },
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.data.occurred_at).toBe("2026-05-20T00:00:00.000Z");
  });

  it("data inválida → ok:false", async () => {
    const result = await registerExpense(
      { storage, categorizer: happyCategorizer },
      { description: "X", amount: "10", occurred_at: "data-zoada" },
      { now: NOW },
    );
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.fieldErrors?.occurred_at).toBeTruthy();
  });

  it("sem occurred_at usa now padrão (ISO válido)", async () => {
    const result = await registerExpense(
      { storage, categorizer: happyCategorizer },
      { description: "X", amount: "10" },
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.data.occurred_at).toMatch(
      /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/,
    );
  });

  it("resiliência: categorizer que lança NÃO perde o gasto (cai em outros/0)", async () => {
    const throwing = createMockCategorizer(() => {
      throw new Error("OpenAI down");
    });
    const result = await registerExpense(
      { storage, categorizer: throwing },
      { description: "Algo", amount: "50" },
      { now: NOW },
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.data.category).toBe("outros");
    expect(result.data.confidence).toBe(0);
    // de fato persistiu
    const list = await storage.listExpenses({ from: NOW, to: NOW });
    expect(list).toHaveLength(1);
  });

  it("falha de persistência → ok:false", async () => {
    const failing = {
      createExpense: () => Promise.reject(new Error("db offline")),
    } as unknown as FinanceStorage;
    const result = await registerExpense(
      { storage: failing, categorizer: happyCategorizer },
      { description: "X", amount: "50" },
      { now: NOW },
    );
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error).toContain("Falha ao salvar");
  });

  it("propaga source e raw_text (reuso pelo Telegram)", async () => {
    const result = await registerExpense(
      { storage, categorizer: happyCategorizer },
      {
        description: "almoço",
        amount: "30",
        source: "telegram",
        raw_text: "30 almoço",
      },
      { now: NOW },
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.data.source).toBe("telegram");
    expect(result.data.raw_text).toBe("30 almoço");
  });

  it("source inválida cai em 'app' (defesa)", async () => {
    const result = await registerExpense(
      { storage, categorizer: happyCategorizer },
      { description: "X", amount: "10", source: "hackeado" },
      { now: NOW },
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.data.source).toBe("app");
  });

  it("funding default é 'self' quando não informado", async () => {
    const result = await registerExpense(
      { storage, categorizer: happyCategorizer },
      { description: "X", amount: "10" },
      { now: NOW },
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.data.funding).toBe("self");
  });

  it("funding 'sponsored' (cartão adicional) é registrado", async () => {
    const result = await registerExpense(
      { storage, categorizer: happyCategorizer },
      { description: "Almoço", amount: "40", funding: "sponsored" },
      { now: NOW },
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.data.funding).toBe("sponsored");
  });

  it("funding inválido cai em 'self' (defesa)", async () => {
    const result = await registerExpense(
      { storage, categorizer: happyCategorizer },
      { description: "X", amount: "10", funding: "cartao_do_vizinho" },
      { now: NOW },
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.data.funding).toBe("self");
  });
});

describe("updateExpenseCategory", () => {
  let storage: FinanceStorage;

  beforeEach(() => {
    storage = createInMemoryStorage();
  });

  it("atualiza categoria e seta confidence 1", async () => {
    const created = await registerExpense(
      { storage, categorizer: happyCategorizer },
      { description: "X", amount: "50" },
      { now: NOW },
    );
    if (!created.ok) throw new Error("setup falhou");

    const result = await updateExpenseCategory(
      { storage },
      created.data.id,
      "transporte",
      "uber",
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.data.category).toBe("transporte");
    expect(result.data.subcategory).toBe("uber");
    expect(result.data.confidence).toBe(1);
  });

  it("categoria inválida → ok:false", async () => {
    const result = await updateExpenseCategory({ storage }, "id", "zoado");
    expect(result.ok).toBe(false);
  });

  it("id vazio → ok:false", async () => {
    const result = await updateExpenseCategory({ storage }, "", "transporte");
    expect(result.ok).toBe(false);
  });

  it("id inexistente → ok:false (storage lança)", async () => {
    const result = await updateExpenseCategory({ storage }, "nope", "transporte");
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error).toContain("Falha ao atualizar");
  });
});

describe("deleteExpense", () => {
  it("remove o gasto", async () => {
    const storage = createInMemoryStorage();
    const created = await registerExpense(
      { storage, categorizer: happyCategorizer },
      { description: "X", amount: "50" },
      { now: NOW },
    );
    if (!created.ok) throw new Error("setup falhou");

    const result = await deleteExpense({ storage }, created.data.id);
    expect(result.ok).toBe(true);
    expect(await storage.getExpense(created.data.id)).toBeNull();
  });

  it("id vazio → ok:false", async () => {
    const result = await deleteExpense({ storage: createInMemoryStorage() }, "");
    expect(result.ok).toBe(false);
  });
});

describe("registerIncome", () => {
  let storage: FinanceStorage;

  beforeEach(() => {
    storage = createInMemoryStorage();
  });

  it("registra entrada com source_kind válido", async () => {
    const result = await registerIncome(
      { storage },
      { description: "Bolsa estágio", amount: "1500", source_kind: "estagio" },
      { now: NOW },
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.data.source_kind).toBe("estagio");
    expect(result.data.amount_cents).toBe(150000);
  });

  it("source_kind inválido → ok:false", async () => {
    const result = await registerIncome(
      { storage },
      { description: "X", amount: "100", source_kind: "salario" },
      { now: NOW },
    );
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.fieldErrors?.source_kind).toBeTruthy();
  });

  it("source_kind ausente → ok:false", async () => {
    const result = await registerIncome(
      { storage },
      { description: "X", amount: "100" },
      { now: NOW },
    );
    expect(result.ok).toBe(false);
  });
});

describe("registerInvestment", () => {
  let storage: FinanceStorage;

  beforeEach(() => {
    storage = createInMemoryStorage();
  });

  it("registra aporte com account", async () => {
    const result = await registerInvestment(
      { storage },
      { description: "Aporte mensal", amount: "300", account: "xp" },
      { now: NOW },
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.data.account).toBe("xp");
    expect(result.data.amount_cents).toBe(30000);
  });

  it("account vazio → ok:false", async () => {
    const result = await registerInvestment(
      { storage },
      { description: "X", amount: "300" },
      { now: NOW },
    );
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.fieldErrors?.account).toBeTruthy();
  });
});
