import { describe, expect, it } from "vitest";
import {
  getPeriodRange,
  isPeriodKind,
  parsePeriodParam,
  PERIODS,
} from "@/lib/finance/period";

describe("PERIODS", () => {
  it("expõe 4 períodos canônicos em ordem", () => {
    expect(PERIODS.map((p) => p.id)).toEqual([
      "semana",
      "mes",
      "semestre",
      "ano",
    ]);
  });

  it("cada período tem label não-vazio", () => {
    for (const p of PERIODS) {
      expect(p.label.trim().length).toBeGreaterThan(0);
    }
  });
});

describe("isPeriodKind", () => {
  it("identifica válidos", () => {
    expect(isPeriodKind("semana")).toBe(true);
    expect(isPeriodKind("mes")).toBe(true);
    expect(isPeriodKind("semestre")).toBe(true);
    expect(isPeriodKind("ano")).toBe(true);
  });

  it("rejeita inválidos", () => {
    expect(isPeriodKind("")).toBe(false);
    expect(isPeriodKind("dia")).toBe(false);
    expect(isPeriodKind("MES")).toBe(false); // case-sensitive
    expect(isPeriodKind("mês")).toBe(false); // com acento — não é o id
  });
});

describe("parsePeriodParam", () => {
  it("usa o param quando válido", () => {
    expect(parsePeriodParam("ano")).toBe("ano");
    expect(parsePeriodParam("semana")).toBe("semana");
  });

  it("fallback pra 'mes' quando ausente ou inválido", () => {
    expect(parsePeriodParam(undefined)).toBe("mes");
    expect(parsePeriodParam("")).toBe("mes");
    expect(parsePeriodParam("invalido")).toBe("mes");
  });
});

describe("getPeriodRange", () => {
  const ref = new Date("2026-05-24T14:30:00.000Z");

  it("semana = 7 dias até ref (ref - 6 dias 00:00 → ref)", () => {
    const range = getPeriodRange("semana", ref);
    expect(range.from).toBe("2026-05-18T00:00:00.000Z");
    expect(range.to).toBe("2026-05-24T14:30:00.000Z");
  });

  it("mes = dia 1 do mês de ref até ref", () => {
    const range = getPeriodRange("mes", ref);
    expect(range.from).toBe("2026-05-01T00:00:00.000Z");
    expect(range.to).toBe("2026-05-24T14:30:00.000Z");
  });

  it("semestre = 6 meses (ref - 5 meses, dia 1) até ref", () => {
    const range = getPeriodRange("semestre", ref);
    expect(range.from).toBe("2025-12-01T00:00:00.000Z");
    expect(range.to).toBe("2026-05-24T14:30:00.000Z");
  });

  it("ano = 1 de janeiro do ano de ref até ref", () => {
    const range = getPeriodRange("ano", ref);
    expect(range.from).toBe("2026-01-01T00:00:00.000Z");
    expect(range.to).toBe("2026-05-24T14:30:00.000Z");
  });

  it("semestre em janeiro cruza pro ano anterior (agosto)", () => {
    const jan = new Date("2026-01-15T12:00:00.000Z");
    const range = getPeriodRange("semestre", jan);
    expect(range.from).toBe("2025-08-01T00:00:00.000Z");
  });

  it("semana cruza fim de mês", () => {
    const earlyMonth = new Date("2026-06-03T10:00:00.000Z");
    const range = getPeriodRange("semana", earlyMonth);
    expect(range.from).toBe("2026-05-28T00:00:00.000Z");
  });

  it("ano em 1 de janeiro funciona", () => {
    const newYear = new Date("2026-01-01T08:00:00.000Z");
    const range = getPeriodRange("ano", newYear);
    expect(range.from).toBe("2026-01-01T00:00:00.000Z");
    expect(range.to).toBe("2026-01-01T08:00:00.000Z");
  });

  it("usa now() como default quando ref omitido (smoke test)", () => {
    const range = getPeriodRange("mes");
    expect(range.from).toMatch(/^\d{4}-\d{2}-01T00:00:00\.000Z$/);
    expect(range.to).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/);
  });

  it("range válido sempre tem from <= to", () => {
    for (const period of ["semana", "mes", "semestre", "ano"] as const) {
      const range = getPeriodRange(period, ref);
      expect(range.from.localeCompare(range.to)).toBeLessThanOrEqual(0);
    }
  });
});
