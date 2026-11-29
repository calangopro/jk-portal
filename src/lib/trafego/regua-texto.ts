/** A régua do anúncio (cartão 98), a parte pura: o tipo e o texto. A leitura mora em `regua.ts`. */

/**
 * A régua do anúncio para as telas de tráfego (cartão 98): a margem de
 * contribuição MEDIDA nos últimos 30 dias (o que a venda média deixa antes do
 * anúncio e do custo fixo, sobre o ticket) e a meta de anúncio gravada em
 * Margem. Substitui a premissa de 30% da análise de 09/11; sem a medida, a
 * premissa continua valendo e a tela diz qual das duas usou.
 *
 * Sai daqui só a fração, nunca o custo de produto: as telas de tráfego abrem
 * para o nível tráfego, que não vê custo.
 */
export type ReguaDoAnuncio = {
  margem: number;
  origem: "medida" | "premissa";
  /** A medida ainda não desconta algum custo da venda: está otimista. */
  parcial: boolean;
  /** A meta de anúncio gravada em Margem, em fração do faturamento. */
  meta: number | null;
  /** O faturamento e o gasto (com o imposto da fatura) dos últimos 30 dias, para "gasto contra a meta". */
  faturamento: number | null;
  gasto: number | null;
};

/** O texto curto de onde veio o empate, para as telas. */
export function deOndeVemOEmpate(r: ReguaDoAnuncio | null): string {
  if (!r) return "pela premissa de margem de 30%, enquanto a medida não existe";
  const pct = `${Math.round(r.margem * 100)}%`;
  return r.origem === "medida"
    ? `pela margem de contribuição medida nos últimos 30 dias, de ${pct}${r.parcial ? " (ainda sem algum custo, otimista)" : ""}`
    : `pela premissa de margem de ${pct}, enquanto a medida não existe`;
}
