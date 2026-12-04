"use server";
import { requireLocalVault } from "@/lib/finance/vault";
import { savePilotFeedback } from "@/lib/sparrow/feedback";

export async function saveFeedbackAction(id: string, text: string) {
  await requireLocalVault();
  try {
    await savePilotFeedback(id, text);
    return { ok: true };
  } catch {
    return { ok: false };
  }
}
