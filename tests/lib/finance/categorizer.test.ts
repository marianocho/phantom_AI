import { describe, expect, it, vi } from "vitest";
import type OpenAI from "openai";
import {
  createMockCategorizer,
  createOpenAICategorizer,
  type CategorizeInput,
  type CategorizeResult,
} from "@/lib/finance/categorizer";

/**
 * Helper: cria um fake do OpenAI client que retorna `content` fixo na
 * próxima chamada de `chat.completions.create`. Suficiente pros testes —
 * não precisamos do client real.
 */
function fakeOpenAI(content: string | null): {
  client: OpenAI;
  spy: ReturnType<typeof vi.fn>;
} {
  const spy = vi.fn().mockResolvedValue({
    choices: [{ message: { content } }],
  });
  return {
    client: { chat: { completions: { create: spy } } } as unknown as OpenAI,
    spy,
  };
}

const sampleInput: CategorizeInput = {
  description: "Almoço",
  amount_cents: 5030,
};

describe("createMockCategorizer", () => {
  it("retorna o que o resolver disser", async () => {
    const expected: CategorizeResult = {
      category: "alimentacao",
      subcategory: "delivery",
      confidence: 0.95,
    };
    const cat = createMockCategorizer(() => expected);
    const result = await cat.categorize(sampleInput);
    expect(result).toEqual(expected);
  });

  it("resolver recebe o input completo", async () => {
    let captured: CategorizeInput | null = null;
    const cat = createMockCategorizer((input) => {
      captured = input;
      return { category: "outros", subcategory: null, confidence: 0.5 };
    });
    await cat.categorize(sampleInput);
    expect(captured).toEqual(sampleInput);
  });
});

describe("createOpenAICategorizer — chamada ao client", () => {
  it("usa modelo default 'gpt-4o-mini', temperature 0, json_schema", async () => {
    const { client, spy } = fakeOpenAI(
      JSON.stringify({
        category: "alimentacao",
        subcategory: "restaurante",
        confidence: 0.9,
      }),
    );
    const cat = createOpenAICategorizer(client);
    await cat.categorize(sampleInput);

    expect(spy).toHaveBeenCalledTimes(1);
    const args = spy.mock.calls[0][0];
    expect(args.model).toBe("gpt-4o-mini");
    expect(args.temperature).toBe(0);
    expect(args.response_format.type).toBe("json_schema");
    expect(args.response_format.json_schema.strict).toBe(true);
  });

  it("modelo customizado é respeitado", async () => {
    const { client, spy } = fakeOpenAI(
      JSON.stringify({ category: "outros", subcategory: null, confidence: 0.1 }),
    );
    const cat = createOpenAICategorizer(client, { model: "gpt-4o" });
    await cat.categorize(sampleInput);
    expect(spy.mock.calls[0][0].model).toBe("gpt-4o");
  });

  it("manda user message no formato 'descrição R$valor' (vírgula decimal pt-BR)", async () => {
    const { client, spy } = fakeOpenAI(
      JSON.stringify({
        category: "alimentacao",
        subcategory: "restaurante",
        confidence: 0.9,
      }),
    );
    const cat = createOpenAICategorizer(client);
    await cat.categorize({ description: "Almoço", amount_cents: 5030 });
    const messages = spy.mock.calls[0][0].messages;
    const userMsg = messages.find((m: { role: string }) => m.role === "user");
    expect(userMsg.content).toBe("Almoço R$50,30");
  });
});

describe("createOpenAICategorizer — parsing e normalização", () => {
  it("parsea resposta válida", async () => {
    const { client } = fakeOpenAI(
      JSON.stringify({
        category: "transporte",
        subcategory: "uber",
        confidence: 0.99,
      }),
    );
    const cat = createOpenAICategorizer(client);
    const result = await cat.categorize(sampleInput);
    expect(result).toEqual({
      category: "transporte",
      subcategory: "uber",
      confidence: 0.99,
    });
  });

  it("força fallback 'outros' quando confidence < threshold (default 0.6)", async () => {
    const { client } = fakeOpenAI(
      JSON.stringify({
        category: "alimentacao",
        subcategory: "restaurante",
        confidence: 0.4,
      }),
    );
    const cat = createOpenAICategorizer(client);
    const result = await cat.categorize(sampleInput);
    expect(result.category).toBe("outros");
    expect(result.subcategory).toBeNull();
    expect(result.confidence).toBe(0.4); // valor original preservado pra UI
  });

  it("aceita confidence exatamente no threshold", async () => {
    const { client } = fakeOpenAI(
      JSON.stringify({
        category: "alimentacao",
        subcategory: "restaurante",
        confidence: 0.6,
      }),
    );
    const cat = createOpenAICategorizer(client, { minConfidence: 0.6 });
    const result = await cat.categorize(sampleInput);
    expect(result.category).toBe("alimentacao");
  });

  it("threshold custom respeitado", async () => {
    const { client } = fakeOpenAI(
      JSON.stringify({
        category: "alimentacao",
        subcategory: "restaurante",
        confidence: 0.7,
      }),
    );
    // threshold 0.8 — 0.7 abaixo, força fallback
    const cat = createOpenAICategorizer(client, { minConfidence: 0.8 });
    const result = await cat.categorize(sampleInput);
    expect(result.category).toBe("outros");
  });

  it("normaliza category desconhecida pra 'outros'", async () => {
    const { client } = fakeOpenAI(
      JSON.stringify({
        category: "inventada_que_nao_existe",
        subcategory: "x",
        confidence: 0.9,
      }),
    );
    const cat = createOpenAICategorizer(client);
    const result = await cat.categorize(sampleInput);
    expect(result.category).toBe("outros");
  });

  it("subcategory vazia ou não-string vira null", async () => {
    const { client } = fakeOpenAI(
      JSON.stringify({
        category: "alimentacao",
        subcategory: "",
        confidence: 0.9,
      }),
    );
    const cat = createOpenAICategorizer(client);
    const result = await cat.categorize(sampleInput);
    expect(result.subcategory).toBeNull();
  });

  it("clampa confidence > 1", async () => {
    const { client } = fakeOpenAI(
      JSON.stringify({
        category: "alimentacao",
        subcategory: "delivery",
        confidence: 1.5,
      }),
    );
    const cat = createOpenAICategorizer(client);
    const result = await cat.categorize(sampleInput);
    expect(result.confidence).toBe(1);
  });

  it("clampa confidence negativa", async () => {
    const { client } = fakeOpenAI(
      JSON.stringify({
        category: "alimentacao",
        subcategory: "delivery",
        confidence: -0.3,
      }),
    );
    const cat = createOpenAICategorizer(client);
    const result = await cat.categorize(sampleInput);
    expect(result.confidence).toBe(0);
    // confidence 0 < threshold → fallback
    expect(result.category).toBe("outros");
  });
});

describe("createOpenAICategorizer — erros", () => {
  it("lança quando content é null", async () => {
    const { client } = fakeOpenAI(null);
    const cat = createOpenAICategorizer(client);
    await expect(cat.categorize(sampleInput)).rejects.toThrow(/vazia/);
  });

  it("lança quando JSON é inválido", async () => {
    const { client } = fakeOpenAI("not json {{{");
    const cat = createOpenAICategorizer(client);
    await expect(cat.categorize(sampleInput)).rejects.toThrow(/JSON inválido/);
  });
});
