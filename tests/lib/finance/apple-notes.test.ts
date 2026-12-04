// @vitest-environment node
import { describe, expect, it } from "vitest";
import { parseExpenseDictation } from "@/lib/finance/apple-notes-parser";
import { toAppleExpenseCapture } from "@/lib/finance/apple-notes";

describe("ditado de uma despesa", () => {
  it("identifica o cartão adicional somente quando o ditado especifica o pagamento", () => {
    expect(parseExpenseDictation("Gastei 25 reais no Uber com o cartão adicional do meu pai").draft)
      .toEqual({ amountCents: 2500, description: "Uber", funding: "sponsored" });
    expect(parseExpenseDictation("Gastei 25 reais no Uber com o cartão adicional").draft)
      .toEqual({ amountCents: 2500, description: "Uber", funding: "sponsored" });
    expect(parseExpenseDictation("Presente do meu pai, 25 reais").draft?.funding).toBeUndefined();
  });
  it.each([
    ["Gastei vinte e cinco reais no Uber", "Uber", 2500],
    ["Paguei trinta e dois reais e cinquenta centavos no almoço.", "almoço", 3250],
    ["Café, R$ 12,50", "Café", 1250],
    ["mercado, R$ 1.234,56", "mercado", 123456],
    ["Mensalidade R$1.000", "Mensalidade", 100000],
    ["Estacionamento, 75 centavos", "Estacionamento", 75],
    ["R$ 45,90 de combustível", "combustível", 4590],
    ["Paguei quatrocentos e vinte e sete reais e nove no mercado", "mercado", 42709],
    ["Uber 25,50", "Uber", 2550],
    ["gastei trinta vírgula cinco reais no Uber", "Uber", 3050],
    ["café, dez vírgula cinquenta e cinco reais", "café", 1055],
    ["um vírgula zero cinco reais no pão", "pão", 105],
    ["Paguei 12 reais e 5 centavos no pão", "pão", 1205],
    ["dois mil e quinze reais de aluguel", "aluguel", 201500],
  ])("%s", (text, description, amountCents) => {
    expect(parseExpenseDictation(String(text))).toEqual({ draft: { description, amountCents }, reviewReason: null });
  });

  it.each([
    "", "lembrete do supermercado", "doze reais", "ônibus R$ 0", "12 reais no Uber e 30 reais no cinema",
    "Uber 20 ou 25", "R$ -30 no cinema", "-R$ 30 no cinema", "Gastei 20 reais e 100 centavos no café",
    "Café, USD $25", "não gastei 30 reais", "vou pagar 12 reais no café", "ontem paguei 15 reais no táxi",
    "um vírgula 005 reais no café", "-quinze reais no táxi", "menos de quinze reais no ônibus", "café vinte e almoço trinta reais", "dois cafés vinte reais cada",
    "gastei vinte reais e um café", "vinte ponto cinco reais no café", "dois vírgula quinhentos reais no café",
    "vou gastar trinta reais no café", "gastei 20,2,5 reais hoje", "passagem R$ -1,50",
    "paguei 2 cafés", "comprei 2 cafés por 10 reais cada", "Uber R$ 1,23456", "academia em 12/10 por 80 reais",
  ])("pede revisão para %s", (text) => {
    expect(parseExpenseDictation(text)).toEqual({ draft: null, reviewReason: expect.any(String) });
  });
});

describe("capturas do Notas", () => {
  const note = {
    id: "test-note-1", text: "Táxi 25,50", createdAt: "2026-12-01T02:45:00.000Z",
    hasAttachment: false, locked: false,
  };
  it("reutiliza o id mesmo após edição ou reprocessamento e mantém o instante original", () => {
    const capture = toAppleExpenseCapture(note);
    expect(capture.occurredAt).toBe(note.createdAt);
    expect(capture.draft?.amountCents).toBe(2550);
    expect(capture.id).toMatch(/^[a-f0-9]{8}-[a-f0-9]{4}-8[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/);
    expect(toAppleExpenseCapture({ ...note, text: "Táxi 25,51" }).id).toBe(capture.id);
    expect(toAppleExpenseCapture({ ...note, id: "test-note-2" }).id).not.toBe(capture.id);
  });
  it("mantém nota com áudio anexo ou bloqueada fora dos totais", () => {
    expect(toAppleExpenseCapture({ ...note, hasAttachment: true }).draft).toBeNull();
    expect(toAppleExpenseCapture({ ...note, locked: true }).draft).toBeNull();
  });
});
