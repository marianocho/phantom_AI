import type { AppleExpenseCapture } from "./apple-notes";
import type { Categorizer } from "./categorizer";
import type { FinanceStorage } from "./storage";

export type NotesSync = {
  imported: number;
  alreadyImported: number;
  pending: { id: string; text: string; reason: string }[];
};

/** Uma nota equivale a um gasto. O insert atômico mantém correções na reimportação. */
export async function importAppleExpenses(notes: AppleExpenseCapture[], storage: FinanceStorage, categorizer: Categorizer): Promise<NotesSync> {
  const result: NotesSync = { imported: 0, alreadyImported: 0, pending: [] };
  for (const note of notes) {
    if (await storage.getExpense(note.id)) {
      result.alreadyImported++;
      continue;
    }
    if (!note.draft) {
      result.pending.push({ id: note.id, text: note.text, reason: note.reviewReason ?? "Confira o valor e a descrição." });
      continue;
    }
    const { description, amountCents } = note.draft;
    const classification = await categorizer.categorize({ description, amount_cents: amountCents });
    const inserted = await storage.insertExpenseIfNew(note.id, {
      description, amount_cents: amountCents, raw_text: note.text, occurred_at: note.occurredAt,
      source: "apple_notes", funding: note.draft.funding ?? "self",
      category: classification.category, subcategory: classification.subcategory, confidence: classification.confidence,
    });
    if (inserted) result.imported++;
    else result.alreadyImported++;
  }
  return result;
}
