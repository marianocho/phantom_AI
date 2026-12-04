import { describe, expect, it } from "vitest";
import { localCategorizer } from "@/lib/finance/local-categorizer";

const categorize = (description: string) =>
  localCategorizer.categorize({ description, amount_cents: 2500 });

describe("localCategorizer", () => {
  it.each([
    ["Gastei vinte e cinco reais no Uber para voltar para casa.", "transporte"],
    ["Dois cafés, um para mim e outro para minha irmã", "alimentacao"],
    ["Reserva no teatro de domingo à tarde", "lazer"],
    ["Paguei a CONTA DE ÁGUA ontem", "moradia"],
    ["Os livros da disciplina saíram caros", "educacao"],
    ["Remédios na volta para casa", "saude"],
    ["As camisetas que faltavam para a viagem de amanhã", "outros"],
    ["Comprei camisetas na promoção de ontem", "compras"],
    ["Veio a mensalidade do iCloud no cartão", "assinaturas"],
    ["Contribuí para a vaquinha de despedida", "pessoas"],
    ["Hoje pedi pelo Uber Eats", "alimentacao"],
  ])("interpreta %s", async (description, expected) => {
    expect((await categorize(description)).category).toBe(expected);
  });

  it.each(["", "Passei no cartão", "R$ 99,00", "tem uberização no título", "Uber e cinema", "Paguei a mensalidade"])(
    "deixa %s para revisão", async (description) => {
      const result = await categorize(description);
      expect(result).toMatchObject({ category: "outros", subcategory: null });
      expect(result.confidence).toBeLessThan(0.6);
    },
  );

  it("a repetição da transcrição não aumenta a confiança", async () => {
    const single = await categorize("gastei com o metrô");
    expect(single.confidence).toBeGreaterThanOrEqual(0.6);
    expect(single.confidence).toBeLessThan(1);
    expect(await categorize("metrô, metrô, metrô")).toEqual(single);
  });
});
