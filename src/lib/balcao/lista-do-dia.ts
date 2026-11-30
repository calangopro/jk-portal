/**
 * A lista do dia da loja física, no Balcão (cartão 116). Conta pura, sem
 * banco: serve à tela e ao teste (`npm run verificar:balcao`).
 *
 * Quem decide quem entra é o banco (`lista_do_balcao`, 0244): os leads do
 * balcão que não compraram, em três toques (dia 1, 7 e 21 desde o lead), e os
 * aniversários das datas especiais dos pedidos da loja nos próximos 7 dias.
 * Aqui moram a leitura, o porquê de cada nome e a frase pronta. A frase não
 * promete desconto, prazo nem serviço: isso é conversa de quem atende.
 *
 * Arquivo puro: só importa TIPO de outro arquivo (o teste roda com `.ts` no
 * caminho).
 */

export type FonteDoBalcao = "balcao_lead" | "balcao_data";

export type ItemDaListaDoBalcao = {
  ref: string;
  fonte: FonteDoBalcao;
  /** Só no aniversário: o dia da data neste ano. */
  ocorrencia: string | null;
  clienteNome: string;
  telefone: string;
  interesse: string | null;
  motivoDaCompra: string | null;
  numero: number | null;
  dataEspecial: string | null;
  /** O dia do lead, ou o dia do aniversário. */
  desde: string;
  /** O toque desta vez (1, 2 ou 3); o aniversário é sempre 1. */
  toque: number;
};

const texto = (v: unknown): string | null => (typeof v === "string" && v.trim() ? v.trim() : null);
const dia = (v: unknown): string | null => {
  const s = texto(v);
  return s && /^\d{4}-\d{2}-\d{2}/.test(s) ? s.slice(0, 10) : null;
};

export function lerItensDoBalcao(v: unknown): ItemDaListaDoBalcao[] {
  const itens = v && typeof v === "object" && Array.isArray((v as { itens?: unknown }).itens) ? (v as { itens: unknown[] }).itens : [];
  return itens
    .map((x): ItemDaListaDoBalcao | null => {
      const o = (x && typeof x === "object" ? x : {}) as Record<string, unknown>;
      const ref = texto(o.ref);
      const fonte = o.fonte === "balcao_lead" || o.fonte === "balcao_data" ? o.fonte : null;
      const telefone = texto(o.telefone);
      const desde = dia(o.desde);
      if (!ref || !fonte || !telefone || !desde) return null;
      const toque = Math.min(3, Math.max(1, Math.floor(Number(o.toque) || 1)));
      return {
        ref,
        fonte,
        ocorrencia: dia(o.ocorrencia),
        clienteNome: texto(o.cliente_nome) ?? "Cliente",
        telefone,
        interesse: texto(o.interesse),
        motivoDaCompra: texto(o.motivo_da_compra),
        numero: Number.isSafeInteger(Number(o.numero)) && Number(o.numero) > 0 ? Number(o.numero) : null,
        dataEspecial: dia(o.data_especial),
        desde,
        toque,
      };
    })
    .filter((i): i is ItemDaListaDoBalcao => i !== null);
}

const ddmm = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
const diasEntre = (de: string, ate: string) => Math.round((Date.parse(`${ate}T12:00:00Z`) - Date.parse(`${de}T12:00:00Z`)) / 86_400_000);

/** Por que o nome está na lista hoje, numa frase. */
export function porQueNaLista(i: ItemDaListaDoBalcao, hoje: string): string {
  if (i.fonte === "balcao_data") {
    const falta = diasEntre(hoje, i.desde);
    const quando = falta <= 0 ? "é hoje" : falta === 1 ? "é amanhã" : `é em ${falta} dias (${ddmm(i.desde)})`;
    return `A data especial do pedido${i.numero ? ` ${i.numero}` : ""} ${quando}${i.motivoDaCompra ? `: ${i.motivoDaCompra.toLowerCase()}` : ""}.`;
  }
  const ha = diasEntre(i.desde, hoje);
  return `Esteve na loja ${ha === 1 ? "ontem" : `há ${ha} dias`} e não comprou${i.interesse ? ` (${i.interesse})` : ""}. Toque ${i.toque} de 3.`;
}

const primeiroNome = (nome: string): string | null => {
  const p = nome.trim().split(/\s+/)[0] ?? "";
  if (p.length < 2 || /\d/.test(p) || /^cliente$/i.test(p)) return null;
  return p.charAt(0).toLocaleUpperCase("pt-BR") + p.slice(1).toLocaleLowerCase("pt-BR");
};

/** "JK Granja" vira "Granja", para a frase dizer "da loja Granja". */
export const nomeCurtoDaLoja = (loja: string) => loja.replace(/^JK\s+/i, "").trim() || loja;

/** A frase pronta do WhatsApp, por fonte e toque. Quem atende ajusta antes de mandar. */
export function fraseDoBalcao(i: ItemDaListaDoBalcao, loja: string): string {
  const nome = primeiroNome(i.clienteNome);
  const oi = `Oi${nome ? `, ${nome}` : ""}! Aqui é da JK Alianças, da loja ${nomeCurtoDaLoja(loja)}.`;
  if (i.fonte === "balcao_data") {
    return `${oi} Lembrei de vocês: ${ddmm(i.desde)} é uma data especial. Parabéns! Quando quiserem, passem aqui para ver as novidades.`;
  }
  const sobre = i.interesse ? ` sobre ${i.interesse.toLowerCase()}` : "";
  if (i.toque === 1) return `${oi} Obrigado pela visita! Ficou alguma dúvida${sobre}? Posso te ajudar por aqui.`;
  if (i.toque === 2) return `${oi} Conseguiu decidir${sobre}? Se quiser, separo as opções e te mando as fotos.`;
  return `${oi} Não quero incomodar: se ainda fizer sentido, estou por aqui. Se preferir que eu não chame mais, é só me dizer.`;
}
