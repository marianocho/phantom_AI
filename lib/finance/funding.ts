/** Identifica quem pagou cada despesa. */
export type FundingSource = "self" | "sponsored";

export type FundingDef = {
  id: FundingSource;
  label: string;
  description: string;
};

export const FUNDING_SOURCES: readonly FundingDef[] = [
  {
    id: "self",
    label: "Meu bolso",
    description: "PIX, débito, dinheiro ou cartões próprios — sai do seu caixa",
  },
  {
    id: "sponsored",
    label: "Cartão adicional",
    description: "Despesa coberta por outro titular",
  },
];

/** Default quando o input não especifica. */
export const DEFAULT_FUNDING: FundingSource = "self";

/** Type guard pra strings vindas de fora (form, banco). */
export function isFundingSource(value: string): value is FundingSource {
  return FUNDING_SOURCES.some((f) => f.id === value);
}
