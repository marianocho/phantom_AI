import type OpenAI from "openai";
import {
  CATEGORIES,
  FALLBACK_CATEGORY_ID,
  categoriesPromptList,
  isCategoryId,
  type CategoryId,
} from "./categories";
import { centsToReais, type Cents } from "./types";

/**
 * Categorizer — classifica um gasto em (category, subcategory, confidence).
 *
 * Interface abstrai a impl: produção usa OpenAI, testes/dev usam mock
 * determinístico. Trocar provider (Claude, Gemini, Ollama) é escrever uma
 * nova função `createXCategorizer(...)`.
 */
export type Categorizer = {
  categorize(input: CategorizeInput): Promise<CategorizeResult>;
};

export type CategorizeInput = {
  description: string;
  amount_cents: Cents;
};

export type CategorizeResult = {
  category: CategoryId;
  subcategory: string | null;
  /** 0–1. Quando < threshold, `category` vira `outros` (mas o valor original é preservado pra debug/UI). */
  confidence: number;
};

// ============================================================================
// OpenAI impl
// ============================================================================

export type OpenAICategorizerOptions = {
  /** Default `"gpt-4o-mini"` — barato, rápido, suficiente pra essa task. */
  model?: string;
  /**
   * Confiança mínima pra aceitar a categoria sugerida. Abaixo disso, força
   * `category="outros"` (subcategory=null) pra revisão manual. A confidence
   * original é mantida no retorno pra você poder ordenar "menor confiança
   * primeiro" na UI de revisão.
   *
   * Default `0.6`.
   */
  minConfidence?: number;
};

/**
 * Constrói um {@link Categorizer} backed pela OpenAI Chat Completions.
 *
 * Estratégia:
 * - **Structured output** via JSON schema (`response_format`) — output
 *   sempre tem a forma certa, sem regex parsing frágil.
 * - **Temperature 0** — determinístico, mesma entrada → mesma saída.
 * - **System prompt estável + extenso** (taxonomia + few-shot) — fica acima
 *   de 1024 tokens pro prompt caching automático do OpenAI ativar e
 *   derrubar o custo de chamadas repetidas em ~10x.
 *
 * Use junto de `getOpenAIClient()` de {@link ./openai}:
 * @example
 *   const cat = createOpenAICategorizer(getOpenAIClient());
 *   const result = await cat.categorize({ description: "iFood", amount_cents: 5030 });
 */
export function createOpenAICategorizer(
  client: OpenAI,
  options: OpenAICategorizerOptions = {},
): Categorizer {
  const model = options.model ?? "gpt-4o-mini";
  const minConfidence = options.minConfidence ?? 0.6;

  return {
    async categorize({ description, amount_cents }) {
      const amount = centsToReais(amount_cents).toFixed(2).replace(".", ",");

      const response = await client.chat.completions.create({
        model,
        temperature: 0,
        messages: [
          { role: "system", content: SYSTEM_PROMPT },
          { role: "user", content: `${description} R$${amount}` },
        ],
        response_format: {
          type: "json_schema",
          json_schema: {
            name: "categorize_result",
            strict: true,
            schema: JSON_SCHEMA,
          },
        },
      });

      const content = response.choices[0]?.message?.content;
      if (!content) {
        throw new Error("Categorizer: resposta vazia do LLM");
      }

      let parsed: unknown;
      try {
        parsed = JSON.parse(content);
      } catch (e) {
        throw new Error(
          `Categorizer: JSON inválido na resposta — ${(e as Error).message}`,
        );
      }

      return normalizeResult(parsed, minConfidence);
    },
  };
}

// ============================================================================
// Mock impl (testes + dev local sem queimar tokens)
// ============================================================================

/**
 * Constrói um {@link Categorizer} determinístico pra testes ou dev local.
 *
 * @param resolver função que recebe o input e retorna o resultado. Útil pra
 *                 simular diferentes cenários sem mockar o SDK.
 *
 * @example
 *   const mock = createMockCategorizer((input) =>
 *     input.description.includes("ifood")
 *       ? { category: "alimentacao", subcategory: "delivery", confidence: 0.95 }
 *       : { category: "outros", subcategory: null, confidence: 0.3 }
 *   );
 */
export function createMockCategorizer(
  resolver: (input: CategorizeInput) => CategorizeResult,
): Categorizer {
  return {
    async categorize(input) {
      return resolver(input);
    },
  };
}

// ============================================================================
// Internals
// ============================================================================

/**
 * Normaliza o objeto cru do LLM em {@link CategorizeResult}:
 * - category desconhecida → fallback "outros"
 * - subcategory não-string → null
 * - confidence fora de [0,1] → clampa
 * - confidence abaixo do threshold → força fallback, mas preserva o valor
 *   original pra você ver na UI ("LLM achou que era alimentação com 40%")
 */
function normalizeResult(
  raw: unknown,
  minConfidence: number,
): CategorizeResult {
  if (typeof raw !== "object" || raw === null) {
    throw new Error("Categorizer: resposta do LLM não é objeto");
  }
  const obj = raw as {
    category?: unknown;
    subcategory?: unknown;
    confidence?: unknown;
  };

  const category =
    typeof obj.category === "string" && isCategoryId(obj.category)
      ? obj.category
      : FALLBACK_CATEGORY_ID;
  const subcategory =
    typeof obj.subcategory === "string" && obj.subcategory.length > 0
      ? obj.subcategory
      : null;
  const confidence =
    typeof obj.confidence === "number" ? clamp01(obj.confidence) : 0;

  if (confidence < minConfidence) {
    return {
      category: FALLBACK_CATEGORY_ID,
      subcategory: null,
      confidence,
    };
  }
  return { category, subcategory, confidence };
}

function clamp01(n: number): number {
  if (Number.isNaN(n)) return 0;
  return Math.max(0, Math.min(1, n));
}

const SYSTEM_PROMPT = `Você é um classificador de gastos financeiros pra um app pessoal brasileiro.

Dado um gasto (descrição + valor em reais), retorne JSON com:
- category: id exato da categoria (uma das listadas)
- subcategory: id exato da subcategoria (uma das listadas dentro da categoria) ou null se não for clara
- confidence: número de 0 a 1 indicando sua confiança na classificação

Regras:
- Se a descrição é ambígua, vazia ou sem sentido, retorne category="outros" com confidence baixo (< 0.3).
- Use SEMPRE o id em snake_case (ex: "transporte_publico", "plano_saude"), não o label em português com acentos.
- subcategory pode ser null quando a categoria está clara mas a subcategoria não.
- Não invente categorias. Use apenas os ids listados.

CATEGORIAS DISPONÍVEIS:
${categoriesPromptList()}

EXEMPLOS:
Entrada: "Almoço no restaurante" R$50,00
Saída: {"category": "alimentacao", "subcategory": "restaurante", "confidence": 0.92}

Entrada: "iFood Sushi" R$80,00
Saída: {"category": "alimentacao", "subcategory": "delivery", "confidence": 0.98}

Entrada: "Mercado Pão de Açúcar" R$230,00
Saída: {"category": "alimentacao", "subcategory": "mercado", "confidence": 0.99}

Entrada: "Uber pra casa" R$25,00
Saída: {"category": "transporte", "subcategory": "uber", "confidence": 0.99}

Entrada: "Gasolina shell" R$120,00
Saída: {"category": "transporte", "subcategory": "combustivel", "confidence": 0.98}

Entrada: "ChatGPT Plus" R$100,00
Saída: {"category": "assinaturas", "subcategory": "ia", "confidence": 0.97}

Entrada: "iCloud 200gb" R$10,90
Saída: {"category": "assinaturas", "subcategory": "nuvem", "confidence": 0.96}

Entrada: "Netflix" R$55,90
Saída: {"category": "lazer", "subcategory": "streaming", "confidence": 0.97}

Entrada: "Academia Smart Fit" R$120,00
Saída: {"category": "saude", "subcategory": "academia", "confidence": 0.98}

Entrada: "Terapia" R$200,00
Saída: {"category": "saude", "subcategory": "terapia", "confidence": 0.97}

Entrada: "Presente de aniversário" R$200,00
Saída: {"category": "pessoas", "subcategory": "presente", "confidence": 0.92}

Entrada: "Jantar no restaurante" R$180,00
Saída: {"category": "alimentacao", "subcategory": "restaurante", "confidence": 0.85}

Entrada: "Livro de algoritmos" R$120,00
Saída: {"category": "educacao", "subcategory": "livro", "confidence": 0.95}

Entrada: "kkkkkk" R$50,00
Saída: {"category": "outros", "subcategory": null, "confidence": 0.0}

Entrada: "asdf" R$10,00
Saída: {"category": "outros", "subcategory": null, "confidence": 0.0}`;

const JSON_SCHEMA = {
  type: "object",
  properties: {
    category: { type: "string", enum: CATEGORIES.map((c) => c.id) },
    subcategory: { anyOf: [{ type: "string" }, { type: "null" }] },
    confidence: { type: "number", minimum: 0, maximum: 1 },
  },
  required: ["category", "subcategory", "confidence"],
  additionalProperties: false,
};
