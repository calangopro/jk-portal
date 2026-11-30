/**
 * Quantos dias a rotina do gasto relê dos itens de campanha (cartão 105).
 *
 * De hora em hora ela relê 7 dias. O Google atribui a conversão ao dia do
 * CLIQUE, até 30 dias depois, então as visões de 30 e 90 dias ficavam com
 * conversão a menos. Uma vez por semana (segunda, na rodada das 5h de São
 * Paulo) os itens do Google são relidos por 35 dias. PREMISSA.
 *
 * Arquivo puro, para o teste rodar sem banco.
 */
export const DIAS_DE_SEMPRE = 7;
export const DIAS_DA_RELEITURA_LONGA = 35;

/** A rodada da semana em que o Google é relido por 35 dias: segunda, às 5h de São Paulo. */
export function ehReleituraLonga(agora: Date): boolean {
  const p = new Intl.DateTimeFormat("en-US", { timeZone: "America/Sao_Paulo", weekday: "short", hour: "numeric", hour12: false }).formatToParts(agora);
  const dia = p.find((x) => x.type === "weekday")?.value;
  const hora = Number(p.find((x) => x.type === "hour")?.value);
  return dia === "Mon" && hora === 5;
}
