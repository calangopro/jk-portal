import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { hojeEmSaoPaulo, precoVigente } from "@/lib/tray/preco";
import {
  casaComOCodigo, ehAngulo, ehEstado, ehFormato, nomeCurto, papelSugerido,
  type AnguloId, type EstadoDaPeca, type FormatoId, type PecaSugerida, type Persona, type ProdutoDoPlano,
} from "./plano";

/**
 * O plano de criativos no banco (0208). A tela e as ações chamam daqui; a
 * escrita é só da chave de serviço, e quem chama já conferiu a área `trafego`.
 */

export type Resultado<T = object> = ({ ok: true } & T) | { ok: false; erro: string };
const falha = (erro: string): { ok: false; erro: string } => ({ ok: false, erro });

export type ResultadoDoAnuncio = { gasto: number; compras: number; valor: number; cliques: number; anuncios: number };

export type PecaSalva = {
  id: string;
  codigo: string;
  formato: FormatoId;
  angulo: AnguloId;
  persona: Persona;
  produtoTrayId: string | null;
  produtoNome: string;
  gancho: string;
  roteiro: string[];
  texto: string;
  semana: number;
  ondeRoda: PecaSugerida["ondeRoda"];
  estado: EstadoDaPeca;
  notas: string;
  estadoEm: string;
  estadoPor: string | null;
  /** Gasto e compras do Meta dos anúncios cujo nome começa com o código, desde o começo do mês do plano. */
  resultado: ResultadoDoAnuncio | null;
};

export type Pendencia = {
  id: string;
  grupo: string;
  titulo: string;
  detalhe: string;
  feita: boolean;
  feitaPor: string | null;
  feitaEm: string | null;
};

export type Referencia = {
  id: string;
  tipo: "anuncio" | "video";
  origem: string;
  url: string;
  titulo: string;
  autor: string;
  gancho: string;
  formato: string | null;
  angulo: string | null;
  views: number | null;
  noArDesde: string | null;
  comentariosLidos: number | null;
  comentariosCompra: number | null;
  exemplos: string[];
  notas: string;
};

export type DadosDoPlano = {
  mes: string;
  referencias: Referencia[];
  pecas: PecaSalva[];
  pendencias: Pendencia[];
  produtos: ProdutoDoPlano[];
  /** Data do preço usado nos produtos (o primeiro dia do mês do plano, ou hoje se já passou). */
  precoDe: string;
};

/** "2026-12" a partir de hoje: depois do dia 20, o plano já é do mês seguinte. */
export function mesPadrao(hoje = hojeEmSaoPaulo()): string {
  const [a, m, d] = hoje.split("-").map(Number);
  if (d < 20) return `${a}-${String(m).padStart(2, "0")}`;
  return m === 12 ? `${a + 1}-01` : `${a}-${String(m + 1).padStart(2, "0")}`;
}

export const mesValido = (m: string) => /^20\d{2}-(0[1-9]|1[0-2])$/.test(m);

type LinhaPeca = {
  id: string; codigo: string; formato: string; angulo: string; persona: string; produto_tray_id: string | null; produto_nome: string | null;
  gancho: string; roteiro: string[] | null; texto: string | null; semana: number; onde_roda: string; estado: string; notas: string | null;
  estado_em: string; estado_por: string | null;
};

async function nomes(admin: SupabaseClient, ids: (string | null)[]): Promise<Map<string, string>> {
  const unicos = [...new Set(ids.filter(Boolean))] as string[];
  if (!unicos.length) return new Map();
  const { data } = await admin.from("profiles").select("id, full_name").in("id", unicos);
  return new Map((data ?? []).map((p: { id: string; full_name: string | null }) => [p.id, (p.full_name ?? "").split(" ")[0] || "Alguém"]));
}

/** Os produtos do plano: as alianças mais vendidas (pagas) em 60 dias, com o preço do primeiro dia do mês. */
async function produtosDoPlano(admin: SupabaseClient, precoDe: string): Promise<ProdutoDoPlano[]> {
  const desde = new Date(Date.now() - 60 * 86_400_000).toISOString().slice(0, 10);
  const { data: pedidos } = await admin.from("tray_pedidos").select("itens").eq("situacao", "pago").gte("dia", desde).limit(2000);
  const vendidos = new Map<string, number>();
  for (const p of (pedidos ?? []) as { itens: { produto_tray_id?: string | number; quantidade?: number | string }[] | null }[]) {
    for (const i of p.itens ?? []) {
      const id = i.produto_tray_id == null ? "" : String(i.produto_tray_id);
      if (!id) continue;
      vendidos.set(id, (vendidos.get(id) ?? 0) + (Number(i.quantidade) || 1));
    }
  }
  const ordem = [...vendidos.entries()].sort((a, b) => b[1] - a[1]).slice(0, 40).map(([id]) => id);
  if (!ordem.length) return [];
  const { data: prods } = await admin
    .from("products")
    .select("tray_id, name, price, promotional_price, main_image_url, status, raw")
    .in("tray_id", ordem);
  type P = { tray_id: string; name: string; price: number | null; promotional_price: number | null; main_image_url: string | null; status: string | null; raw: Record<string, unknown> | null };
  const porId = new Map(((prods ?? []) as P[]).map((p) => [p.tray_id, p]));
  const lista: ProdutoDoPlano[] = [];
  for (const id of ordem) {
    const p = porId.get(id);
    // Só par e anel em aliança que a loja vende hoje: o brinco de brinde e o que saiu do ar ficam de fora.
    if (!p || p.status !== "available" || !/alian/i.test(p.name)) continue;
    const preco = precoVigente(
      { price: p.price, promotional_price: p.promotional_price, start_promotion: (p.raw?.start_promotion as string) ?? null, end_promotion: (p.raw?.end_promotion as string) ?? null },
      precoDe,
    ).atual;
    if (!preco) continue;
    lista.push({ trayId: id, nome: nomeCurto(p.name), preco, vendidos: vendidos.get(id) ?? 0, imagem: p.main_image_url, papel: papelSugerido(preco, lista.filter((x) => x.preco >= 300).length) });
    if (lista.length >= 10) break;
  }
  return lista;
}

export async function lerPlano(admin: SupabaseClient, mes: string): Promise<DadosDoPlano> {
  const inicio = `${mes}-01`;
  const hoje = hojeEmSaoPaulo();
  const precoDe = hoje > inicio ? hoje : inicio;
  const [pecasR, pendR, produtos, refsR] = await Promise.all([
    admin.from("trafego_plano_pecas").select("*").eq("mes", inicio).neq("estado", "descartado").order("codigo"),
    admin.from("trafego_pendencias").select("*").eq("arquivada", false).order("grupo").order("ordem"),
    produtosDoPlano(admin, precoDe),
    admin.from("trafego_referencias").select("*").order("tipo").order("views", { ascending: false, nullsFirst: false }).order("no_ar_desde").limit(200),
  ]);
  const linhas = (pecasR.data ?? []) as LinhaPeca[];
  const pend = (pendR.data ?? []) as { id: string; grupo: string; titulo: string; detalhe: string | null; feita: boolean; feita_por: string | null; feita_em: string | null }[];
  const quem = await nomes(admin, [...linhas.map((l) => l.estado_por), ...pend.map((p) => p.feita_por)]);

  // Resultado no Meta: anúncios do mês cujo nome começa com o código da peça.
  const resultados = new Map<string, ResultadoDoAnuncio>();
  if (linhas.some((l) => ["no_ar", "vencedor", "pausado"].includes(l.estado))) {
    const { data } = await admin
      .from("anuncios_itens")
      .select("item_id, nome, gasto, compras, valor, cliques")
      .eq("plataforma", "meta")
      .eq("nivel", "anuncio")
      .gte("dia", inicio)
      .ilike("nome", `${linhas[0]?.codigo.slice(0, 3) ?? "XXX"}%`)
      .limit(5000);
    type A = { item_id: string; nome: string; gasto: number | null; compras: number | null; valor: number | null; cliques: number | null };
    for (const l of linhas) {
      const doCodigo = ((data ?? []) as A[]).filter((a) => casaComOCodigo(a.nome ?? "", l.codigo));
      if (!doCodigo.length) continue;
      resultados.set(l.id, {
        gasto: doCodigo.reduce((s, a) => s + Number(a.gasto ?? 0), 0),
        compras: doCodigo.reduce((s, a) => s + Number(a.compras ?? 0), 0),
        valor: doCodigo.reduce((s, a) => s + Number(a.valor ?? 0), 0),
        cliques: doCodigo.reduce((s, a) => s + Number(a.cliques ?? 0), 0),
        anuncios: new Set(doCodigo.map((a) => a.item_id)).size,
      });
    }
  }

  type LinhaRef = {
    id: string; tipo: string; origem: string; url: string; titulo: string; autor: string | null; gancho: string | null; formato: string | null; angulo: string | null;
    views: number | null; no_ar_desde: string | null; comentarios_lidos: number | null; comentarios_compra: number | null; exemplos: string[] | null; notas: string | null;
  };
  const referencias: Referencia[] = ((refsR.data ?? []) as LinhaRef[]).map((r) => ({
    id: r.id,
    tipo: r.tipo === "video" ? "video" : "anuncio",
    origem: r.origem,
    url: r.url,
    titulo: r.titulo,
    autor: r.autor ?? "",
    gancho: r.gancho ?? "",
    formato: r.formato,
    angulo: r.angulo,
    views: r.views == null ? null : Number(r.views),
    noArDesde: r.no_ar_desde,
    comentariosLidos: r.comentarios_lidos,
    comentariosCompra: r.comentarios_compra,
    exemplos: r.exemplos ?? [],
    notas: r.notas ?? "",
  }));

  return {
    mes,
    referencias,
    precoDe,
    produtos,
    pecas: linhas
      .filter((l) => ehFormato(l.formato) && ehAngulo(l.angulo) && ehEstado(l.estado))
      .map((l) => ({
        id: l.id,
        codigo: l.codigo,
        formato: l.formato as FormatoId,
        angulo: l.angulo as AnguloId,
        persona: l.persona as Persona,
        produtoTrayId: l.produto_tray_id,
        produtoNome: l.produto_nome ?? "",
        gancho: l.gancho,
        roteiro: l.roteiro ?? [],
        texto: l.texto ?? "",
        semana: l.semana,
        ondeRoda: (["vendas", "remarketing", "teste"].includes(l.onde_roda) ? l.onde_roda : "vendas") as PecaSalva["ondeRoda"],
        estado: l.estado as EstadoDaPeca,
        notas: l.notas ?? "",
        estadoEm: l.estado_em,
        estadoPor: l.estado_por ? quem.get(l.estado_por) ?? null : null,
        resultado: resultados.get(l.id) ?? null,
      })),
    pendencias: pend.map((p) => ({
      id: p.id,
      grupo: p.grupo,
      titulo: p.titulo,
      detalhe: p.detalhe ?? "",
      feita: p.feita,
      feitaPor: p.feita_por ? quem.get(p.feita_por) ?? null : null,
      feitaEm: p.feita_em,
    })),
  };
}

const temTravessao = (s: string) => /[—–]/.test(s);

/**
 * Grava as peças sugeridas. O código não se repete: peça com código que já
 * existe no banco é pulada (salvar o mesmo plano duas vezes não duplica).
 */
export async function salvarPecas(admin: SupabaseClient, quem: string, mes: string, pecas: PecaSugerida[]): Promise<Resultado<{ gravadas: number; puladas: number }>> {
  if (!mesValido(mes)) return falha("Mês inválido.");
  if (!Array.isArray(pecas) || !pecas.length) return falha("Nenhuma peça para salvar.");
  if (pecas.length > 60) return falha("No máximo 60 peças por vez.");
  for (const p of pecas) {
    if (!ehFormato(p.formato) || !ehAngulo(p.angulo)) return falha("Peça com formato ou ângulo desconhecido.");
    if (!/^[A-Z]{3}[0-9]{2,3}-[A-Z0-9]{2,4}-[A-Z0-9]{2,4}$/.test(p.codigo)) return falha(`Código inválido: ${p.codigo}`);
    if (temTravessao(p.gancho + p.texto + p.roteiro.join(""))) return falha("Tire o travessão do texto antes de salvar.");
  }
  const { data: existentes } = await admin.from("trafego_plano_pecas").select("codigo").in("codigo", pecas.map((p) => p.codigo));
  const ja = new Set((existentes ?? []).map((e: { codigo: string }) => e.codigo));
  const novas = pecas.filter((p) => !ja.has(p.codigo));
  if (novas.length) {
    const { error } = await admin.from("trafego_plano_pecas").insert(
      novas.map((p) => ({
        codigo: p.codigo,
        mes: `${mes}-01`,
        formato: p.formato,
        angulo: p.angulo,
        persona: p.persona,
        produto_tray_id: p.produtoTrayId,
        produto_nome: p.produtoNome.slice(0, 160) || null,
        gancho: p.gancho.slice(0, 300),
        roteiro: p.roteiro.slice(0, 12).map((r) => r.slice(0, 400)),
        texto: p.texto.slice(0, 1000) || null,
        semana: Math.min(5, Math.max(1, Math.round(p.semana))),
        onde_roda: p.ondeRoda,
        criada_por: quem,
        estado_por: quem,
      })),
    );
    if (error) return falha("Não deu para salvar as peças. Tente de novo.");
  }
  return { ok: true, gravadas: novas.length, puladas: pecas.length - novas.length };
}

/** O próximo número livre do mês, para salvar um plano novo sem bater código com o anterior. */
export async function proximoNumeroDoMes(admin: SupabaseClient, mes: string): Promise<number> {
  const { data } = await admin.from("trafego_plano_pecas").select("codigo").eq("mes", `${mes}-01`);
  const nums = ((data ?? []) as { codigo: string }[]).map((d) => Number(d.codigo.slice(3).split("-")[0])).filter(Number.isFinite);
  return nums.length ? Math.max(...nums) + 1 : 1;
}

export async function mudarEstadoDaPeca(admin: SupabaseClient, quem: string, id: string, estado: string): Promise<Resultado> {
  if (!ehEstado(estado)) return falha("Estado inválido.");
  const { error, count } = await admin
    .from("trafego_plano_pecas")
    .update({ estado, estado_por: quem, estado_em: new Date().toISOString() }, { count: "exact" })
    .eq("id", id);
  if (error || !count) return falha("Não achei essa peça.");
  return { ok: true };
}

export async function editarPeca(admin: SupabaseClient, id: string, dados: { gancho?: string; notas?: string }): Promise<Resultado> {
  const mud: Record<string, string | null> = {};
  if (typeof dados.gancho === "string") {
    const g = dados.gancho.trim();
    if (g.length < 2 || g.length > 300) return falha("O gancho precisa ter de 2 a 300 letras.");
    if (temTravessao(g)) return falha("Tire o travessão.");
    mud.gancho = g;
  }
  if (typeof dados.notas === "string") {
    if (dados.notas.length > 2000) return falha("Nota longa demais.");
    if (temTravessao(dados.notas)) return falha("Tire o travessão.");
    mud.notas = dados.notas.trim() || null;
  }
  if (!Object.keys(mud).length) return { ok: true };
  const { error, count } = await admin.from("trafego_plano_pecas").update(mud, { count: "exact" }).eq("id", id);
  if (error || !count) return falha("Não achei essa peça.");
  return { ok: true };
}

export async function marcarPendencia(admin: SupabaseClient, quem: string, id: string, feita: boolean): Promise<Resultado> {
  const { error, count } = await admin
    .from("trafego_pendencias")
    .update({ feita, feita_por: feita ? quem : null, feita_em: feita ? new Date().toISOString() : null }, { count: "exact" })
    .eq("id", id);
  if (error || !count) return falha("Não achei essa pendência.");
  return { ok: true };
}

export async function criarPendencia(admin: SupabaseClient, quem: string, grupo: string, titulo: string): Promise<Resultado> {
  const g = grupo.trim();
  const t = titulo.trim();
  if (g.length < 2 || g.length > 60) return falha("Escolha o grupo.");
  if (t.length < 3 || t.length > 200) return falha("Escreva a pendência em até 200 letras.");
  if (temTravessao(t)) return falha("Tire o travessão.");
  const { error } = await admin.from("trafego_pendencias").insert({ grupo: g, titulo: t, ordem: 1000, criada_por: quem });
  if (error) return falha("Não deu para salvar.");
  return { ok: true };
}

export async function arquivarPendencia(admin: SupabaseClient, id: string): Promise<Resultado> {
  const { error, count } = await admin.from("trafego_pendencias").update({ arquivada: true }, { count: "exact" }).eq("id", id);
  if (error || !count) return falha("Não achei essa pendência.");
  return { ok: true };
}
