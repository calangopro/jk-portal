/**
 * A conta do custo de produção: quanto custa FABRICAR uma peça.
 *
 *   gasto de pessoa (CLT) = salário x (1 + encargos) + benefícios
 *   encargos              = (1 + 13º + férias) x (1 + FGTS) - 1 + outros
 *   fábrica por mês       = soma dos gastos mensais do setor Fábrica, cada um na parte que é dela
 *   rateio por peça       = fábrica por mês / peças produzidas no mês
 *   fabricação por peça   = rateio por peça + gastos lançados "a cada peça" (solda, banho, pedra)
 *   custo do produto      = metal x (1 + perda) + fabricação por peça x peças
 *
 * O FGTS incide também sobre o 13º e sobre as férias, por isso entra
 * multiplicando. INSS e IRRF descontados do funcionário NÃO são encargo: já
 * estão dentro do salário bruto.
 *
 * Marketing e administrativo ficam fora do custo de fabricação de propósito.
 * Eles entram na formação do preço, ao lado de anúncio, taxa e imposto, e a
 * tela mostra os dois separados para a aliança não parecer mais cara de fazer
 * do que é.
 *
 * O rateio é IGUAL por peça: uma aliança fina e uma larga levam a mesma fatia
 * da fábrica. É a conta possível enquanto não existe tempo por tipo de peça.
 * Quando existir, o peso entra aqui, num lugar só.
 *
 * Parâmetro vazio conta como zero, como em Margem. Função pura, sem
 * `server-only` e sem atalho `@/`: roda no servidor, no navegador e no teste
 * `npm run verificar:custo-de-producao`.
 */

export const SETORES = [
  { chave: "fabrica", nome: "Fábrica" },
  { chave: "marketing", nome: "Marketing" },
  { chave: "administrativo", nome: "Administrativo e comercial" },
] as const;
export type Setor = (typeof SETORES)[number]["chave"];

export const GRUPOS = [
  { chave: "pessoas", nome: "Pessoas" },
  { chave: "estrutura", nome: "Estrutura" },
  { chave: "insumos", nome: "Insumos" },
  { chave: "maquinas", nome: "Máquinas e manutenção" },
  { chave: "terceiros", nome: "Serviços de terceiros" },
  { chave: "outros", nome: "Outros" },
] as const;
export type Grupo = (typeof GRUPOS)[number]["chave"];

export type Tipo = "mensal" | "por_peca";

export const NOME_DO_SETOR = Object.fromEntries(SETORES.map((s) => [s.chave, s.nome])) as Record<Setor, string>;
export const NOME_DO_GRUPO = Object.fromEntries(GRUPOS.map((g) => [g.chave, g.nome])) as Record<Grupo, string>;

/** O que a conta precisa saber de um gasto. A tela guarda mais (nome, fonte, quem lançou). */
export type GastoDaConta = {
  setor: Setor;
  grupo: Grupo;
  tipo: Tipo;
  /** Por mês (salário bruto, no caso de pessoa) ou por peça, conforme o tipo. */
  valor: number;
  /** Por mês, sem encargo em cima: vale-transporte já sem o desconto, vale-refeição, plano. */
  beneficios: number;
  /** Pessoa registrada: os encargos entram em cima do valor. */
  comEncargos: boolean;
  /** Fração do gasto que é do setor: 1 = inteiro, 0,6 = aluguel dividido com o escritório. */
  parte: number;
  ativo: boolean;
};

/** Frações: 0,08 = 8%. */
export type Encargos = {
  fgts: number | null;
  decimoTerceiro: number | null;
  ferias: number | null;
  /** O que mais a empresa paga sobre a folha: provisão de rescisão, INSS patronal fora do Simples. */
  outros: number | null;
};

/** O que a lei manda para empresa do Simples: FGTS 8%, um salário de 13º por ano e férias com um terço. */
export const ENCARGOS_PADRAO: Encargos = {
  fgts: 0.08,
  decimoTerceiro: 1 / 12,
  ferias: (1 / 12) * (4 / 3),
  outros: 0,
};

const n = (v: number | null | undefined) => (typeof v === "number" && Number.isFinite(v) ? v : 0);
const centavos = (v: number) => Math.round(v * 100) / 100;

/** Quanto a empresa paga a mais sobre cada real de salário. */
export function fatorDeEncargos(e: Encargos): number {
  return (1 + n(e.decimoTerceiro) + n(e.ferias)) * (1 + n(e.fgts)) - 1 + n(e.outros);
}

/** A parte dos encargos dentro de um gasto mensal, antes de cortar pela `parte`. */
function encargosDoGasto(g: GastoDaConta, e: Encargos): number {
  return g.comEncargos ? g.valor * fatorDeEncargos(e) : 0;
}

/**
 * Quanto um gasto pesa por mês no setor dele. Gasto "a cada peça" não tem
 * valor mensal: devolve zero e entra na conta pelo outro lado.
 */
export function custoMensalDoGasto(g: GastoDaConta, e: Encargos): number {
  if (!g.ativo || g.tipo !== "mensal") return 0;
  return centavos((g.valor + encargosDoGasto(g, e) + n(g.beneficios)) * n(g.parte));
}

export type ContaDaProducao = {
  /** Soma dos gastos mensais da fábrica, já com encargos e benefícios. */
  fabricaPorMes: number;
  /** Quanto do total acima é encargo sobre a folha. */
  encargosDaFabrica: number;
  /** Só os grupos que têm gasto, do maior para o menor. */
  porGrupo: { grupo: Grupo; total: number; itens: number }[];
  /** Gastos lançados "a cada peça", somados. */
  diretoPorPeca: number;
  pecasPorMes: number;
  /** `null` enquanto não se sabe quantas peças a fábrica faz por mês. */
  rateioPorPeca: number | null;
  fabricacaoPorPeca: number | null;
  /** Fora do custo de fabricação: entram na formação do preço. */
  marketingPorMes: number;
  administrativoPorMes: number;
  /** Marketing mais administrativo divididos pelas mesmas peças, só para dar a ordem de grandeza. */
  foraDaFabricaPorPeca: number | null;
  itens: number;
};

export function contaDaProducao(entrada: {
  gastos: GastoDaConta[];
  encargos: Encargos;
  pecasPorMes: number | null;
}): ContaDaProducao {
  const { encargos } = entrada;
  const ativos = entrada.gastos.filter((g) => g.ativo);
  const mensaisDo = (setor: Setor) => ativos.filter((g) => g.setor === setor && g.tipo === "mensal");
  const somaDo = (setor: Setor) => centavos(mensaisDo(setor).reduce((s, g) => s + custoMensalDoGasto(g, encargos), 0));

  const daFabrica = mensaisDo("fabrica");
  const fabricaPorMes = somaDo("fabrica");
  const encargosDaFabrica = centavos(daFabrica.reduce((s, g) => s + encargosDoGasto(g, encargos) * n(g.parte), 0));

  const porGrupo = GRUPOS.map((gr) => {
    const itens = daFabrica.filter((g) => g.grupo === gr.chave);
    return { grupo: gr.chave as Grupo, total: centavos(itens.reduce((s, g) => s + custoMensalDoGasto(g, encargos), 0)), itens: itens.length };
  })
    .filter((g) => g.itens > 0)
    .sort((a, b) => b.total - a.total);

  // "A cada peça" só existe na fábrica: é insumo que vai dentro da peça.
  const diretoPorPeca = centavos(
    ativos.filter((g) => g.setor === "fabrica" && g.tipo === "por_peca").reduce((s, g) => s + g.valor, 0),
  );

  const pecasPorMes = n(entrada.pecasPorMes) > 0 ? n(entrada.pecasPorMes) : 0;
  const rateioPorPeca = pecasPorMes > 0 ? centavos(fabricaPorMes / pecasPorMes) : null;
  const marketingPorMes = somaDo("marketing");
  const administrativoPorMes = somaDo("administrativo");

  return {
    fabricaPorMes,
    encargosDaFabrica,
    porGrupo,
    diretoPorPeca,
    pecasPorMes,
    rateioPorPeca,
    fabricacaoPorPeca: rateioPorPeca === null ? null : centavos(rateioPorPeca + diretoPorPeca),
    marketingPorMes,
    administrativoPorMes,
    foraDaFabricaPorPeca: pecasPorMes > 0 ? centavos((marketingPorMes + administrativoPorMes) / pecasPorMes) : null,
    itens: ativos.length,
  };
}

export type CustoDeProducao = {
  /** O metal já com a perda do processo. */
  metal: number;
  fabricacao: number;
  total: number;
};

/**
 * O custo de produção de um produto. `pecas` é 2 no par de alianças e 1 no
 * resto. Sem metal conhecido ou sem o custo por peça, não há conta: `null`.
 */
export function custoDeProducaoDoProduto(entrada: {
  metal: number | null;
  pecas: number;
  fabricacaoPorPeca: number | null;
  /** Fração do metal que se perde no processo (limalha, quebra). */
  perdaDeMetal: number | null;
}): CustoDeProducao | null {
  if (entrada.metal === null || entrada.fabricacaoPorPeca === null) return null;
  const metal = centavos(entrada.metal * (1 + n(entrada.perdaDeMetal)));
  const fabricacao = centavos(entrada.fabricacaoPorPeca * entrada.pecas);
  return { metal, fabricacao, total: centavos(metal + fabricacao) };
}
