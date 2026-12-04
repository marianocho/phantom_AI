import { parseExpenseAmount } from "./types";

export type ExpenseDraft = { description: string; amountCents: number; funding?: "sponsored" };
type ParsedDictation =
  | { draft: ExpenseDraft; reviewReason: null }
  | { draft: null; reviewReason: string };

const units: Record<string, number> = {
  zero: 0, um: 1, uma: 1, dois: 2, duas: 2, tres: 3, quatro: 4, cinco: 5,
  seis: 6, sete: 7, oito: 8, nove: 9, dez: 10, onze: 11, doze: 12, treze: 13,
  quatorze: 14, catorze: 14, quinze: 15, dezesseis: 16, dezessete: 17, dezoito: 18, dezenove: 19,
};
const tens: Record<string, number> = {
  vinte: 20, trinta: 30, quarenta: 40, cinquenta: 50, sessenta: 60, setenta: 70, oitenta: 80, noventa: 90,
};
const hundreds: Record<string, number> = {
  cem: 100, cento: 100, duzentos: 200, trezentos: 300, quatrocentos: 400, quinhentos: 500,
  seiscentos: 600, setecentos: 700, oitocentos: 800, novecentos: 900,
};

const numeralWord = Object.keys({ ...units, ...tens, ...hundreds, mil: 1000 }).join("|");
const spoken = `(?:${numeralWord})(?:\\s+(?:e\\s+)?(?:${numeralWord}))*`;
const numeric = String.raw`\d+(?:[.,]\d+)*`;
const integerOrDigits = `(?:${numeric}|${spoken})`;
const number = `${integerOrDigits}(?:\\s+virgula\\s+${integerOrDigits})?`;
const real = "rea(?:is|l)";
// Keep R$, the reais and any centavos in a single match, so two prices can be rejected.
const parts = `(?:(?:r\\$\\s*(?<symbol>${number})(?:\\s+${real}\\b)?|(?<reais>${number})\\s+${real}\\b)(?:\\s+e\\s+(?<fraction>${integerOrDigits})(?<centUnit>\\s+centavos?\\b)?)?|(?<centavos>${number})\\s+centavos?\\b)`;
const money = `(?<![a-z0-9])${parts}(?![a-z0-9])`;
const maxCents = 2147483647;

function underThousand(words: string[]): number | null {
  let i = 0;
  let total = 0;
  if (words[i] in hundreds) total += hundreds[words[i++]];
  if (words[i] in tens) {
    total += tens[words[i++]];
    if (words[i] in units && units[words[i]] < 10) total += units[words[i++]];
  } else if (words[i] in units) total += units[words[i++]];
  return i === words.length ? total : null;
}

function spokenInteger(raw: string): number | null {
  const words = raw.split(/\s+/).filter((word) => word !== "e");
  const mil = words.indexOf("mil");
  if (mil < 0) return underThousand(words);
  const high = mil === 0 ? 1 : underThousand(words.slice(0, mil));
  const low = underThousand(words.slice(mil + 1));
  return high === null || low === null ? null : high * 1000 + low;
}

function wholeNumber(raw: string): number | null {
  return /^\d+$/.test(raw) ? Number(raw) : spokenInteger(raw);
}

function reaisToCents(raw: string): number | null {
  const [whole, fraction] = raw.split(/\s+virgula\s+/);
  if (fraction !== undefined) {
    if (/^\d{3,}$/.test(fraction)) return null;
    const high = wholeNumber(whole);
    const low = wholeNumber(fraction.replace(/^zero\s+/, ""));
    const padded = /^(?:zero\s+|0\d$)/.test(fraction);
    if (high === null || low === null || low > 99 || (padded && low > 9)) return null;
    return high * 100 + (low < 10 && !padded ? low * 10 : low);
  }
  if (!/^\d/.test(raw)) {
    const integer = spokenInteger(raw);
    return integer === null ? null : integer * 100;
  }
  // "0 reais e 50 centavos" pode ter a parte inteira zero.
  return raw === "0" ? 0 : parseExpenseAmount(raw);
}

function amountFrom(groups: Record<string, string>): number | null {
  if (groups.centavos) return wholeNumber(groups.centavos);
  const cents = reaisToCents(groups.symbol ?? groups.reais);
  if (cents === null || !groups.fraction) return cents;
  const fraction = wholeNumber(groups.fraction);
  if (fraction === null || fraction > 99 || cents % 100 !== 0) return null;
  return cents + fraction;
}

const nonArticleNumbers = Object.keys({ ...units, ...tens, ...hundreds, mil: 1000 })
  .filter((word) => word !== "um" && word !== "uma");
const residualNumbers = new RegExp(`\\b(?:${nonArticleNumbers.join("|")}|virgula|ponto|milhoes|milhao)\\b`);
const negativeAmount = new RegExp(`[-−]\\s*(?:BRL|\\d|(?:${numeralWord})\\b)`);
const otherDate = /\b(?:ontem|anteontem|amanha|passad[oa])\b|\d\s*[/:-]\s*\d/;
const otherCurrency = /[$€£]|\b(?:euros?|dolar(?:es)?|usd|eur|gbp)\b/;
const unclearExpense = /\b(?:vou|pretendo|orcamento|nao|recebi|estorno|reembolso|ganhei|cada|parcelas?|menos)\b/;
const askAmount = "Escreva um único gasto com descrição e valor, por exemplo “Uber, 25 reais”.";
const review = (reviewReason: string): ParsedDictation => ({ draft: null, reviewReason });

/** Extrai um único gasto em reais. Entradas ambíguas continuam na caixa para revisão. */
export function parseExpenseDictation(text: string): ParsedDictation {
  if (text.length > 1000) return review(askAmount);
  const original = text.normalize("NFC").trim().replace(/\s+/g, " ");
  const folded = original.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  // A data do lançamento é a criação da nota. Não contabilizar outra data ou uma intenção como gasto confirmado.
  const withoutBRL = folded.replace(/r\$/g, "BRL");
  if (otherDate.test(folded) || otherCurrency.test(withoutBRL) || unclearExpense.test(folded) || negativeAmount.test(withoutBRL)) {
    return review("Confirme uma despesa em reais da data da nota e informe seu valor positivo.");
  }
  const matches = Array.from(folded.matchAll(new RegExp(money, "g")));
  if (matches.length > 1) return review(askAmount);
  // Sem unidade monetária aceitamos o formato curto com um único numeral, ex. "Uber 25,50".
  const match = matches[0] ?? new RegExp(`(?<![a-z0-9])(?<reais>${numeric})(?![a-z0-9])`).exec(folded);
  if (!match?.groups || match.index === undefined) return review(askAmount);
  const suffix = folded.slice(match.index + match[0].length);
  if (match.groups.fraction && !match.groups.centUnit) {
    // “Vinte reais e cinquenta no almoço” tem centavos implícitos. “Vinte reais e um café” é ambíguo.
    if (!/^(?:[.,!;\s]*$|\s+(?:no|na|de|do|da|em|para|por|com)\b)/.test(suffix)) return review(askAmount);
  }
  if (matches.length === 0) {
    if (!/^[.,!\s]*$/.test(suffix)) return review(askAmount);
  }
  const cents = amountFrom(match.groups);
  if (!Number.isSafeInteger(cents) || cents === null || cents <= 0 || cents > maxCents) return review(askAmount);
  if (residualNumbers.test(folded.slice(0, match.index) + " " + suffix)) return review(askAmount);
  const rest = original.slice(0, match.index) + " " + original.slice(match.index + match[0].length);
  if (/\d|r\$|\b(?:reais|real|centavos?|milh(?:ão|ões)|por cento)\b/i.test(rest)) return review(askAmount);
  const sponsoredCard = /\b(?:no|com o|pelo) cart[ãa]o (?:adicional(?: do (?:meu )?pai)?|do (?:meu )?pai|de terceiros)\b/i;
  const funding = sponsoredCard.test(rest) ? { funding: "sponsored" as const } : {};
  const description = rest.replace(sponsoredCard, "").trim()
    .replace(/^(?:(?:eu\s+)?(?:gastei|paguei|comprei|desembolsei|gasto de)\b\s*)/i, "")
    .replace(/^[\s,:;.–-]+|[\s,:;.–-]+$/g, "")
    .replace(/^(?:de|em|no|na|num|numa|com|por|para|pra)\b\s*/i, "")
    .replace(/\s+\b(?:por|de|no valor de)\s*$/i, "")
    .replace(/\s+/g, " ").trim();
  if (!/\p{L}/u.test(description) || description.length > 200) {
    return review("Inclua uma descrição de até 200 caracteres junto do valor do gasto.");
  }
  return { draft: { description, amountCents: cents, ...funding }, reviewReason: null };
}
