import { summarize } from "./summary";
import { getVaultStorage, requireLocalVault } from "./vault";

export type NotesSummary =
  | { day: string; status: "available"; count: number; totalCents: number }
  | { day: string; status: "future"; count: null; totalCents: null };

const DAY_MS = 86_400_000;
const localDate = new Intl.DateTimeFormat("sv-SE", { timeZone: "America/Sao_Paulo" });

/** Localiza a virada da data civil inclusive nos anos em que o horário de verão pulava a meia-noite. */
function startOfLocalDay(utcMidnight: number): number {
  const day = new Date(utcMidnight).toISOString().slice(0, 10);
  let before = utcMidnight - DAY_MS / 2;
  let after = utcMidnight + DAY_MS / 2;
  while (after - before > 1) {
    const middle = Math.floor((before + after) / 2);
    if (localDate.format(middle) < day) before = middle;
    else after = middle;
  }
  return after;
}

/** Lê os gastos já importados, pela data de criação da nota em São Paulo. Só os agregados saem daqui. */
export async function readNotesSummary(day: string): Promise<NotesSummary> {
  await requireLocalVault();
  const midnight = Date.parse(day + "T00:00:00Z");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || !Number.isFinite(midnight) || !new Date(midnight).toISOString().startsWith(day + "T")) {
    throw new Error("Dia de consulta inválido.");
  }
  const now = Date.now();
  if (day > localDate.format(now)) return { day, status: "future", count: null, totalCents: null };
  if (process.env.VAULT_MODE === "connected") throw new Error("A consulta integrada exige o Vault local.");
  const expenses = await getVaultStorage().listExpenses({
    from: new Date(startOfLocalDay(midnight)).toISOString(),
    to: new Date(Math.min(now, startOfLocalDay(midnight + DAY_MS) - 1)).toISOString(),
  });
  const notes = expenses.filter(expense => expense.source === "apple_notes");
  const result = summarize(notes, [], []);
  return { day, status: "available", count: result.expenseCount, totalCents: result.totalExpenseCents };
}
