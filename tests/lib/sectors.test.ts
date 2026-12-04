import { describe, expect, it } from "vitest";
import { SECTORS, getSector, type SectorId } from "@/lib/sectors";

describe("lib/sectors", () => {
  it("expõe os 4 setores na ordem canônica trabalho/faculdade/vida/financeiro", () => {
    expect(SECTORS).toHaveLength(4);
    expect(SECTORS.map((s) => s.id)).toEqual([
      "trabalho",
      "faculdade",
      "vida",
      "financeiro",
    ]);
  });

  it("cada setor tem todos os campos obrigatórios preenchidos", () => {
    for (const s of SECTORS) {
      expect(s.id).toBeTruthy();
      expect(s.href.startsWith("/setor/")).toBe(true);
      expect(s.href.endsWith(s.id)).toBe(true);
      expect(s.name).toBeTruthy();
      expect(s.codename).toBeTruthy();
      expect(s.role).toBeTruthy();
      expect(s.tagline).toBeTruthy();
      expect(s.description).toBeTruthy();
      expect(["atlas", "aurora", "echo", "vault"]).toContain(s.icon);
    }
  });

  it("nenhum setor expõe campo de cor (design é monocromático)", () => {
    for (const s of SECTORS) {
      expect((s as unknown as Record<string, unknown>).accent).toBeUndefined();
    }
  });

  it("codinomes são únicos (cada C-level tem identidade)", () => {
    const codes = SECTORS.map((s) => s.codename);
    expect(new Set(codes).size).toBe(codes.length);
  });

  it("getSector retorna o setor correto pelo id", () => {
    expect(getSector("trabalho")?.codename).toBe("Atlas");
    expect(getSector("financeiro")?.codename).toBe("Vault");
  });

  it("getSector retorna undefined para id inválido", () => {
    expect(getSector("xpto" as SectorId)).toBeUndefined();
  });
});
