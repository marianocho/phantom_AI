// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { readNotesSummary } from "@/lib/finance/notes-summary";
import { createInMemoryStorage, type CreateExpenseInput } from "@/lib/finance/storage";
import { getVaultStorage, requireLocalVault } from "@/lib/finance/vault";

vi.mock("@/lib/finance/vault", () => ({ getVaultStorage: vi.fn(), requireLocalVault: vi.fn() }));

const note: CreateExpenseInput = {
  source: "apple_notes", occurred_at: "2024-06-02T03:00:00.000Z", amount_cents: 1250,
  description: "Exemplo", raw_text: "Texto fictício", category: "outros",
  funding: "self", subcategory: null, confidence: 0,
};

beforeEach(() => {
  vi.resetAllMocks();
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2024-06-04T02:00:00.000Z"));
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllEnvs(); });

describe("resumo local de notas importadas", () => {
  it("soma apenas as notas pela data da captura, incluindo o último instante local", async () => {
    const storage = createInMemoryStorage();
    vi.mocked(getVaultStorage).mockReturnValue(storage);
    await storage.createExpense(note);
    await storage.createExpense({ ...note, occurred_at: "2024-06-03T02:59:59.999Z", funding: "sponsored" });
    await storage.createExpense({ ...note, source: "app" });
    await storage.createExpense({ ...note, occurred_at: "2024-06-02T02:59:59.999Z" });
    await storage.createExpense({ ...note, occurred_at: "2024-06-03T03:00:00.000Z" });
    expect(await readNotesSummary("2024-06-02")).toEqual({
      day: "2024-06-02", status: "available", count: 2, totalCents: 2500,
    });
  });

  it("distingue dia futuro e dia consultado sem lançamentos", async () => {
    expect(await readNotesSummary("2024-06-04")).toEqual({
      day: "2024-06-04", status: "future", count: null, totalCents: null,
    });
    expect(getVaultStorage).not.toHaveBeenCalled();
    vi.mocked(getVaultStorage).mockReturnValue(createInMemoryStorage());
    expect(await readNotesSummary("2024-06-03")).toMatchObject({ status: "available", count: 0, totalCents: 0 });
  });

  it("consulta as bordas históricas do dia com a hora adiantada", async () => {
    const storage = createInMemoryStorage();
    const list = vi.spyOn(storage, "listExpenses");
    vi.mocked(getVaultStorage).mockReturnValue(storage);
    await readNotesSummary("2018-11-04");
    expect(list).toHaveBeenCalledWith({ from: "2018-11-04T03:00:00.000Z", to: "2018-11-05T01:59:59.999Z" });
  });

  it("recusa datas inválidas e acesso fora do Mac antes de abrir o armazenamento", async () => {
    await expect(readNotesSummary("2023-02-29")).rejects.toThrow("Dia de consulta inválido");
    vi.mocked(requireLocalVault).mockRejectedValueOnce(new Error("Acesso local"));
    await expect(readNotesSummary("2024-06-02")).rejects.toThrow("Acesso local");
    expect(getVaultStorage).not.toHaveBeenCalled();
  });

  it("mantém a consulta pessoal separada do armazenamento conectado", async () => {
    vi.stubEnv("VAULT_MODE", "connected");
    await expect(readNotesSummary("2024-06-02")).rejects.toThrow("exige o Vault local");
    expect(getVaultStorage).not.toHaveBeenCalled();
  });
});
