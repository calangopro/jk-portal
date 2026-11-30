/**
 * A etiqueta de envio da fábrica (cartão 125): a conta pura, sem banco nem rede.
 *
 * O ENDEREÇO DO PEDIDO DA LOJA NÃO É GUARDADO NO PAINEL (a regra vale desde a
 * importação dos pedidos). A etiqueta lê o pedido na Tray NA HORA de imprimir,
 * pela mesma rota da leitura dos pedidos (`/orders/:id/complete`), e o
 * endereço some quando a página fecha. Na venda por fora e na OS aberta à mão,
 * o endereço é o que quem vendeu escreveu (texto livre, com cidade e UF à parte).
 *
 * A etiqueta NÃO diz o que vai dentro, de propósito: "alianças de ouro" escrito
 * do lado de fora do pacote é convite para extravio.
 */

/** O endereço da etiqueta. Estruturado quando vem da Tray; texto livre quando veio de quem vendeu. */
export type EnderecoDaEtiqueta = {
  destinatario: string;
  /** Linhas prontas para imprimir, na ordem: rua e número, complemento, bairro. */
  linhas: string[];
  cidade: string | null;
  uf: string | null;
  /** Só os 8 números, ou `null` quando o endereço não tem CEP (texto livre sem CEP). */
  cep: string | null;
};

type Cru = Record<string, unknown>;

const txt = (v: unknown, max = 160): string | null => {
  const s = String(v ?? "").replace(/\s+/g, " ").trim();
  return s ? s.slice(0, max) : null;
};

/** Só os números do CEP, se forem 8. */
export function lerCep(v: unknown): string | null {
  const n = String(v ?? "").replace(/\D/g, "");
  return n.length === 8 ? n : null;
}

/** `01310100` vira `01310-100`. */
export function cepComTraco(cep: string): string {
  return `${cep.slice(0, 5)}-${cep.slice(5)}`;
}

/**
 * O endereço de entrega de um pedido da API da Tray. A Tray guarda os endereços
 * do cliente em `Customer.CustomerAddresses`, e o de entrega é o de `type` "1"
 * (o "0" é o de cobrança); ele traz também o destinatário (`recipient`), que
 * pode ser outra pessoa (presente). Sem endereço de entrega, vale o do cadastro.
 * Medido no pedido de verdade em 30/11/2026.
 */
export function enderecoDaTray(pedido: Cru): EnderecoDaEtiqueta | null {
  const cliente = (pedido.Customer ?? {}) as Cru;
  const lista = Array.isArray(cliente.CustomerAddresses) ? (cliente.CustomerAddresses as Cru[]).map((a) => (a.CustomerAddress ?? a) as Cru) : [];
  const ativos = lista.filter((a) => String(a.active ?? "1") !== "0");
  const entrega = ativos.find((a) => String(a.type) === "1") ?? null;
  const fonte = entrega ?? (txt(cliente.address) ? cliente : null);
  if (!fonte) return null;

  const rua = [txt(fonte.address), txt(fonte.number, 20)].filter(Boolean).join(", ");
  const destinatario = (entrega && txt(entrega.recipient)) || txt(cliente.name);
  if (!rua || !destinatario) return null;
  return {
    destinatario,
    linhas: [rua, txt(fonte.complement, 120), txt(fonte.neighborhood, 120)].filter((l): l is string => Boolean(l)),
    cidade: txt(fonte.city, 120),
    uf: txt(fonte.state, 2)?.toUpperCase() ?? null,
    cep: lerCep(fonte.zip_code),
  };
}

/**
 * O endereço escrito à mão por quem vendeu (venda por fora e OS aberta à mão).
 * Vem num texto só: vírgula e quebra de linha viram linhas da etiqueta, e o CEP
 * é procurado dentro do texto e sai dele, para aparecer no lugar do CEP.
 */
export function enderecoEscrito(nome: string | null, endereco: string | null, cidade: string | null, uf: string | null): EnderecoDaEtiqueta | null {
  const destinatario = txt(nome);
  const texto = String(endereco ?? "").trim();
  if (!destinatario || !texto) return null;
  const achado = /\b(\d{5})-?(\d{3})\b/.exec(texto);
  const cep = achado ? `${achado[1]}${achado[2]}` : null;
  const semCep = (achado ? texto.replace(achado[0], "") : texto).replace(/\bcep\b[:\s]*/i, "");
  const linhas = semCep
    .split(/\r?\n/)
    .map((l) => l.replace(/\s+/g, " ").replace(/^[,\s.-]+|[,\s.-]+$/g, ""))
    .filter(Boolean)
    .slice(0, 4);
  if (!linhas.length) return null;
  return { destinatario, linhas, cidade: txt(cidade, 120), uf: txt(uf, 2)?.toUpperCase() ?? null, cep };
}

/** O que falta para a etiqueta sair completa. Vazio: pronta. */
export function faltaNaEtiqueta(e: EnderecoDaEtiqueta): string[] {
  const falta: string[] = [];
  if (!e.cep) falta.push("CEP");
  if (!e.cidade) falta.push("cidade");
  if (!e.uf) falta.push("UF");
  return falta;
}

/** O remetente que a fábrica escreve uma vez (fica guardado no computador da bancada). */
export type Remetente = { nome: string; linhas: string };

export const REMETENTE_EM_BRANCO: Remetente = { nome: "JK Alianças", linhas: "" };

export function lerRemetente(cru: unknown): Remetente {
  if (!cru || typeof cru !== "object") return REMETENTE_EM_BRANCO;
  const r = cru as Cru;
  return {
    nome: String(r.nome ?? "").slice(0, 80) || REMETENTE_EM_BRANCO.nome,
    linhas: String(r.linhas ?? "").slice(0, 300),
  };
}
