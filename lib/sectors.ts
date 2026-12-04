/**
 * IDs canônicos dos 4 setores (C-level) do Phantom.
 *
 * Quando adicionar um novo setor:
 *   1. Estender este union;
 *   2. Adicionar a entrada em {@link SECTORS};
 *   3. Adicionar caso no `switch` de `<SectorIcon />`.
 */
export type SectorId = "trabalho" | "faculdade" | "vida" | "financeiro";

/**
 * Metadados de um setor — usados em toda a UI (estação na landing, página
 * de setor, nav). É a única fonte de verdade: NÃO duplicar nome/codinome/role
 * em outros lugares.
 *
 * Direção visual: monocromática. Diferenciação entre setores acontece por
 * codinome/role/composição, não por cor. Não há campo `accent`.
 */
export type Sector = {
  id: SectorId;
  href: string;
  name: string;
  codename: string;
  role: string;
  tagline: string;
  description: string;
  icon: "atlas" | "aurora" | "echo" | "vault";
};

/**
 * Lista canônica dos setores na ordem em que devem aparecer na UI.
 *
 * Ordem atual: trabalho → faculdade → vida → financeiro.
 * Modificar a ordem aqui reordena automaticamente landing, testes e nav.
 */
export const SECTORS: Sector[] = [
  {
    id: "trabalho",
    href: "/setor/trabalho",
    name: "Trabalho",
    codename: "Atlas",
    role: "Chief of Operations",
    tagline: "Estratégia, execução e construção.",
    description:
      "Pendências, mentor de carreira e uma equipe de agentes pra executar tasks ou prototipar MVPs.",
    icon: "atlas",
  },
  {
    id: "faculdade",
    href: "/setor/faculdade",
    name: "Faculdade",
    codename: "Aurora",
    role: "Chief of Learning",
    tagline: "Tutor que aprende como você aprende.",
    description:
      "Organiza prazos e entregas, prepara você pra provas e adapta o ensino ao seu estilo cognitivo.",
    icon: "aurora",
  },
  {
    id: "vida",
    href: "/setor/vida",
    name: "Vida Pessoal",
    codename: "Echo",
    role: "Chief of Wellbeing",
    tagline: "Saúde, relações e propósito.",
    description:
      "Coach psicológico, trackeia amor, amigos e família, e cuida da sua saúde e objetivos de vida.",
    icon: "echo",
  },
  {
    id: "financeiro",
    href: "/setor/financeiro",
    name: "Financeiro",
    codename: "Vault",
    role: "Chief Financial Officer",
    tagline: "Capital, gastos e estratégia.",
    description:
      "Trackeia gastos, gera dashboards e insights, e roda planejamento financeiro + investimentos.",
    icon: "vault",
  },
];

/**
 * Resolve um {@link Sector} a partir do id.
 *
 * Retorna `undefined` quando o id é desconhecido — chamadores devem tratar
 * (a rota dinâmica `/setor/[id]` chama `notFound()` nesse caso).
 *
 * Complexidade: O(n) com n = 4. Sem necessidade de Map até virar gargalo.
 */
export function getSector(id: SectorId): Sector | undefined {
  return SECTORS.find((s) => s.id === id);
}
