/**
 * Taxonomia canônica do setor Financeiro (Vault).
 *
 * Fonte única de verdade pras categorias de gasto que aparecem no Telegram
 * bot, no formulário web e no auto-categorizer (LLM). Subcategorias são
 * strings fechadas — a LLM é instruída a emitir exatamente uma das opções
 * listadas (lowercase, snake_case quando multi-palavra). Display layer
 * formata pra humano.
 *
 * Para adicionar uma categoria nova:
 *   1. Estender o union {@link CategoryId};
 *   2. Adicionar a entrada em {@link CATEGORIES};
 *   3. O prompt do categorizer regenera automaticamente via {@link categoriesPromptList}.
 *
 * Subcategorias evoluem por uso real — só adicione quando aparecer um padrão
 * que a sub atual não captura.
 */
export type CategoryId =
  | "alimentacao"
  | "transporte"
  | "moradia"
  | "educacao"
  | "saude"
  | "lazer"
  | "compras"
  | "assinaturas"
  | "pessoas"
  | "outros";

export type Category = {
  id: CategoryId;
  label: string;
  description: string;
  subcategories: readonly string[];
};

/**
 * Id da categoria fallback. Usado quando o categorizer tem confiança baixa
 * ou o gasto não se encaixa em nada — força revisão manual.
 */
export const FALLBACK_CATEGORY_ID: CategoryId = "outros";

/**
 * Lista canônica das 10 categorias do Vault (9 + fallback "outros").
 */
export const CATEGORIES: readonly Category[] = [
  {
    id: "alimentacao",
    label: "Alimentação",
    description:
      "Comida e bebida em geral — mercado, delivery, restaurantes, bares, cafeterias",
    subcategories: ["mercado", "delivery", "restaurante", "bar", "cafeteria"],
  },
  {
    id: "transporte",
    label: "Transporte",
    description:
      "Locomoção — apps de transporte, combustível, transporte público, estacionamento, manutenção de veículo",
    subcategories: [
      "uber",
      "combustivel",
      "transporte_publico",
      "estacionamento",
      "manutencao_veiculo",
    ],
  },
  {
    id: "moradia",
    label: "Moradia & Contas",
    description:
      "Custos de morar — aluguel, condomínio, contas (luz/água/internet), manutenção da casa",
    subcategories: [
      "aluguel",
      "condominio",
      "conta_luz",
      "conta_agua",
      "conta_internet",
      "manutencao_casa",
    ],
  },
  {
    id: "educacao",
    label: "Educação",
    description:
      "Educação formal e complementar — mensalidade da faculdade, cursos online, livros, material",
    subcategories: ["mensalidade_faculdade", "curso", "livro", "material"],
  },
  {
    id: "saude",
    label: "Saúde & Bem-estar",
    description:
      "Saúde física e mental — academia, plano de saúde, consultas, farmácia, terapia, suplementos",
    subcategories: [
      "academia",
      "plano_saude",
      "consulta",
      "farmacia",
      "terapia",
      "suplemento",
    ],
  },
  {
    id: "lazer",
    label: "Lazer",
    description:
      "Entretenimento e diversão — streaming, eventos, viagens, hobbies, jogos",
    subcategories: ["streaming", "evento", "viagem", "hobby", "jogo"],
  },
  {
    id: "compras",
    label: "Compras pessoais",
    description: "Bens pessoais — roupas, eletrônicos, beleza, cuidados pessoais",
    subcategories: ["roupa", "eletronico", "beleza", "cuidado_pessoal"],
  },
  {
    id: "assinaturas",
    label: "Assinaturas digitais",
    description:
      "Assinaturas recorrentes não-lazer — produtividade, nuvem, IA, ferramentas de dev, mídia profissional",
    subcategories: ["produtividade", "nuvem", "ia", "dev", "midia_profissional"],
  },
  {
    id: "pessoas",
    label: "Pessoas",
    description: "Presentes e despesas em benefício de outras pessoas",
    subcategories: ["presente", "namoro", "familia", "amigo"],
  },
  {
    id: "outros",
    label: "Outros",
    description:
      "Fallback quando o categorizer não tem confiança suficiente ou o gasto não se encaixa em nenhuma categoria",
    subcategories: ["a_revisar"],
  },
];

/**
 * Origens de receita. Os identificadores antigos continuam aceitos na leitura e na validação.
 *
 * `extra` cobre freelance, venda de coisa, presente em dinheiro etc. — tudo
 * o que não é recorrente.
 */
export type IncomeSourceId = "trabalho" | "transferencia" | "extra" | "estagio" | "pais";

export type IncomeSource = {
  id: IncomeSourceId;
  label: string;
  description: string;
};

export const INCOME_SOURCES: readonly IncomeSource[] = [
  {
    id: "trabalho",
    label: "Trabalho",
    description: "Receita de atividade profissional",
  },
  {
    id: "transferencia",
    label: "Transferência recebida",
    description: "Repasse recebido de terceiros",
  },
  {
    id: "extra",
    label: "Extra / freelance",
    description: "Receitas eventuais — freelance, venda, presente em dinheiro",
  },
];

/**
 * Resolve uma categoria pelo id. Retorna `undefined` se desconhecido.
 *
 * Complexidade O(n) com n = 10. Sem necessidade de Map até virar gargalo.
 */
export function getCategory(id: CategoryId): Category | undefined {
  return CATEGORIES.find((c) => c.id === id);
}

/**
 * Type guard pra strings vindas de fora (input do usuário, banco, LLM).
 * Use sempre antes de tratar uma string como {@link CategoryId}.
 */
export function isCategoryId(value: string): value is CategoryId {
  return CATEGORIES.some((c) => c.id === value);
}

/** Type guard pra strings de origem de receita. */
export function isIncomeSourceId(value: string): value is IncomeSourceId {
  return value === "estagio" || value === "pais" || INCOME_SOURCES.some((s) => s.id === value);
}

/**
 * Serializa as categorias como texto pro prompt do LLM categorizer.
 *
 * Formato: linha por categoria com `id`, label, descrição e subs. Saída
 * estável e curta — o OpenAI cacheia bem (prompt caching automático em
 * prefixos >1024 tokens).
 */
export function categoriesPromptList(): string {
  return CATEGORIES.map(
    (c) =>
      `- ${c.id} (${c.label}): ${c.description}. Subs: ${c.subcategories.join(", ")}.`,
  ).join("\n");
}
