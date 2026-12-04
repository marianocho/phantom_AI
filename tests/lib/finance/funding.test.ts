import { describe, expect, it } from "vitest";
import {
  DEFAULT_FUNDING,
  FUNDING_SOURCES,
  isFundingSource,
} from "@/lib/finance/funding";

describe("FUNDING_SOURCES", () => {
  it("tem exatamente self e sponsored", () => {
    expect(FUNDING_SOURCES.map((f) => f.id).sort()).toEqual([
      "self",
      "sponsored",
    ]);
  });

  it("cada fonte tem label e descrição não-vazios", () => {
    for (const f of FUNDING_SOURCES) {
      expect(f.label.trim().length).toBeGreaterThan(0);
      expect(f.description.trim().length).toBeGreaterThan(0);
    }
  });
});

describe("DEFAULT_FUNDING", () => {
  it("é 'self' (maioria dos gastos sai do próprio bolso)", () => {
    expect(DEFAULT_FUNDING).toBe("self");
  });
});

describe("isFundingSource", () => {
  it("aceita os ids válidos", () => {
    expect(isFundingSource("self")).toBe(true);
    expect(isFundingSource("sponsored")).toBe(true);
  });

  it("rejeita desconhecidos", () => {
    expect(isFundingSource("")).toBe(false);
    expect(isFundingSource("pai")).toBe(false);
    expect(isFundingSource("SELF")).toBe(false);
  });
});
