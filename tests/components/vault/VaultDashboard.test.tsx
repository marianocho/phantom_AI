import { StrictMode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import VaultDashboard from "@/components/vault/VaultDashboard";
import { formatBRL, type Expense } from "@/lib/finance/types";
import {
  registerExpenseAction, suggestExpenseCategoryAction, syncAppleNotesAction, updateExpenseCategoryAction,
} from "@/app/setor/financeiro/actions";

vi.mock("@/app/setor/financeiro/actions", () => ({
  registerExpenseAction: vi.fn(),
  suggestExpenseCategoryAction: vi.fn(),
  syncAppleNotesAction: vi.fn(),
  updateExpenseCategoryAction: vi.fn(),
}));

const expense: Expense = {
  id: "1", description: "Uber", amount_cents: 2590, funding: "self", category: "transporte",
  source: "app", raw_text: null, subcategory: "uber", confidence: 1,
  occurred_at: "2026-12-03T18:00:00Z", created_at: "2026-12-03T18:00:00Z",
};

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(syncAppleNotesAction).mockResolvedValue({ ok: true, data: { imported: 0, alreadyImported: 0, pending: [] } });
  vi.mocked(suggestExpenseCategoryAction).mockResolvedValue({
    ok: true, data: { provider: "openai", category: "transporte", confidence: .9, subcategory: "uber" },
  });
});

describe("Vault", () => {
  it("agrupa gastos do formulário e do Notas e recalcula as categorias após filtro e correção", async () => {
    const user = userEvent.setup();
    const paidBySelf = { ...expense, amount_cents: 2500 };
    const fromNotes: Expense = { ...expense, id: "2", source: "apple_notes", funding: "sponsored", amount_cents: 1500 };
    const meal: Expense = { ...expense, id: "3", category: "alimentacao", amount_cents: 1000 };
    const view = (expenses: Expense[]) => <VaultDashboard monthLabel="dezembro de 2026" expenses={expenses} />;
    const { rerender } = render(view([meal, fromNotes, paidBySelf]));
    const panel = within(screen.getByRole("region", { name: "Gastos por categoria" }));
    const [first, second] = panel.getAllByRole("listitem");
    expect(first).toHaveTextContent(/Transporte.*40,00.*2 gastos.*80%/);
    expect(second).toHaveTextContent(/Alimentação.*10,00.*1 gasto.*20%/);
    const card = panel.getByRole("button", { name: "Cartão adicional" });
    await user.click(card);
    expect(card).toHaveAttribute("aria-pressed", "true");
    expect(panel.getByRole("listitem")).toHaveTextContent(/Transporte.*15,00.*100%/);
    rerender(view([meal, { ...fromNotes, category: "saude" }, paidBySelf]));
    expect(panel.getByRole("listitem")).toHaveTextContent(/Saúde.*15,00.*100%/);
    expect(screen.getByRole("region", { name: "Total do mês" })).toHaveTextContent(/50,00/);
    rerender(view([meal]));
    expect(panel.getByText(/Nenhum gasto neste meio de pagamento/)).toBeInTheDocument();
    rerender(view([]));
    expect(panel.getByText(/depois do primeiro gasto do mês/)).toBeInTheDocument();
  });

  it("confere a sugestão, envia a correção sem subcategoria antiga e exibe o total revalidado", async () => {
    const user = userEvent.setup();
    vi.mocked(registerExpenseAction).mockResolvedValue({ ok: true, data: { ...expense, category: "lazer" } });
    const { rerender } = render(<VaultDashboard monthLabel="dezembro de 2026" expenses={[]} />);
    await user.type(screen.getByLabelText("Descrição"), "Uber");
    await user.type(screen.getByLabelText("Valor em reais"), "25,90");
    await user.click(screen.getByRole("button", { name: "Revisar categoria" }));
    expect(screen.getByLabelText("Categoria")).toHaveValue("transporte");
    expect(screen.getByText("Sugestão da IA · Transporte")).toBeInTheDocument();
    expect(registerExpenseAction).not.toHaveBeenCalled();
    await user.selectOptions(screen.getByLabelText("Categoria"), "lazer");
    await user.click(screen.getByRole("button", { name: "Salvar gasto" }));
    const saved = vi.mocked(registerExpenseAction).mock.calls[0][0];
    expect(saved.get("category")).toBe("lazer");
    expect(saved.get("subcategory")).toBeNull();
    expect(screen.getByText(/Gasto de.*registrado/)).toBeInTheDocument();
    rerender(<VaultDashboard monthLabel="dezembro de 2026" expenses={[{ ...expense, category: "lazer" }]} />);
    const totals = screen.getByRole("region", { name: "Total do mês" });
    expect(within(totals).getAllByText(formatBRL(2590), { normalizer: (s) => s })).toHaveLength(2);
    expect(screen.getByRole("button", { name: "Alterar categoria de Uber, atual Lazer" })).toBeInTheDocument();
  });

  it("descarta a sugestão anterior quando o valor muda e permite revisão manual se o provedor falhar", async () => {
    const user = userEvent.setup();
    render(<VaultDashboard monthLabel="dezembro de 2026" expenses={[]} />);
    await user.type(screen.getByLabelText("Descrição"), "Uber");
    await user.type(screen.getByLabelText("Valor em reais"), "25");
    await user.click(screen.getByRole("button", { name: "Revisar categoria" }));
    await user.type(screen.getByLabelText("Valor em reais"), "0");
    expect(screen.queryByLabelText("Categoria")).not.toBeInTheDocument();
    vi.mocked(suggestExpenseCategoryAction).mockResolvedValueOnce({ ok: false, error: "offline" });
    await user.click(screen.getByRole("button", { name: "Revisar categoria" }));
    expect(screen.getByRole("alert")).toHaveTextContent("Escolha a categoria");
    expect(screen.getByLabelText("Categoria")).toHaveValue("");
    expect(registerExpenseAction).not.toHaveBeenCalled();
  });

  it("importa uma vez ao abrir e permite corrigir gastos ditados já salvos", async () => {
    const user = userEvent.setup();
    const fromNotes = { ...expense, source: "apple_notes" as const };
    vi.mocked(updateExpenseCategoryAction).mockResolvedValue({ ok: true, data: { ...fromNotes, category: "educacao" } });
    render(<StrictMode><VaultDashboard monthLabel="dezembro de 2026" expenses={[fromNotes]} /></StrictMode>);
    await screen.findByText("Nenhum gasto novo.");
    expect(syncAppleNotesAction).toHaveBeenCalledTimes(1);
    expect(screen.getByText("Notas da Apple")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Alterar categoria de Uber, atual Transporte" }));
    await user.selectOptions(screen.getByLabelText("Categoria"), "educacao");
    await user.click(screen.getByRole("button", { name: "Salvar categoria" }));
    expect(updateExpenseCategoryAction).toHaveBeenCalledWith("1", "educacao", null);
    expect(screen.getByText("Categoria atualizada.")).toBeInTheDocument();
    vi.mocked(syncAppleNotesAction).mockResolvedValueOnce({
      ok: true, data: { imported: 1, alreadyImported: 1, pending: [{ id: "2", text: "Café", reason: "Informe o valor." }] },
    });
    await user.click(screen.getByRole("button", { name: "Sincronizar Notas" }));
    await waitFor(() => expect(screen.getByText("1 gasto importado.")).toBeInTheDocument());
    expect(screen.getByText("1 nota para revisar")).toBeInTheDocument();
    expect(screen.getByText("Informe o valor.")).toBeInTheDocument();
  });
});
