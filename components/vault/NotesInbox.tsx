"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { syncAppleNotesAction } from "@/app/setor/financeiro/actions";

type SyncResult = Extract<Awaited<ReturnType<typeof syncAppleNotesAction>>, { ok: true }>["data"];

/** Importa a pasta dedicada ao abrir o Vault e permite pedir uma nova leitura. */
export default function NotesInbox() {
  const attempted = useRef(false);
  const inFlight = useRef(false);
  const [busy, setBusy] = useState(false);
  const [outcome, setOutcome] = useState<SyncResult | null>(null);
  const [error, setError] = useState("");

  const sync = useCallback(async () => {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setError("");
    try {
      const result = await syncAppleNotesAction();
      if (result.ok) setOutcome(result.data);
      else setError(result.error);
    } catch {
      setError("Não foi possível acessar as notas neste Mac.");
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }, []);

  useEffect(() => {
    if (attempted.current) return;
    attempted.current = true;
    void sync();
  }, [sync]);

  const imported = outcome?.imported ?? 0;
  const pending = outcome?.pending ?? [];
  const summary = imported === 1 ? "1 gasto importado." : imported ? `${imported} gastos importados.` : "Nenhum gasto novo.";

  return (
    <section className="vault-panel vault-notes" aria-labelledby="vault-notes-title">
      <div className="vault-notes-title">
        <span className="vault-mic" aria-hidden="true"><i /></span>
        <h2 id="vault-notes-title">Gastos por voz</h2>
      </div>
      <p>No iPhone, use o atalho <strong>Capturar Gasto</strong>. O Vault lê a pasta <strong>Entrada - gastos</strong> ao abrir esta tela.</p>
      <button className="vault-small-button" onClick={sync} disabled={busy}>
        {busy ? "Sincronizando…" : "Sincronizar Notas"}
      </button>
      <p role="status" className="vault-notes-status">{busy ? "" : error || (outcome ? summary : "")}</p>
      {!error && pending.length > 0 && (
        <details className="vault-pending" open>
          <summary>{pending.length === 1 ? "1 nota para revisar" : `${pending.length} notas para revisar`}</summary>
          <p>Edite a nota original no Notas e sincronize de novo.</p>
          <ul>{pending.map((note) => (
            <li key={note.id}><strong>{note.text}</strong><p>{note.reason}</p></li>
          ))}</ul>
        </details>
      )}
    </section>
  );
}
