import { describe, expect, it } from "vitest";
import {
  centsToReais,
  formatBRL,
  parseBRLToCents,
  reaisToCents,
} from "@/lib/finance/types";

describe("centsToReais / reaisToCents", () => {
  it("centsToReais converte integer pra float reais", () => {
    expect(centsToReais(5030)).toBe(50.3);
    expect(centsToReais(0)).toBe(0);
    expect(centsToReais(100000)).toBe(1000);
    expect(centsToReais(1)).toBe(0.01);
  });

  it("reaisToCents converte float reais pra integer", () => {
    expect(reaisToCents(50.3)).toBe(5030);
    expect(reaisToCents(0)).toBe(0);
    expect(reaisToCents(1000)).toBe(100000);
    expect(reaisToCents(0.01)).toBe(1);
  });

  it("reaisToCents lida com imprecisão de float", () => {
    // 0.1 + 0.2 = 0.30000000000000004 — Math.round resolve
    expect(reaisToCents(0.1 + 0.2)).toBe(30);
    // 50.30 * 100 dá 5030.000000000001 em alguns engines
    expect(reaisToCents(50.3)).toBe(5030);
  });

  it("round-trip preserva o valor", () => {
    for (const c of [0, 1, 100, 5030, 99999, 123456789]) {
      expect(reaisToCents(centsToReais(c))).toBe(c);
    }
  });
});

describe("formatBRL", () => {
  // Intl usa non-breaking space (U+00A0) entre símbolo e valor — usar regex
  // tolerante a qualquer whitespace pra não amarrar o teste ao caractere exato.

  it("formata zero", () => {
    expect(formatBRL(0)).toMatch(/R\$\s?0,00/);
  });

  it("formata centavos isolados", () => {
    expect(formatBRL(1)).toMatch(/R\$\s?0,01/);
    expect(formatBRL(99)).toMatch(/R\$\s?0,99/);
  });

  it("formata valores pequenos", () => {
    expect(formatBRL(5030)).toMatch(/R\$\s?50,30/);
  });

  it("formata milhares com separador", () => {
    expect(formatBRL(100000)).toMatch(/R\$\s?1\.000,00/);
    expect(formatBRL(1234567)).toMatch(/R\$\s?12\.345,67/);
  });
});

describe("parseBRLToCents", () => {
  it("dígitos puros viram reais", () => {
    expect(parseBRLToCents("50")).toBe(5000);
    expect(parseBRLToCents("0")).toBe(0);
    expect(parseBRLToCents("1234")).toBe(123400);
  });

  it("vírgula como decimal (pt-BR)", () => {
    expect(parseBRLToCents("50,30")).toBe(5030);
    expect(parseBRLToCents("0,99")).toBe(99);
    expect(parseBRLToCents("1234,56")).toBe(123456);
  });

  it("ponto como decimal (US / JS)", () => {
    expect(parseBRLToCents("50.30")).toBe(5030);
    expect(parseBRLToCents("50.3")).toBe(5030);
  });

  it("ponto milhar + vírgula decimal (BR completo)", () => {
    expect(parseBRLToCents("1.234,56")).toBe(123456);
    expect(parseBRLToCents("12.345.678,90")).toBe(1234567890);
  });

  it("ignora prefixo R$ e espaços", () => {
    expect(parseBRLToCents("R$ 50,30")).toBe(5030);
    expect(parseBRLToCents("R$50")).toBe(5000);
    expect(parseBRLToCents(" 50 ")).toBe(5000);
  });

  it("retorna null pra entradas inválidas", () => {
    expect(parseBRLToCents("")).toBeNull();
    expect(parseBRLToCents("   ")).toBeNull();
    expect(parseBRLToCents("abc")).toBeNull();
    expect(parseBRLToCents("5a")).toBeNull();
    expect(parseBRLToCents("-5")).toBeNull(); // negativo rejeitado
  });

  it("limitação documentada: '1.234' (só ponto) vira decimal, não milhar", () => {
    expect(parseBRLToCents("1.234")).toBe(123);
  });
});
