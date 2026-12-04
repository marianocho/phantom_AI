import { describe, expect, it } from "vitest";
import {
  CATEGORIES,
  FALLBACK_CATEGORY_ID,
  INCOME_SOURCES,
  categoriesPromptList,
  getCategory,
  isCategoryId,
  isIncomeSourceId,
} from "@/lib/finance/categories";

describe("CATEGORIES", () => {
  it("tem 10 categorias (9 reais + fallback)", () => {
    expect(CATEGORIES.length).toBe(10);
  });

  it("cada categoria tem id único", () => {
    const ids = CATEGORIES.map((c) => c.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("cada categoria tem ao menos 1 subcategoria", () => {
    for (const c of CATEGORIES) {
      expect(c.subcategories.length).toBeGreaterThan(0);
    }
  });

  it("cada categoria tem label e descrição não-vazios", () => {
    for (const c of CATEGORIES) {
      expect(c.label.trim().length).toBeGreaterThan(0);
      expect(c.description.trim().length).toBeGreaterThan(0);
    }
  });

  it("'outros' é o fallback canônico e existe em CATEGORIES", () => {
    expect(FALLBACK_CATEGORY_ID).toBe("outros");
    expect(getCategory(FALLBACK_CATEGORY_ID)).toBeDefined();
  });
});

describe("getCategory", () => {
  it("resolve uma categoria válida", () => {
    expect(getCategory("alimentacao")?.label).toBe("Alimentação");
    expect(getCategory("transporte")?.label).toBe("Transporte");
  });

  it("retorna undefined pra id desconhecido", () => {
    // @ts-expect-error testando id inválido em runtime
    expect(getCategory("inexistente")).toBeUndefined();
  });
});

describe("isCategoryId", () => {
  it("identifica ids válidos", () => {
    expect(isCategoryId("transporte")).toBe(true);
    expect(isCategoryId("outros")).toBe(true);
    expect(isCategoryId("alimentacao")).toBe(true);
  });

  it("rejeita strings desconhecidas", () => {
    expect(isCategoryId("")).toBe(false);
    expect(isCategoryId("alimentação")).toBe(false); // com acento — não é o id
    expect(isCategoryId("ALIMENTACAO")).toBe(false); // case-sensitive
    expect(isCategoryId("food")).toBe(false);
  });
});

describe("INCOME_SOURCES", () => {
  it("apresenta três fontes gerais de receita", () => {
    expect(INCOME_SOURCES.length).toBe(3);
    const ids = INCOME_SOURCES.map((s) => s.id).sort();
    expect(ids).toEqual(["extra", "trabalho", "transferencia"]);
  });

  it("cada fonte tem label e descrição não-vazios", () => {
    for (const s of INCOME_SOURCES) {
      expect(s.label.trim().length).toBeGreaterThan(0);
      expect(s.description.trim().length).toBeGreaterThan(0);
    }
  });
});

describe("isIncomeSourceId", () => {
  it("identifica fontes válidas", () => {
    expect(isIncomeSourceId("trabalho")).toBe(true);
    expect(isIncomeSourceId("transferencia")).toBe(true);
    expect(isIncomeSourceId("estagio")).toBe(true);
    expect(isIncomeSourceId("pais")).toBe(true);
    expect(isIncomeSourceId("extra")).toBe(true);
  });

  it("rejeita desconhecidas", () => {
    expect(isIncomeSourceId("salario")).toBe(false);
    expect(isIncomeSourceId("")).toBe(false);
  });
});

describe("categoriesPromptList", () => {
  it("inclui todas as categorias (id e label)", () => {
    const prompt = categoriesPromptList();
    for (const c of CATEGORIES) {
      expect(prompt).toContain(c.id);
      expect(prompt).toContain(c.label);
    }
  });

  it("inclui pelo menos uma subcategoria de cada", () => {
    const prompt = categoriesPromptList();
    for (const c of CATEGORIES) {
      expect(prompt).toContain(c.subcategories[0]);
    }
  });

  it("é determinístico (mesma saída em chamadas repetidas)", () => {
    expect(categoriesPromptList()).toBe(categoriesPromptList());
  });
});
