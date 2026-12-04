"use server";

import { revalidatePath } from "next/cache";
import { readAppleExpenseNotes } from "@/lib/finance/apple-notes";
import { importAppleExpenses, type NotesSync } from "@/lib/finance/import-apple-expenses";
import {
  deleteExpense, registerExpense, registerIncome, registerInvestment, updateExpenseCategory,
  type ActionResult,
} from "@/lib/finance/operations";
import { parseExpenseAmount, type Expense, type Income, type Investment } from "@/lib/finance/types";
import { getVaultStorage, requireLocalVault, suggestCategory, type VaultSuggestion } from "@/lib/finance/vault";

const FINANCE_PATH = "/setor/financeiro";

/** Verifica o host também nas actions, independentemente da página que recebeu o POST. */
async function runAction<T>(action: () => Promise<ActionResult<T>>, refresh = true): Promise<ActionResult<T>> {
  await requireLocalVault();
  try {
    const result = await action();
    if (refresh && result.ok) revalidatePath(FINANCE_PATH);
    return result;
  } catch {
    return { ok: false, error: "Não foi possível acessar os dados do Vault. Confira a configuração do banco e tente novamente." };
  }
}

function expenseFields(form: FormData) {
  const description = String(form.get("description") ?? "").trim();
  const amountCents = parseExpenseAmount(String(form.get("amount") ?? ""));
  if (!description || description.length > 200 || amountCents === null) return null;
  return { description, amount_cents: amountCents };
}

/** Prévia editável antes de o usuário confirmar o lançamento. */
export async function suggestExpenseCategoryAction(form: FormData): Promise<ActionResult<VaultSuggestion>> {
  return runAction(async () => {
    const input = expenseFields(form);
    if (!input) return { ok: false, error: "Confira a descrição e o valor do gasto." };
    return { ok: true, data: await suggestCategory(input) };
  }, false);
}

export async function registerExpenseAction(form: FormData): Promise<ActionResult<Expense>> {
  return runAction(async () => {
    const input = expenseFields(form);
    if (!input) return { ok: false, error: "Confira a descrição e o valor do gasto." };
    const requestId = form.get("requestId");
    if (requestId !== null && (typeof requestId !== "string" || !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(requestId))) {
      return { ok: false, error: "Reabra a tela e confira os lançamentos antes de tentar novamente." };
    }
    return registerExpense(
      { storage: getVaultStorage(), categorizer: { categorize: suggestCategory } },
      { ...Object.fromEntries(form), amount: (input.amount_cents / 100).toFixed(2), source: "app" },
      { requestId: requestId ?? undefined },
    );
  });
}

export async function registerIncomeAction(form: FormData): Promise<ActionResult<Income>> {
  return runAction(() => registerIncome({ storage: getVaultStorage() }, Object.fromEntries(form)));
}

export async function registerInvestmentAction(form: FormData): Promise<ActionResult<Investment>> {
  return runAction(() => registerInvestment({ storage: getVaultStorage() }, Object.fromEntries(form)));
}

export async function updateExpenseCategoryAction(id: string, category: string, subcategory: string | null): Promise<ActionResult<Expense>> {
  return runAction(() => updateExpenseCategory({ storage: getVaultStorage() }, id, category, subcategory));
}

export async function deleteExpenseAction(id: string): Promise<ActionResult<{ id: string }>> {
  return runAction(() => deleteExpense({ storage: getVaultStorage() }, id));
}

/** Sincroniza a pasta dedicada no Mac e deixa uma captura ambígua disponível para edição no Notas. */
export async function syncAppleNotesAction(): Promise<ActionResult<NotesSync>> {
  await requireLocalVault();
  let notes;
  try {
    notes = await readAppleExpenseNotes();
  } catch (error) {
    return { ok: false, error: (error as Error).message };
  }
  try {
    const data = await importAppleExpenses(notes, getVaultStorage(), { categorize: suggestCategory });
    if (data.imported) revalidatePath(FINANCE_PATH);
    return { ok: true, data };
  } catch {
    revalidatePath(FINANCE_PATH);
    return { ok: false, error: "A sincronização foi interrompida. Confira a configuração do banco e tente novamente." };
  }
}
