"use client";
import { useRef, useState, type FormEvent } from "react";
import { saveFeedbackAction } from "@/app/consulta/feedback-action";

/** Salva no Sparrow somente o relato enviado pelo usuário. */
export default function PilotFeedback() {
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const id = useRef("");
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    const form = e.currentTarget;
    const text = String(new FormData(form).get("text") ?? "").trim();
    if (!text) { setStatus("Escreva seu relato antes de salvar."); return; }
    setBusy(true);
    id.current ||= crypto.randomUUID();
    try {
      const result = await saveFeedbackAction(id.current, text);
      if (!result.ok) throw new Error();
      form.reset(); id.current = "";
      setStatus("Relato salvo no Sparrow.");
    } catch {
      setStatus("O relato não pôde ser confirmado. Tente novamente.");
    } finally { setBusy(false); }
  }
  return <section className="vault-panel"><h2>Feedback do piloto</h2>
    <form onSubmit={submit} className="vault-fields"><label>O que funcionou ou deu trabalho?
      <textarea name="text" maxLength={2000} required disabled={busy} rows={3}
        onChange={() => { id.current = ""; setStatus(""); }} className="rounded-lg border border-white/25 bg-black/40 p-3 text-white" /></label>
      <button type="submit" disabled={busy} className="vault-small-button justify-self-start">{busy ? "Salvando…" : "Salvar relato no Sparrow"}</button>
    </form><p role="status" className="vault-success">{status}</p>
  </section>;
}
