/**
 * "Onde você conheceu a JK?" (cartão 118): as respostas da página de obrigado,
 * o que cada uma quer dizer em canal, e o cruzamento com o que a UTM viu.
 *
 * A UTM enxerga só o clique feito no mesmo navegador da compra. A resposta
 * enxerga o que a UTM não vê: quem viu no Instagram e comprou pela busca do
 * Google. As duas juntas dizem mais que cada uma sozinha, e nenhuma substitui
 * a outra: a resposta é lembrança, a UTM é rastro.
 *
 * Arquivo puro, sem `@/`: roda no teste `npm run verificar:pedidos`. A lista
 * de respostas é a MESMA do `check` da tabela `origem_respostas` (0225) e dos
 * botões de `public/o.js`: mudou uma, mudam as três.
 */

export const RESPOSTAS = [
  { chave: "instagram", nome: "Instagram", canais: ["meta", "bio"] },
  { chave: "facebook", nome: "Facebook", canais: ["meta"] },
  { chave: "tiktok", nome: "TikTok", canais: ["tiktok"] },
  { chave: "google", nome: "Google", canais: ["google_ads", "google_organico"] },
  { chave: "youtube", nome: "YouTube", canais: ["youtube"] },
  { chave: "indicacao", nome: "Indicação", canais: [] },
  { chave: "loja", nome: "Loja física", canais: [] },
  { chave: "outro", nome: "Outro lugar", canais: [] },
] as const;

export type Resposta = (typeof RESPOSTAS)[number]["chave"];

export function lerResposta(v: unknown): Resposta | null {
  return RESPOSTAS.some((r) => r.chave === v) ? (v as Resposta) : null;
}

export function nomeDaResposta(v: string | null | undefined): string {
  return RESPOSTAS.find((r) => r.chave === v)?.nome ?? "Sem resposta";
}

/** A resposta e o canal da UTM dizem a mesma coisa? `null` quando a resposta não tem canal (indicação, loja, outro). */
export function bateComAUtm(resposta: Resposta, canal: string | null): boolean | null {
  const r = RESPOSTAS.find((x) => x.chave === resposta);
  if (!r || r.canais.length === 0) return null;
  return !!canal && (r.canais as readonly string[]).includes(canal);
}

export type RespostaDoPedido = { pedido: number; resposta: Resposta; situacao: string | null; canal: string | null; plataforma: string | null };

export function lerRespostasDoBanco(dados: unknown): RespostaDoPedido[] {
  if (!Array.isArray(dados)) return [];
  const saida: RespostaDoPedido[] = [];
  for (const d of dados as Record<string, unknown>[]) {
    const resposta = lerResposta(d?.resposta);
    const pedido = Number(d?.pedido);
    if (!resposta || !Number.isFinite(pedido) || pedido <= 0) continue;
    const txt = (v: unknown) => (typeof v === "string" && v ? v : null);
    saida.push({ pedido, resposta, situacao: txt(d.situacao), canal: txt(d.canal), plataforma: txt(d.plataforma) });
  }
  return saida;
}

export type LinhaDoCruzamento = {
  resposta: Resposta;
  nome: string;
  pedidos: number;
  pagos: number;
  /** Pedidos em que a UTM deu ao mesmo canal da resposta. `null` quando a resposta não tem canal. */
  batem: number | null;
  /** O canal que a UTM mais deu a quem respondeu isto, quando não bate. */
  utmMaisComum: { canal: string; pedidos: number } | null;
};

/**
 * Uma linha por resposta, da mais respondida para a menos: quantos pedidos,
 * quantos pagos, em quantos a UTM concorda e, quando não concorda, por onde a
 * UTM disse que a pessoa veio. É aqui que aparece "disse Instagram, a UTM deu
 * busca do Google": o anúncio que fez a pessoa procurar a JK.
 */
export function cruzarRespostas(linhas: RespostaDoPedido[]): LinhaDoCruzamento[] {
  const porResposta = new Map<Resposta, RespostaDoPedido[]>();
  for (const l of linhas) porResposta.set(l.resposta, [...(porResposta.get(l.resposta) ?? []), l]);
  const saida: LinhaDoCruzamento[] = [];
  for (const [resposta, lista] of porResposta) {
    const comCanal = RESPOSTAS.find((r) => r.chave === resposta)!.canais.length > 0;
    const naoBatem = new Map<string, number>();
    let batem = 0;
    for (const l of lista) {
      if (!comCanal) continue;
      if (bateComAUtm(resposta, l.canal)) batem++;
      else naoBatem.set(l.canal ?? "sem_canal", (naoBatem.get(l.canal ?? "sem_canal") ?? 0) + 1);
    }
    const maisComum = [...naoBatem.entries()].sort((a, b) => b[1] - a[1])[0];
    saida.push({
      resposta,
      nome: nomeDaResposta(resposta),
      pedidos: lista.length,
      pagos: lista.filter((l) => l.situacao === "pago").length,
      batem: comCanal ? batem : null,
      utmMaisComum: maisComum ? { canal: maisComum[0], pedidos: maisComum[1] } : null,
    });
  }
  return saida.sort((a, b) => b.pedidos - a.pedidos || a.nome.localeCompare(b.nome, "pt-BR"));
}
