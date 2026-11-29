/**
 * Premissas da conta de anúncio. Desde o cartão 98 a margem de contribuição
 * sai MEDIDA das vendas (`lib/trafego/regua.ts`) e esta de 30% só vale quando
 * a medida não existe.
 *
 * Os dois números vêm da análise de 09/11/2026 ("onde o tráfego erra e o plano
 * de dezembro"), feita pela equipe. São PREMISSAS, não medidas: a tela mostra
 * cada uma por extenso ao lado da conta que ela sustenta, para ninguém ler
 * "empate" como fato. Quando a margem de cada peça existir em Margem, a conta
 * do empate deve passar a sair de lá.
 *
 * Arquivo puro.
 */

/** Margem de contribuição de referência sobre a venda paga. Com 30%, o empate é 1 / 0,30 = R$ 3,33 de venda por real de anúncio. */
export const MARGEM_DE_REFERENCIA = 0.3;

/**
 * Imposto que a fatura do Meta soma em cima do gasto do Gerenciador (cerca de
 * 13,8%). A API e o Gerenciador mostram o gasto SEM ele. O Google Ads já
 * mostra o custo como é cobrado.
 */
export const IMPOSTO_DA_FATURA: Record<string, number> = { meta: 0.138, google: 0 };

/** Quanto de venda paga cada real de anúncio precisa trazer para a conta empatar. */
export const voltaParaEmpatar = (margem = MARGEM_DE_REFERENCIA) => (margem > 0 ? 1 / margem : Infinity);

/**
 * O gasto de anúncio como a JK paga (cartão 98): o do Gerenciador do Meta mais o
 * imposto da fatura, e o do Google como vem. É o gasto que entra no CPA, no
 * resultado do mês e na parte do faturamento que foi para anúncio.
 */
export function gastoComImposto(porPlataforma: { plataforma: string; gasto: number }[]): number {
  return Math.round(porPlataforma.reduce((s, p) => s + p.gasto * (1 + (IMPOSTO_DA_FATURA[p.plataforma] ?? 0)), 0) * 100) / 100;
}
