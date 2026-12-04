import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import { promisify } from "node:util";
import { parseExpenseDictation, type ExpenseDraft } from "./apple-notes-parser";

const run = promisify(execFile);
export const EXPENSE_NOTES_FOLDER = "Entrada - gastos";

export type AppleExpenseCapture = {
  id: string;
  text: string;
  occurredAt: string;
  draft: ExpenseDraft | null;
  reviewReason: string | null;
};

type Note = {
  id: string;
  text: string;
  createdAt: string;
  hasAttachment: boolean;
  locked: boolean;
};

// Args entram em execFile como argumentos separados. Nunca inserir uma nota em código executável.
const readFolder = `
function run(argv) {
  var accounts = Application("Notes").accounts.whose({name:"iCloud"})();
  if (accounts.length !== 1) throw Error("VAULT_ACCOUNT");
  var folders = accounts[0].folders.whose({name:argv[0]})();
  if (folders.length !== 1 || (argv[1] && folders[0].id() !== argv[1])) throw Error("VAULT_FOLDER");
  return JSON.stringify(folders[0].notes().map(function (note) {
    var locked = note.passwordProtected();
    var hasAttachment = !locked && note.attachments().length > 0;
    return {
      id: note.id(), createdAt: note.creationDate().toISOString(),
      locked: locked, hasAttachment: hasAttachment,
      text: locked || hasAttachment ? "" : note.plaintext()
    };
  }));
}`;

/** UUID v8 determinístico para o upsert atômico. Editar a nota não cria uma segunda identidade. */
function expenseId(noteId: string): string {
  const hash = createHash("sha256").update("phantom:vault:apple-notes\0").update(noteId).digest();
  hash[6] = (hash[6] & 0x0f) | 0x80;
  hash[8] = (hash[8] & 0x3f) | 0x80;
  const hex = hash.toString("hex");
  return [hex.slice(0, 8), hex.slice(8, 12), hex.slice(12, 16), hex.slice(16, 20), hex.slice(20, 32)].join("-");
}

/** Mantém a data original do ditado e separa entradas que exigem revisão. */
export function toAppleExpenseCapture(note: Note): AppleExpenseCapture {
  const parsed = note.locked || note.hasAttachment
    ? { draft: null, reviewReason: "Use o texto ditado em uma nota desbloqueada e sem anexos." }
    : parseExpenseDictation(note.text);
  return { id: expenseId(note.id), text: note.text, occurredAt: note.createdAt, ...parsed };
}

/** Lê exclusivamente a pasta dedicada na conta iCloud do Mac. As notas originais ficam no Notas. */
export async function readAppleExpenseNotes(): Promise<AppleExpenseCapture[]> {
  if (process.platform !== "darwin") throw new Error("A sincronização com o Notas precisa ser executada no Mac.");
  try {
    const { stdout } = await run("/usr/bin/osascript", [
      "-l", "JavaScript", "-e", readFolder, EXPENSE_NOTES_FOLDER, process.env.APPLE_NOTES_FOLDER_ID ?? "",
    ], { timeout: 20000, maxBuffer: 8 * 1024 * 1024 });
    const rows: Note[] = JSON.parse(stdout);
    return rows.map(toAppleExpenseCapture);
  } catch (error) {
    const stderr = (error as { stderr?: string }).stderr ?? "";
    if (stderr.includes("VAULT_ACCOUNT")) throw new Error("Conecte a conta iCloud ao Notas neste Mac.");
    if (stderr.includes("VAULT_FOLDER")) throw new Error("Confira a pasta “Entrada - gastos” na conta iCloud do Notas.");
    throw new Error("Não foi possível ler o Notas. Confira o acesso do Vault ao Notas em Automação no Mac e tente novamente.");
  }
}
