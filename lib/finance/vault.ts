import { homedir } from "node:os";
import { join } from "node:path";
import { headers } from "next/headers";
import { createOpenAICategorizer, type CategorizeInput, type CategorizeResult } from "./categorizer";
import { localCategorizer } from "./local-categorizer";
import { createLocalStorage } from "./local-storage";
import { getOpenAIClient } from "./openai";
import { createSupabaseStorage, type FinanceStorage } from "./storage";
import { getServerClient } from "./supabase";

const TIMEZONE = "America/Sao_Paulo";
let localStorage: FinanceStorage | undefined;

/** A interface pessoal e as actions são para uso pelo servidor de loopback no Mac. */
export async function requireLocalVault() {
  const host = (await headers()).get("host") ?? "";
  if (!/^(?:localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/i.test(host)) {
    throw new Error("Abra o Vault pelo endereço local do Mac.");
  }
}

/** Variáveis parciais do Supabase geram erro na factory, evitando dividir os dados sem aviso. */
export function getVaultStorage(): FinanceStorage {
  if (process.env.VAULT_MODE === "connected" && !process.env.VAULT_DB_PATH) {
    return createSupabaseStorage(getServerClient());
  }
  const path = process.env.VAULT_DB_PATH ?? join(homedir(), "Library", "Application Support", "Phantom", "vault.sqlite");
  return localStorage ??= createLocalStorage(path);
}

export type VaultSuggestion = CategorizeResult & { provider: "local" | "openai" };

/** Prefere o provedor configurado e retorna a origem real de cada sugestão. */
export async function suggestCategory(input: CategorizeInput): Promise<VaultSuggestion> {
  if (process.env.VAULT_MODE === "connected" && process.env.OPENAI_API_KEY) {
    try {
      const remote = createOpenAICategorizer(getOpenAIClient());
      return { ...await remote.categorize(input), provider: "openai" };
    } catch {
      // Uma indisponibilidade de rede não impede o lançamento pelo classificador local.
    }
  }
  return { ...await localCategorizer.categorize(input), provider: "local" };
}

/** Mês civil em São Paulo, incluindo compras após 21h do último dia local. */
export function vaultMonth(now: Date) {
  const date = new Intl.DateTimeFormat("sv-SE", { timeZone: TIMEZONE }).format(now);
  const first = date.slice(0, 7) + "-01";
  const offset = new Intl.DateTimeFormat("en", { timeZone: TIMEZONE, timeZoneName: "longOffset" })
    .formatToParts(new Date(first + "T12:00:00Z")).find(p => p.type === "timeZoneName")!.value;
  return {
    range: { from: new Date(first + "T00:00:00" + offset.replace("GMT", "")).toISOString(), to: now.toISOString() },
    monthLabel: new Intl.DateTimeFormat("pt-BR", { timeZone: TIMEZONE, month: "long", year: "numeric" }).format(now),
  };
}

/** Carrega a lista que alimenta tanto o histórico como o total exibido. */
export async function loadVaultMonth(now = new Date()) {
  await requireLocalVault();
  const { range, monthLabel } = vaultMonth(now);
  return { monthLabel, expenses: await getVaultStorage().listExpenses(range) };
}
