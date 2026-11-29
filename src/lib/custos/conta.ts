/**
 * Quanto a empresa já gastou no mês, até hoje.
 *
 * São três parcelas: os custos mensais na proporção dos dias que já passaram,
 * o custo por pedido vezes os pedidos pagos, e o anúncio.
 *
 * O ANÚNCIO TEM DUAS FONTES, e somar as duas contaria o mesmo dinheiro duas
 * vezes. A lista de custos traz uma estimativa por mês. O tráfego traz o gasto
 * de verdade, por dia. Quando há gasto lançado no mês, ele entra no lugar da
 * estimativa: a linha de anúncio sai da parte mensal, entra o gasto real dos
 * dias lançados e, para os dias que ainda faltam (hoje costuma faltar), vale a
 * estimativa por dia. Sem nada lançado, a conta segue só com a estimativa.
 *
 * A TAXA DE CARTÃO TAMBÉM TEM DUAS FONTES (cartão 98). A lista de Custos traz
 * uma estimativa (a linha "Taxas de cartão"); a Appmax mede o que descontou de
 * cada venda. Com a taxa medida, ela entra no lugar da linha da lista, na
 * fração do que a loja vendeu até hoje.
 *
 * O CUSTO DAS PEÇAS entra quando vem a fração medida nas vendas (o custo da
 * Margem sobre o preço, nos pedidos com custo inteiro), sobre o que foi
 * vendido. É estimativa e a tela diz isso.
 *
 * Arquivo puro, para o teste rodar sem banco.
 */

export type DespesaDaConta = { tipo: "mensal" | "por_pedido"; categoria: string; valor: number; ativo: boolean; nome?: string };

/** A linha da lista que é a taxa de cartão (a mesma regra de `lib/painel/conta-pendente.ts`). */
const ehTaxaDeCartao = (d: DespesaDaConta) => d.categoria === "impostos_e_taxas" && /taxa/i.test(d.nome ?? "");

export type EntradaDaConta = {
  despesas: DespesaDaConta[];
  /** Dia de São Paulo, AAAA-MM-DD. */
  hoje: string;
  diasNoMes: number;
  pedidosPagos: number;
  /** Gasto lançado no tráfego do dia 1 até hoje, e em quantos dias. `null` quando não foi lido. */
  anuncioReal?: { gasto: number; dias: number } | null;
  /** A taxa medida na Appmax (fração) e o que a loja vendeu no mês até hoje. Presente, substitui a linha de taxa da lista. */
  taxaMedida?: { fracao: number; vendidoNaLoja: number } | null;
  /** O custo das peças como fração do preço (medido nas vendas) e o que foi vendido no mês até hoje. */
  pecas?: { fracao: number; vendido: number } | null;
};

export type ContaDoMes = {
  /** Custos mensais, sem anúncio, na proporção dos dias passados. */
  fixoAteHoje: number;
  porPedidoAteHoje: number;
  /** O que entrou na conta como anúncio. */
  anuncioAteHoje: number;
  /** A estimativa da lista de custos para os mesmos dias, para comparar. */
  anuncioEstimado: number;
  /** Quanto do anúncio é gasto de verdade, lançado no tráfego. */
  anuncioReal: number;
  diasComGastoReal: number;
  /** Dias do mês, até hoje, cobertos só pela estimativa. */
  diasSoNaEstimativa: number;
  /** A taxa de cartão medida, até hoje. Nula sem a medida (a taxa fica dentro do fixo, pela lista). */
  taxaAteHoje: number | null;
  /** O que a linha de taxa da lista daria até hoje, e que saiu da conta por causa da medida. */
  taxaDaListaAteHoje: number;
  /** O custo das peças estimado, até hoje. Nulo sem a fração medida. */
  pecasAteHoje: number | null;
  total: number;
};

const centavos = (n: number) => Math.round(n * 100) / 100;

export function contaDoMes(e: EntradaDaConta): ContaDoMes {
  const ativas = e.despesas.filter((d) => d.ativo);
  const dia = Number(e.hoje.slice(8, 10));
  const fracao = e.diasNoMes > 0 ? dia / e.diasNoMes : 0;

  const mensais = ativas.filter((d) => d.tipo === "mensal");
  const anuncioNoMes = mensais.filter((d) => d.categoria === "anuncios").reduce((s, d) => s + d.valor, 0);
  const medida = e.taxaMedida && e.taxaMedida.fracao >= 0 ? e.taxaMedida : null;
  const taxaDaListaNoMes = medida ? mensais.filter(ehTaxaDeCartao).reduce((s, d) => s + d.valor, 0) : 0;
  const restoNoMes = mensais.filter((d) => d.categoria !== "anuncios" && !(medida && ehTaxaDeCartao(d))).reduce((s, d) => s + d.valor, 0);
  const porPedido = ativas.filter((d) => d.tipo === "por_pedido").reduce((s, d) => s + d.valor, 0);

  const fixoAteHoje = centavos(restoNoMes * fracao);
  const porPedidoAteHoje = centavos(porPedido * e.pedidosPagos);
  const anuncioEstimado = centavos(anuncioNoMes * fracao);

  const real = e.anuncioReal && e.anuncioReal.dias > 0 ? e.anuncioReal : null;
  const diasComGastoReal = real ? Math.min(real.dias, dia) : 0;
  const diasSoNaEstimativa = dia - diasComGastoReal;
  const porDiaEstimado = e.diasNoMes > 0 ? anuncioNoMes / e.diasNoMes : 0;
  const anuncioAteHoje = real ? centavos(real.gasto + porDiaEstimado * diasSoNaEstimativa) : anuncioEstimado;

  const taxaAteHoje = medida ? centavos(medida.fracao * medida.vendidoNaLoja) : null;
  const pecasAteHoje = e.pecas && e.pecas.fracao > 0 ? centavos(e.pecas.fracao * e.pecas.vendido) : null;

  return {
    fixoAteHoje,
    porPedidoAteHoje,
    anuncioAteHoje,
    anuncioEstimado,
    anuncioReal: real ? centavos(real.gasto) : 0,
    diasComGastoReal,
    diasSoNaEstimativa,
    taxaAteHoje,
    taxaDaListaAteHoje: centavos(taxaDaListaNoMes * fracao),
    pecasAteHoje,
    total: centavos(fixoAteHoje + porPedidoAteHoje + anuncioAteHoje + (taxaAteHoje ?? 0) + (pecasAteHoje ?? 0)),
  };
}
