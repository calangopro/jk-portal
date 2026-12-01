/**
 * A leitura da cravação pela IA (cartão 135): o pedido, o formato da resposta e a conferência dela.
 * Puro, sem rede: quem chama a IA é `scripts/ler-cravacao.mts`, e quem grava é a mesma tabela que a
 * diretoria confere na Margem (`produto_cravacao`).
 *
 * A IA lê a DESCRIÇÃO da loja e a FOTO principal. A descrição costuma dizer quantas pedras a peça
 * tem ("adornada com dez zircônias", "duas meias voltas"); a foto ajuda a contar quando ela não diz.
 * O número sai sempre como "a confirmar": a IA erra contagem, e quem decide o custo é uma pessoa.
 */

export type RespostaDaIa = {
  pedras_pequenas: number;
  pedras_grandes: number;
  gravacao_laser: number;
  gravacao_manual: number;
  torcida: boolean;
  nota: string;
};

export const INSTRUCAO = `Você analisa uma joia da JK Alianças (alianças, anéis, pares) para estimar o custo de produção.
Leia a descrição da loja e olhe a foto. Responda só com o que der para afirmar pela descrição ou pela foto.

Conte, para o PRODUTO INTEIRO (num par, some as pedras das duas peças):
- pedras_pequenas: pedras cravadas de até 1,5 mm (as zircônias pequenas de meia volta, de fileira, de borda).
- pedras_grandes: pedras de 2 mm ou mais (pedra central, pedras de destaque; a descrição às vezes diz "2,75 mm").
  Número escrito por extenso vale ("dez zircônias" são 10). "Meia volta" numa aliança fina costuma ter de 14 a 20 pedras,
  "volta completa" de 35 a 45, "duas meias voltas" o dobro de uma: use a foto para chegar perto e diga na nota que estimou.
  Anel solitário que acompanha o par como brinde NÃO entra (ele tem custo próprio).
  ATENÇÃO: no par, quase sempre só UMA peça tem pedras (a feminina). Se a descrição diz "o aro feminino tem volta completa",
  conte só essa peça (de 35 a 45), nunca duas. Só some as duas quando a descrição ou a foto mostrar pedras nas duas.
- gravacao_laser e gravacao_manual: 1 se o produto tem desenho GRAVADO que faz parte do modelo, 0 se não (é 1 mesmo num par
  em que as duas peças têm).
  Conte SÓ a gravação de FORA da peça, que é o que encarece: desenho gravado a laser ou à mão nas laterais ou em cima (na
  face de fora). FRISO, filete, canto, relevo ou acabamento (diamantado, fosco, escovado) NÃO é gravação: faz parte do
  formato da peça (o "friso grego" é relevo). Só marque 1 quando a descrição falar em gravação ou laser por fora. NÃO conte a gravação INTERNA (por dentro do aro), que é normal em toda aliança, nem a gravação do nome
  ou da data que o cliente escolhe. Na dúvida se a gravação é por dentro ou por fora, responda 0 e diga na nota.
- torcida: true se o desenho da aliança for torcido ou trançado.
- nota: uma ou duas frases dizendo de onde tirou os números (o que a descrição diz, ou que contou na foto e estimou).

Sem pedra, sem gravação e sem torção, responda zeros e false. Nunca invente: na dúvida, diga na nota.`;

export const ESQUEMA = {
  type: "object",
  additionalProperties: false,
  properties: {
    pedras_pequenas: { type: "integer" },
    pedras_grandes: { type: "integer" },
    gravacao_laser: { type: "integer" },
    gravacao_manual: { type: "integer" },
    torcida: { type: "boolean" },
    nota: { type: "string" },
  },
  required: ["pedras_pequenas", "pedras_grandes", "gravacao_laser", "gravacao_manual", "torcida", "nota"],
} as const;

const inteiro = (v: unknown, max: number) => {
  const n = Math.round(Number(v));
  return Number.isFinite(n) ? Math.min(Math.max(n, 0), max) : 0;
};

/** Limpa a resposta da IA nos mesmos limites da tabela; o que vier estranho vira zero. Travessão vira vírgula. */
export function lerRespostaDaIa(cru: unknown): RespostaDaIa {
  const r = (cru && typeof cru === "object" ? cru : {}) as Record<string, unknown>;
  return {
    pedras_pequenas: inteiro(r.pedras_pequenas, 500),
    pedras_grandes: inteiro(r.pedras_grandes, 200),
    gravacao_laser: inteiro(r.gravacao_laser, 1),
    gravacao_manual: inteiro(r.gravacao_manual, 1),
    torcida: r.torcida === true,
    nota: String(r.nota ?? "").replace(/\s*[—–]\s*/g, ", ").replace(/\s+/g, " ").trim().slice(0, 600),
  };
}

/** Tira o HTML e as entidades da descrição da loja, para mandar só o texto. */
export function textoDaDescricao(html: string | null | undefined): string {
  const ent: Record<string, string> = { "&nbsp;": " ", "&amp;": "&", "&lt;": "<", "&gt;": ">", "&quot;": '"', "&#39;": "'" };
  return String(html ?? "")
    .replace(/<[^>]+>/g, " ")
    .replace(/&[a-z]+;|&#\d+;/gi, (e) => ent[e.toLowerCase()] ?? (e.startsWith("&#") ? String.fromCodePoint(Number(e.slice(2, -1))) : e))
    .replace(/&([a-z])(acute|grave|circ|tilde|cedil|uml);/gi, "$1")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Vale a pena perguntar à IA? Só peça de metal (aliança ou anel) cujo nome ou descrição fala em
 * pedra, cravação, gravação ou torção. O resto sai zero sem gastar chamada.
 */
export function valeLer(nome: string, descricao: string): boolean {
  const t = `${nome} ${descricao}`.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
  if (!/alianc|anel|aneis/.test(t)) return false;
  return /zirconi|cravej|cravad|pedra|brilhant|diamante|esmeralda|gravac|gravad|laser|torcid|trancad/.test(t);
}
