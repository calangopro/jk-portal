/**
 * Custos por setor e o custo de FÁBRICA POR PEÇA (cartão 93). Conta pura, sem
 * rede e sem `server-only`: roda no teste (`scripts/teste-margem.mts`), na
 * tela de Custos, na Margem e no conector.
 *
 * DOIS SETORES. Cada custo da lista é de um deles:
 *   ecommerce  custo fixo da loja online (time de marketing, Tray, a sala);
 *   fabrica    custo da operação que atende TODAS as lojas (folha da
 *              produção, expedição e escritório, aluguel da fábrica, encargos).
 *
 * POR QUE POR PEÇA. A fábrica produz para as lojas físicas e para o site. Se o
 * custo dela entrasse no custo fixo do e-commerce, o site pagaria a operação de
 * todas as lojas. O justo é cada peça carregar a sua parte:
 *
 *   custo de fábrica por peça = custo da fábrica no mês ÷ peças produzidas no mês
 *
 * e cada produto vendido carrega o das peças dele (um par são duas). O site paga
 * só pelas peças que usa, e a tela mostra quanto isso dá no mês.
 *
 * RATEIO (cartão 94). Nem todo custo da fábrica é fabricar peça:
 *   peca         produção, encargos dela, vale-transporte e aluguel: entram no
 *                custo por peça e cada produto carrega o das peças dele;
 *   proporcional expedição, motoboy e escritório: atendem todas as lojas mas não
 *                são peça. O e-commerce paga a parte dele (a fração das peças
 *                que o site usa) como custo FIXO do mês, junto do custo fixo
 *                próprio.
 *
 * O DIVISOR é a média das peças dos últimos meses FECHADOS com produção
 * registrada (`MESES_DA_MEDIA`), não o mês corrente: mês pela metade daria um
 * custo por peça inflado.
 *
 * VIGÊNCIA. Um custo vale do mês `vigenteDe` ao mês `vigenteAte` (os dois
 * inclusive; vazio é sem limite), e só se estiver ativo. É o que deixa lançar
 * hoje quem sai em dezembro.
 */

export const SETORES = ["ecommerce", "fabrica"] as const;
export type Setor = (typeof SETORES)[number];

export const NOME_DO_SETOR: Record<Setor, string> = { ecommerce: "E-commerce", fabrica: "Fábrica" };

/** Quantos meses fechados entram na média de peças produzidas. */
export const MESES_DA_MEDIA = 3;

export type ComVigencia = {
  ativo: boolean;
  /** Primeiro dia do mês, AAAA-MM-01, ou nulo. */
  vigenteDe: string | null;
  vigenteAte: string | null;
};

/** O custo vale no mês (AAAA-MM)? Ativo e dentro da vigência, as duas pontas inclusive. */
export function vigenteEm(d: ComVigencia, mes: string): boolean {
  if (!d.ativo) return false;
  const m = mes.slice(0, 7);
  if (d.vigenteDe && d.vigenteDe.slice(0, 7) > m) return false;
  if (d.vigenteAte && d.vigenteAte.slice(0, 7) < m) return false;
  return true;
}

export type Rateio = "peca" | "proporcional";

export type DespesaComSetor = ComVigencia & {
  setor: Setor;
  /** Só no setor fábrica. Ausente vale como peça. */
  rateio?: Rateio;
  tipo: "mensal" | "por_pedido";
  categoria: string;
  valor: number;
};

/** Só os custos do e-commerce que valem no mês: é o que entra no custo fixo da loja online. */
export function doEcommerce<T extends DespesaComSetor>(despesas: T[], mes: string): T[] {
  return despesas.filter((d) => d.setor === "ecommerce" && vigenteEm(d, mes));
}

export type ProducaoDoMes = { mes: string; pecasLojas: number; pecasSite: number };

export type CustoDeFabrica = {
  /** Custo de fábrica por peça, em reais. Nulo sem custo de fábrica ou sem produção registrada. */
  porPeca: number | null;
  /** Soma dos custos mensais da fábrica que valem no mês de hoje. */
  custoMes: number;
  /** A parte que é peça (produção, aluguel): o numerador do custo por peça. */
  custoDePeca: number;
  /** A parte proporcional (expedição, escritório): o site paga a fração das peças dele. */
  custoProporcional: number;
  /** Média de peças por mês nos meses usados. */
  pecasMes: number | null;
  /** Que parte das peças é do site, nos mesmos meses. */
  parteDoSite: number | null;
  /**
   * O que o e-commerce paga da parte PROPORCIONAL por mês (custo proporcional ×
   * parte do site). Entra no custo fixo do e-commerce. A parte de peça não entra
   * aqui: ela já está no custo de cada produto.
   */
  doSiteNoMes: number | null;
  /** Quanto as peças do site carregam da parte de peça por mês (custo por peça × peças do site), só informativo. */
  pecasDoSiteNoMes: number | null;
  /** Os meses que entraram na média (AAAA-MM). */
  meses: string[];
  porCategoria: { categoria: string; valor: number }[];
};

const centavos = (v: number) => Math.round(v * 100) / 100;

/**
 * O custo de fábrica por peça no mês de `hoje` (AAAA-MM-DD). Custo por pedido da
 * fábrica não entra (a fábrica não tem), só o mensal.
 */
export function custoDeFabrica(despesas: DespesaComSetor[], producao: ProducaoDoMes[], hoje: string): CustoDeFabrica {
  const mes = hoje.slice(0, 7);
  const daFabrica = despesas.filter((d) => d.setor === "fabrica" && d.tipo === "mensal" && vigenteEm(d, mes));
  const custoMes = centavos(daFabrica.reduce((s, d) => s + d.valor, 0));
  const custoProporcional = centavos(daFabrica.filter((d) => d.rateio === "proporcional").reduce((s, d) => s + d.valor, 0));
  const custoDePeca = centavos(custoMes - custoProporcional);
  const porCat = new Map<string, number>();
  for (const d of daFabrica) porCat.set(d.categoria, (porCat.get(d.categoria) ?? 0) + d.valor);
  const porCategoria = [...porCat].map(([categoria, valor]) => ({ categoria, valor: centavos(valor) })).sort((a, b) => b.valor - a.valor);

  const fechados = producao
    .filter((p) => p.mes.slice(0, 7) < mes && p.pecasLojas + p.pecasSite > 0)
    .sort((a, b) => (a.mes < b.mes ? 1 : -1))
    .slice(0, MESES_DA_MEDIA);
  const total = fechados.reduce((s, p) => s + p.pecasLojas + p.pecasSite, 0);
  const site = fechados.reduce((s, p) => s + p.pecasSite, 0);
  const pecasMes = fechados.length ? total / fechados.length : null;
  const porPeca = pecasMes && custoDePeca > 0 ? centavos(custoDePeca / pecasMes) : null;
  const parteDoSite = total > 0 ? site / total : null;
  return {
    porPeca,
    custoMes,
    custoDePeca,
    custoProporcional,
    pecasMes: pecasMes === null ? null : Math.round(pecasMes),
    parteDoSite,
    doSiteNoMes: parteDoSite !== null ? centavos(custoProporcional * parteDoSite) : null,
    pecasDoSiteNoMes: porPeca !== null && parteDoSite !== null && pecasMes !== null ? centavos(porPeca * pecasMes * parteDoSite) : null,
    meses: fechados.map((p) => p.mes.slice(0, 7)).sort(),
    porCategoria,
  };
}
