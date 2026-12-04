import type { DateRange } from "./storage";

/**
 * Janelas temporais canônicas do dashboard do Vault. Cada uma conta uma
 * história diferente:
 * - **semana**: padrões de hábito ("toda 6ª saio R$120 médio")
 * - **mes**: orçamento operacional ("delivery passou de R$400?")
 * - **semestre**: tendência ("custo de saúde subiu 30%?")
 * - **ano**: planejamento ("vale o curso de R$X?")
 *
 * Custom range também é suportado na UI mas não tem id (vai como
 * `?from=…&to=…` na URL).
 */
export type PeriodKind = "semana" | "mes" | "semestre" | "ano";

export const PERIODS: readonly { id: PeriodKind; label: string }[] = [
  { id: "semana", label: "Semana" },
  { id: "mes", label: "Mês" },
  { id: "semestre", label: "Semestre" },
  { id: "ano", label: "Ano" },
];

/** Type guard pra strings vindas da URL ou do client. */
export function isPeriodKind(value: string): value is PeriodKind {
  return PERIODS.some((p) => p.id === value);
}

/** Resolve o `?period=…` da URL. Fallback pra `"mes"` quando ausente/inválido. */
export function parsePeriodParam(param: string | undefined): PeriodKind {
  if (param && isPeriodKind(param)) return param;
  return "mes";
}

/**
 * Computa o range temporal pra um período. Sempre ancora em `ref` (default
 * "agora") e VOLTA no tempo a partir dali.
 *
 * Comportamento por período:
 * - **semana**: últimos 7 dias inclusive (ref - 6 dias 00:00 → ref)
 * - **mes**: dia 1 do mês de `ref` 00:00 → ref
 * - **semestre**: dia 1 do mês há 5 meses (totaliza 6 meses incluindo o atual) → ref
 * - **ano**: 1 de janeiro do ano de `ref` → ref
 *
 * `from` sempre é 00:00:00 UTC do início do período; `to` é o `ref` exato.
 *
 * **Por que UTC?** Postgres `timestamptz` armazena em UTC e a comparação
 * via ISO 8601 é lexicográfica = temporal quando ambas as bordas estão em
 * UTC normalizado. Manter tudo em UTC evita janela torta quando o user
 * está em fuso diferente. A UI converte pra horário local na borda de display.
 */
export function getPeriodRange(period: PeriodKind, ref?: Date): DateRange {
  const now = ref ?? new Date();
  let from: Date;
  switch (period) {
    case "semana": {
      from = new Date(now);
      from.setUTCDate(from.getUTCDate() - 6);
      from.setUTCHours(0, 0, 0, 0);
      break;
    }
    case "mes": {
      from = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
      break;
    }
    case "semestre": {
      from = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 5, 1));
      break;
    }
    case "ano": {
      from = new Date(Date.UTC(now.getUTCFullYear(), 0, 1));
      break;
    }
  }
  return { from: from.toISOString(), to: now.toISOString() };
}
