import { CATEGORIES, FALLBACK_CATEGORY_ID, type CategoryId } from "./categories";
import type { Categorizer } from "./categorizer";

type KnownCategory = Exclude<CategoryId, "outros">;

const examples: Record<KnownCategory, string[]> = {
  alimentacao: [
    "almoço", "jantar", "lanche", "café", "café da manhã", "padaria", "restaurante",
    "supermercado", "mercado", "hortifruti", "açougue", "marmita", "pizza", "sushi",
    "hambúrguer", "ifood", "uber eats", "delivery", "pastel", "bandejão",
  ],
  transporte: [
    "uber", "99pop", "táxi", "ônibus", "metrô", "bilhete único", "passagem de trem",
    "gasolina", "combustível", "etanol", "abasteci", "pedágio", "estacionamento",
    "óleo do carro", "oficina mecânica",
  ],
  moradia: [
    "aluguel", "condomínio", "conta de luz", "conta de água", "conta de gás",
    "conta de internet", "energia elétrica", "encanador", "eletricista", "sabesp", "enel",
  ],
  educacao: [
    "livro", "livraria", "curso", "mensalidade", "mensalidade da faculdade", "matrícula",
    "aula particular", "apostila", "material escolar", "caderno", "udemy",
  ],
  saude: [
    "farmácia", "drogaria", "remédio", "medicamento", "consulta", "dentista",
    "terapia", "academia", "mensalidade", "smart fit", "plano de saúde", "exame médico", "psicólogo",
  ],
  lazer: [
    "cinema", "ingresso", "teatro", "show", "festival", "netflix", "spotify",
    "assinatura", "streaming", "videogame", "jogo", "pousada", "hotel", "viagem", "museu",
  ],
  compras: [
    "camiseta", "roupa", "calça", "tênis", "sapato", "maquiagem", "perfume",
    "fone de ouvido", "celular", "teclado", "mouse", "barbeiro", "cabeleireiro",
  ],
  assinaturas: [
    "chatgpt", "openai", "claude", "icloud", "google one", "dropbox", "notion",
    "github copilot", "office 365", "microsoft 365", "mensalidade", "assinatura", "assinatura digital",
  ],
  pessoas: [
    "presente", "lembrancinha", "doação", "vaquinha", "ajuda pra família", "mesada",
  ],
};

function words(text: string): string[] {
  const normalized = text.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  return (normalized.match(/[a-z0-9]+/g) ?? []).map(word => word.replace(/([aeo])s$/, "$1"));
}

// Cada expressão tem um voto por categoria. Expressões específicas e termos
// raros entre as categorias recebem mais peso (frequência inversa de documento).
const labels = new Map<string, Set<KnownCategory>>();
const categoryCount = Object.keys(examples).length;
let longestPhrase = 1;
for (const { id } of CATEGORIES) {
  if (id === "outros") continue;
  for (const example of examples[id]) {
    const tokens = words(example);
    const key = tokens.join(" ");
    const categories = labels.get(key) ?? new Set<KnownCategory>();
    categories.add(id);
    labels.set(key, categories);
    longestPhrase = Math.max(longestPhrase, tokens.length);
  }
}

/**
 * Sugere uma categoria sem rede. A confiança expressa a força relativa dos
 * indícios lexicais; palavras desconhecidas e valores monetários não votam.
 */
export const localCategorizer: Categorizer = {
  async categorize({ description }) {
    const tokens = words(description);
    const seen = new Set<string>();
    const scores = new Map<KnownCategory, number>();
    for (let start = 0; start < tokens.length; start++) {
      for (let length = 1; length <= longestPhrase && start + length <= tokens.length; length++) {
        const phrase = tokens.slice(start, start + length).join(" ");
        const categories = labels.get(phrase);
        if (!categories || seen.has(phrase)) continue;
        seen.add(phrase);
        const weight = length * (1 + Math.log(categoryCount / categories.size));
        const vote = weight / categories.size;
        for (const id of categories) scores.set(id, (scores.get(id) ?? 0) + vote);
      }
    }

    const [best] = [...scores].sort((a, b) => b[1] - a[1]);
    const total = [...scores.values()].reduce((sum, value) => sum + value, 0);
    // Uma unidade de evidência reservada para "outros" evita certeza absoluta.
    const confidence = best ? best[1] / (1 + total) : 0;
    const category = best && confidence >= 0.6 ? best[0] : FALLBACK_CATEGORY_ID;
    return { category, subcategory: null, confidence };
  },
};
