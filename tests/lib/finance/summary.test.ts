import { describe, expect, it } from "vitest";
import {
  breakdownByCategory,
  sponsoredUsage,
  summarize,
} from "@/lib/finance/summary";
import type { Expense, Income, Investment } from "@/lib/finance/types";

const expense = (overrides: Partial<Expense> = {}): Expense => ({
  id: "e1",
  amount_cents: 5000,
  description: "X",
  raw_text: null,
  source: "app",
  funding: "self",
  category: "alimentacao",
  subcategory: null,
  confidence: 0.9,
  occurred_at: "2026-05-20T00:00:00.000Z",
  created_at: "2026-05-20T00:00:00.000Z",
  ...overrides,
});

const income = (overrides: Partial<Income> = {}): Income => ({
  id: "i1",
  amount_cents: 100000,
  description: "Y",
  source_kind: "estagio",
  source: "app",
  occurred_at: "2026-05-15T00:00:00.000Z",
  created_at: "2026-05-15T00:00:00.000Z",
  ...overrides,
});

const investment = (overrides: Partial<Investment> = {}): Investment => ({
  id: "inv1",
  amount_cents: 30000,
  description: "Z",
  account: "xp",
  source: "app",
  occurred_at: "2026-05-20T00:00:00.000Z",
  created_at: "2026-05-20T00:00:00.000Z",
  ...overrides,
});

describe("summarize", () => {
  it("retorna zeros pra coleções vazias", () => {
    expect(summarize([], [], [])).toEqual({
      totalIncomeCents: 0,
      totalExpenseCents: 0,
      selfExpenseCents: 0,
      sponsoredExpenseCents: 0,
      totalInvestmentCents: 0,
      balanceCents: 0,
      expenseCount: 0,
      selfExpenseCount: 0,
      sponsoredExpenseCount: 0,
      incomeCount: 0,
      investmentCount: 0,
    });
  });

  it("soma valores corretamente (todos self)", () => {
    const s = summarize(
      [expense({ amount_cents: 5000 }), expense({ amount_cents: 3000 })],
      [income({ amount_cents: 150000 })],
      [investment({ amount_cents: 20000 })],
    );
    expect(s.totalExpenseCents).toBe(8000);
    expect(s.selfExpenseCents).toBe(8000);
    expect(s.sponsoredExpenseCents).toBe(0);
    expect(s.totalIncomeCents).toBe(150000);
    expect(s.totalInvestmentCents).toBe(20000);
  });

  it("separa self de sponsored", () => {
    const s = summarize(
      [
        expense({ amount_cents: 5000, funding: "self" }),
        expense({ amount_cents: 3000, funding: "sponsored" }),
        expense({ amount_cents: 2000, funding: "sponsored" }),
      ],
      [],
      [],
    );
    expect(s.totalExpenseCents).toBe(10000); // consumo total
    expect(s.selfExpenseCents).toBe(5000);
    expect(s.sponsoredExpenseCents).toBe(5000);
    expect(s.selfExpenseCount).toBe(1);
    expect(s.sponsoredExpenseCount).toBe(2);
    expect(s.expenseCount).toBe(3);
  });

  it("balanceCents = income - selfExpense (sponsored NÃO entra)", () => {
    const s = summarize(
      [
        expense({ amount_cents: 30000, funding: "self" }),
        expense({ amount_cents: 180000, funding: "sponsored" }),
      ],
      [income({ amount_cents: 100000 })],
      [],
    );
    // saldo = 100k - 30k (self); os 180k do cartão adicional não descontam
    expect(s.balanceCents).toBe(70000);
  });

  it("cartão adicional não joga o saldo no vermelho", () => {
    // gasta 2000 no cartão adicional, 500 do próprio bolso, recebe 1000 PIX
    const s = summarize(
      [
        expense({ amount_cents: 200000, funding: "sponsored" }),
        expense({ amount_cents: 50000, funding: "self" }),
      ],
      [income({ amount_cents: 100000 })],
      [],
    );
    // saldo = 100k - 50k = +50k (positivo), apesar do consumo total de 250k
    expect(s.balanceCents).toBe(50000);
    expect(s.totalExpenseCents).toBe(250000);
  });

  it("balanceCents negativo quando gastou do próprio bolso mais que entrou", () => {
    const s = summarize(
      [expense({ amount_cents: 200000, funding: "self" })],
      [income({ amount_cents: 100000 })],
      [],
    );
    expect(s.balanceCents).toBe(-100000);
  });

  it("investment não afeta o saldo", () => {
    const s = summarize(
      [expense({ amount_cents: 30000, funding: "self" })],
      [income({ amount_cents: 100000 })],
      [investment({ amount_cents: 50000 })],
    );
    expect(s.balanceCents).toBe(70000);
    expect(s.totalInvestmentCents).toBe(50000);
  });

  it("counts contam cada lista", () => {
    const s = summarize(
      [expense({ id: "e1" }), expense({ id: "e2" }), expense({ id: "e3" })],
      [income({ id: "i1" })],
      [investment({ id: "inv1" }), investment({ id: "inv2" })],
    );
    expect(s.expenseCount).toBe(3);
    expect(s.incomeCount).toBe(1);
    expect(s.investmentCount).toBe(2);
  });
});

describe("breakdownByCategory", () => {
  it("retorna [] pra entrada vazia", () => {
    expect(breakdownByCategory([])).toEqual([]);
  });

  it("agrega gastos da mesma categoria somando valor e contagem", () => {
    const result = breakdownByCategory([
      expense({ category: "alimentacao", amount_cents: 5000 }),
      expense({ category: "alimentacao", amount_cents: 3000 }),
      expense({ category: "transporte", amount_cents: 2500 }),
    ]);
    expect(result).toEqual([
      { category: "alimentacao", totalCents: 8000, count: 2 },
      { category: "transporte", totalCents: 2500, count: 1 },
    ]);
  });

  it("ordena por totalCents descendente", () => {
    const result = breakdownByCategory([
      expense({ category: "transporte", amount_cents: 1000 }),
      expense({ category: "alimentacao", amount_cents: 5000 }),
      expense({ category: "lazer", amount_cents: 2500 }),
    ]);
    expect(result.map((r) => r.category)).toEqual([
      "alimentacao",
      "lazer",
      "transporte",
    ]);
  });

  it("mistura funding (consumo total) — caller filtra se quiser só self", () => {
    const all = [
      expense({ category: "alimentacao", amount_cents: 5000, funding: "self" }),
      expense({
        category: "alimentacao",
        amount_cents: 3000,
        funding: "sponsored",
      }),
    ];
    // sem filtro = consumo total
    expect(breakdownByCategory(all)[0].totalCents).toBe(8000);
    // filtrando self antes
    const selfOnly = all.filter((e) => e.funding === "self");
    expect(breakdownByCategory(selfOnly)[0].totalCents).toBe(5000);
  });
});

describe("sponsoredUsage", () => {
  it("soma só os gastos sponsored contra o limite", () => {
    const usage = sponsoredUsage(
      [
        expense({ amount_cents: 4000, funding: "sponsored" }),
        expense({ amount_cents: 3200, funding: "sponsored" }),
        expense({ amount_cents: 2000, funding: "self" }), // ignorado
      ],
      12000,
    );
    expect(usage.usedCents).toBe(7200);
    expect(usage.limitCents).toBe(12000);
    expect(usage.remainingCents).toBe(4800);
    expect(usage.ratio).toBeCloseTo(0.6);
  });

  it("apresenta somente o uso quando o limite não foi definido", () => {
    const usage = sponsoredUsage([
      expense({ amount_cents: 6000, funding: "sponsored" }),
    ]);
    expect(usage.limitCents).toBeNull();
    expect(usage.remainingCents).toBeNull();
    expect(usage.ratio).toBeNull();
    expect(usage.usedCents).toBe(6000);
  });

  it("remaining nunca fica negativo mesmo estourando o teto", () => {
    const usage = sponsoredUsage(
      [expense({ amount_cents: 14000, funding: "sponsored" })],
      12000,
    );
    expect(usage.remainingCents).toBe(0);
    expect(usage.ratio).toBeGreaterThan(1);
  });

  it("zero gastos sponsored → usado 0, ratio 0", () => {
    const usage = sponsoredUsage(
      [expense({ amount_cents: 2000, funding: "self" })],
      12000,
    );
    expect(usage.usedCents).toBe(0);
    expect(usage.ratio).toBe(0);
  });
});
