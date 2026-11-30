import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { ItemDoCatalogo } from "@/lib/catalogo/fotos";
import type { CravacaoLida } from "./calculo";
import {
  calcularMargem,
  chaveDaFamilia,
  custoDoProduto,
  materialPeloNome,
  type CustoGravado,
  type Familia,
  type Margem,
  type Material,
  type OrigemDoParametro,
  type Parametros,
  type MotivoDaFalta,
  type OrigemDoCusto,
  type TaxasDoGateway,
  lerRegras,
  parametrosComMedias,
  taxaEfetiva,
  avaliarCatalogo,
  type AvaliacaoDoCatalogo,
  type PedrasLidas,
  type ProdutoParaAvaliar,
} from "./calculo";
import type { ImportacaoDeCustos } from "./planilha-do-dono";
import { lerCustoDeFabrica } from "@/lib/custos/dados";
import type { CustoDeFabrica } from "@/lib/custos/fabrica";
import { hojeEmSaoPaulo } from "@/lib/vendas/periodo";

/**
 * Custo e margem no banco. Tudo aqui é custo da empresa: as tabelas só abrem
 * para administrador (0049), então quem chama com o cliente da sessão de um
 * editor recebe vazio. A tela de campanhas, que o editor também usa, calcula
 * com o cliente de serviço e devolve SÓ se o item passa do limite, nunca o
 * custo nem a margem.
 */

export class ErroDeMargem extends Error {}

const PAGINA = 1000;
const num = (v: unknown) => (v === null || v === undefined || v === "" ? null : Number(v));

// ------------------------------------------------------------------ parâmetros

export async function lerParametros(db: SupabaseClient): Promise<Parametros> {
  const { data } = await db
    .from("custo_parametros")
    .select(
      "cotacao_18k, cotacao_10k, cotacao_prata, prata_gramas_por_mm, prata_resto, taxa, imposto, frete, embalagem, margem_minima, margem_ideal, anuncio_meta, " +
        "taxa_cartao, taxa_pix, taxa_antecipacao_mes, fracao_antecipada, prazo_medio_meses, proporcao_cartao, tarifa_fixa, regras_custo",
    )
    .maybeSingle();
  const d = (data ?? {}) as Record<string, unknown>;
  const gateway: TaxasDoGateway = {
    cartao: num(d.taxa_cartao),
    pix: num(d.taxa_pix),
    antecipacaoAoMes: num(d.taxa_antecipacao_mes),
    fracaoAntecipada: num(d.fracao_antecipada),
    prazoMeses: num(d.prazo_medio_meses),
    proporcaoCartao: num(d.proporcao_cartao),
  };
  return {
    cotacao18k: num(d.cotacao_18k),
    cotacao10k: num(d.cotacao_10k),
    cotacaoPrata: num(d.cotacao_prata),
    prataGramasPorMm: num(d.prata_gramas_por_mm),
    prataResto: num(d.prata_resto),
    regras: lerRegras(d.regras_custo),
    // Com alguma parte do gateway preenchida, a taxa sai delas; senão vale a única.
    taxa: taxaEfetiva(gateway) ?? num(d.taxa),
    gateway,
    tarifaFixa: num(d.tarifa_fixa),
    imposto: num(d.imposto),
    frete: num(d.frete),
    embalagem: num(d.embalagem),
    margemMinima: num(d.margem_minima),
    margemIdeal: num(d.margem_ideal),
    anuncioMeta: num(d.anuncio_meta),
  };
}

export type ParametrosEfetivos = {
  /** Como estão gravados: é o que o formulário mostra e edita. */
  parametros: Parametros;
  /** O que a conta usa: o gravado, e onde está vazio a média da lista de Custos. */
  efetivos: Parametros;
  origens: Record<"imposto" | "frete" | "embalagem" | "taxa", OrigemDoParametro>;
  /** Os valores que a lista de Custos daria, para a tela dizer "vazio: a lista dá tanto". `taxa` é a medida na Appmax (cartão 103). */
  daLista: { imposto: number | null; frete: number | null; embalagem: number | null; anuncio: number | null; taxa?: { fracao: number; pedidos: number } | null };
  /** O custo de fábrica por peça que entrou na conta (cartão 93), com de onde veio. Nulo se a leitura falhou. */
  fabrica: CustoDeFabrica | null;
};

/**
 * Os parâmetros com a média da lista de Custos nos vazios (cartão 81). As médias
 * vêm da conta do período guardada por alguns minutos; se ela falhar, a conta
 * segue só com o que está gravado, e nunca derruba a tela que a chamou.
 * O import é feito na hora para não fechar um ciclo com a leitura de vendas.
 */
export async function lerParametrosEfetivos(db: SupabaseClient): Promise<ParametrosEfetivos> {
  const [parametros, fabrica] = await Promise.all([lerParametros(db), lerCustoDeFabrica(db, hojeEmSaoPaulo()).catch(() => null)]);
  let daLista: ParametrosEfetivos["daLista"] = { imposto: null, frete: null, embalagem: null, anuncio: null, taxa: null };
  try {
    const { mediasDeHoje } = await import("@/lib/vendas/sobra");
    const { medias } = await mediasDeHoje();
    daLista = {
      imposto: medias.imposto?.fracao ?? null,
      frete: medias.frete?.liquidoPorVenda ?? null,
      embalagem: medias.embalagem?.porVenda ?? null,
      // A parte do faturamento que foi para anúncio: entra na margem como custo da venda.
      anuncio: medias.anuncio && medias.faturamentoTotal > 0 ? medias.anuncio.gasto / medias.faturamentoTotal : null,
      taxa: medias.taxa ? { fracao: medias.taxa.fracao, pedidos: medias.taxa.pedidos } : null,
    };
  } catch (e) {
    console.error("[margem] médias da lista de Custos:", e instanceof Error ? e.message : e);
  }
  const { efetivos, origens } = parametrosComMedias(parametros, { ...daLista, taxaMedida: daLista.taxa ?? null, fabricaPorPeca: fabrica?.porPeca ?? null });
  return { parametros, efetivos, origens, daLista, fabrica };
}

const COLUNA: Record<Exclude<keyof Parametros, "gateway" | "regras" | "anuncio" | "anuncioMedido" | "fabricaPorPeca">, string> = {
  cotacao18k: "cotacao_18k",
  cotacao10k: "cotacao_10k",
  cotacaoPrata: "cotacao_prata",
  prataGramasPorMm: "prata_gramas_por_mm",
  prataResto: "prata_resto",
  taxa: "taxa",
  tarifaFixa: "tarifa_fixa",
  imposto: "imposto",
  frete: "frete",
  embalagem: "embalagem",
  margemMinima: "margem_minima",
  margemIdeal: "margem_ideal",
  anuncioMeta: "anuncio_meta",
};

const COLUNA_DO_GATEWAY: Record<keyof TaxasDoGateway, string> = {
  cartao: "taxa_cartao",
  pix: "taxa_pix",
  antecipacaoAoMes: "taxa_antecipacao_mes",
  fracaoAntecipada: "fracao_antecipada",
  prazoMeses: "prazo_medio_meses",
  proporcaoCartao: "proporcao_cartao",
};

export async function salvarParametros(db: SupabaseClient, p: Partial<Parametros>, quem: string) {
  const linha: Record<string, unknown> = { atualizado_por: quem, atualizado_em: new Date().toISOString() };
  for (const [k, v] of Object.entries(p) as [keyof Parametros, unknown][]) {
    // O anúncio não se grava: é sempre o medido no período.
    if (v === undefined || k === "anuncio" || k === "anuncioMedido" || k === "fabricaPorPeca") continue;
    if (k === "regras") {
      // Grava o objeto inteiro, já limpo: o que não for número válido fica vazio.
      linha.regras_custo = lerRegras(v);
    } else if (k === "gateway") {
      for (const [parte, valor] of Object.entries(v as Partial<TaxasDoGateway>) as [keyof TaxasDoGateway, number | null | undefined][]) {
        if (valor !== undefined) linha[COLUNA_DO_GATEWAY[parte]] = valor;
      }
    } else {
      linha[COLUNA[k]] = v;
    }
  }
  const { error } = await db.from("custo_parametros").update(linha).eq("id", true);
  if (error) throw new ErroDeMargem(`Não deu para salvar os parâmetros: ${error.message}`);
}

// ------------------------------------------------------------------ famílias

export type FamiliaComProdutos = Familia & { produtos: number };

export async function lerFamilias(db: SupabaseClient): Promise<FamiliaComProdutos[]> {
  const [{ data: familias }, { data: ligados }] = await Promise.all([
    db.from("custo_familias").select("codigo, material, tipo, largura, perfil, gramas, aros_referencia, resto").order("codigo"),
    db.from("produto_custos").select("familia").not("familia", "is", null),
  ]);
  const conta = new Map<string, number>();
  for (const l of ligados ?? []) conta.set(l.familia, (conta.get(l.familia) ?? 0) + 1);
  return (familias ?? []).map((f) => ({
    codigo: f.codigo,
    material: f.material as Material,
    tipo: f.tipo,
    largura: f.largura,
    perfil: f.perfil,
    gramas: num(f.gramas),
    arosReferencia: f.aros_referencia,
    resto: num(f.resto),
    produtos: conta.get(f.codigo) ?? 0,
  }));
}

export async function salvarFamilia(
  db: SupabaseClient,
  codigo: string,
  v: { gramas: number | null; arosReferencia: string | null; resto: number | null },
  quem: string,
) {
  if (v.gramas !== null && !(v.gramas > 0)) throw new ErroDeMargem("Gramas precisa ser maior que zero.");
  if (v.resto !== null && v.resto < 0) throw new ErroDeMargem("O resto da peça não pode ser negativo.");
  const { error } = await db
    .from("custo_familias")
    .update({
      gramas: v.gramas,
      aros_referencia: v.arosReferencia?.trim().slice(0, 60) || null,
      resto: v.resto,
      atualizado_por: quem,
      atualizado_em: new Date().toISOString(),
    })
    .eq("codigo", codigo);
  if (error) throw new ErroDeMargem(error.message);
}

// ------------------------------------------------------------------ custo por produto

type LinhaDeCusto = {
  product_id: string;
  material: Material | null;
  familia: string | null;
  gramas: number | null;
  resto: number | null;
  custo_fixo: number | null;
};

async function linhasDeCusto(db: SupabaseClient): Promise<LinhaDeCusto[]> {
  const todas: LinhaDeCusto[] = [];
  for (let de = 0; ; de += PAGINA) {
    const { data, error } = await db
      .from("produto_custos")
      .select("product_id, material, familia, gramas, resto, custo_fixo")
      .order("product_id")
      .range(de, de + PAGINA - 1);
    if (error) throw new ErroDeMargem(`Não deu para ler os custos: ${error.message}`);
    todas.push(...((data ?? []) as LinhaDeCusto[]));
    if ((data ?? []).length < PAGINA) break;
  }
  return todas;
}

const gravado = (l: LinhaDeCusto): CustoGravado => ({
  material: l.material,
  familia: l.familia,
  gramas: num(l.gramas),
  resto: num(l.resto),
  custoFixo: num(l.custo_fixo),
});

export type CustoDoItem = {
  gravado: CustoGravado | null;
  /** O material que vale: o gravado ou, sem linha, o que o nome diz (prata 950). */
  material: Material | null;
  custo: number | null;
  detalhe: string | null;
  /** Só o metal, quando o custo tem metal (cartão 134). */
  metal: number | null;
  falta: string | null;
  /** De onde veio o custo (fixo, gravado ou regras); nulo sem custo. */
  origem: OrigemDoCusto | null;
  /** Por que ficou sem custo; nulo com custo. */
  motivo: MotivoDaFalta | null;
  margem: Margem | null;
};

/** O mínimo de um item do catálogo para a margem; com `trayId`, a conta usa as pedras da descrição. */
export type ItemParaMargem = Pick<ItemDoCatalogo, "id" | "nome" | "preco" | "precoAntes"> & { trayId?: string };

/**
 * O que a descrição de cada produto diz das pedras, por código da Tray (só os que dizem algo). Falha vira mapa vazio.
 * Lê com a chave de serviço: `catalogo_detalhes` não abre para a sessão, e com ela o mapa voltava vazio e a
 * Margem perdia as pedras da descrição (visto em 30/11 na Charmy, de volta completa). Quem chama já conferiu o acesso.
 */
export async function lerPedrasDaDescricao(_db?: SupabaseClient): Promise<Map<string, PedrasLidas>> {
  const { data, error } = await createAdminClient().from("catalogo_detalhes").select("tray_id, pedras_lidas").not("pedras_lidas", "is", null).limit(5000);
  if (error) {
    console.error("[margem] pedras da descrição:", error.message);
    return new Map();
  }
  return new Map((data ?? []).map((d) => [String(d.tray_id), d.pedras_lidas as PedrasLidas]));
}

/** A leitura da cravação de cada peça (cartão 135), por código da Tray. Chave de serviço, como as pedras. Falha vira mapa vazio. */
export async function lerCravacoes(): Promise<Map<string, CravacaoLida>> {
  const { data, error } = await createAdminClient()
    .from("produto_cravacao")
    .select("tray_id, pedras_pequenas, pedras_grandes, gravacao_laser, gravacao_manual, torcida, confirmado_em")
    .limit(5000);
  if (error) {
    console.error("[margem] cravação:", error.message);
    return new Map();
  }
  return new Map(
    (data ?? []).map((d) => [
      String(d.tray_id),
      {
        pequenas: Number(d.pedras_pequenas) || 0,
        grandes: Number(d.pedras_grandes) || 0,
        laser: Number(d.gravacao_laser) || 0,
        manual: Number(d.gravacao_manual) || 0,
        torcida: d.torcida === true,
        confirmada: Boolean(d.confirmado_em),
      },
    ]),
  );
}

/**
 * A margem de cada produto da lista, na base do preço cheio, com a promoção
 * de hoje ao lado. É o que a lista de Produtos mostra para o administrador.
 */
export async function margensDoCatalogo(
  db: SupabaseClient,
  // Aceita a lista ainda a caminho: quem chama pode pedir o catálogo e os
  // custos ao mesmo tempo, em vez de esperar um para começar o outro.
  itensOuPromessa: ItemParaMargem[] | Promise<ItemParaMargem[]>,
): Promise<{ parametros: Parametros; efetivos: Parametros; origens: ParametrosEfetivos["origens"]; daLista: ParametrosEfetivos["daLista"]; porProduto: Record<string, CustoDoItem> }> {
  const [{ parametros, efetivos, origens, daLista }, familias, linhas, itens, pedras, cravacoes] = await Promise.all([
    lerParametrosEfetivos(db),
    lerFamilias(db),
    linhasDeCusto(db),
    itensOuPromessa,
    lerPedrasDaDescricao(db),
    lerCravacoes(),
  ]);
  const mapaFamilias = new Map(familias.map((f) => [f.codigo, f]));
  const porId = new Map(linhas.map((l) => [l.product_id, gravado(l)]));
  const porProduto: Record<string, CustoDoItem> = {};
  for (const p of itens) {
    const g = porId.get(p.id) ?? null;
    const c = custoDoProduto(g, mapaFamilias, efetivos, p.nome, p.trayId ? (pedras.get(p.trayId) ?? null) : null, null, p.trayId ? (cravacoes.get(p.trayId) ?? null) : null);
    const cheio = p.precoAntes ?? p.preco;
    const hoje = p.precoAntes ? p.preco : null;
    porProduto[p.id] = {
      gravado: g,
      material: g?.material ?? materialPeloNome(p.nome),
      custo: c.valor,
      detalhe: c.detalhe,
      metal: c.valor !== null ? (c.metal ?? null) : null,
      falta: c.falta,
      origem: c.valor !== null ? (c.origem ?? "gravado") : null,
      motivo: c.valor === null ? (c.motivo ?? "sem_material") : null,
      margem: c.valor !== null && cheio ? calcularMargem(cheio, hoje, c.valor, efetivos) : null,
    };
  }
  return { parametros, efetivos, origens, daLista, porProduto };
}

/** Custo fixo e faturamento dos últimos 30 dias, das médias da tela de Custos, para o ponto de equilíbrio. Se falharem, vêm vazios e o veredito sai igual. */
export async function periodoDoVeredito(): Promise<{ faturamento: number | null; fixo: number | null }> {
  try {
    const { mediasDeHoje } = await import("@/lib/vendas/sobra");
    const { medias } = await mediasDeHoje();
    return { faturamento: medias.faturamentoTotal || null, fixo: medias.fixo?.noPeriodo ?? null };
  } catch (e) {
    console.error("[margem] médias para o veredito de preço:", e instanceof Error ? e.message : e);
    return { faturamento: null, fixo: null };
  }
}

/** Os itens do catálogo no formato do veredito, com o custo que a Margem já calculou. */
export function produtosParaAvaliar(itens: ItemDoCatalogo[], porProduto: Record<string, CustoDoItem>): ProdutoParaAvaliar[] {
  return itens.map((p) => {
    const c = porProduto[p.id];
    return {
      id: p.id,
      codigo: p.trayId,
      nome: p.nome,
      categoria: p.categoria,
      precoCheio: p.precoAntes ?? p.preco,
      precoHoje: p.preco,
      custo: c?.custo ?? null,
      falta: c?.falta ?? null,
      vendidos: p.vendidos,
      material: c?.material ?? null,
      metal: c?.metal ?? null,
      foto: p.miniatura ?? p.imagem,
      modelo: p.modelo ?? null,
      url: p.url,
    };
  });
}

/**
 * O veredito de preço de cada produto (cartão 85), com o mesmo custo e os
 * mesmos parâmetros da lista de Produtos.
 */
export async function precosDoCatalogo(db: SupabaseClient, itens: ItemDoCatalogo[]): Promise<AvaliacaoDoCatalogo & { efetivos: Parametros }> {
  const [{ efetivos, porProduto }, periodo] = await Promise.all([margensDoCatalogo(db, itens), periodoDoVeredito()]);
  return { ...avaliarCatalogo(produtosParaAvaliar(itens, porProduto), efetivos, periodo), efetivos };
}

/** Grava o custo de um produto pelo painel. Campo ausente não muda; nulo apaga. */
export async function salvarCustoDoProduto(
  db: SupabaseClient,
  productId: string,
  patch: { gramas?: number | null; resto?: number | null; custoFixo?: number | null },
  quem: string,
) {
  for (const [k, v] of Object.entries(patch)) {
    if (v !== null && v !== undefined && (!Number.isFinite(v) || v < 0 || (k === "gramas" && v === 0))) {
      throw new ErroDeMargem("Valor inválido.");
    }
  }
  const { data: atual } = await db.from("produto_custos").select("product_id").eq("product_id", productId).maybeSingle();
  const agora = new Date().toISOString();
  const linha: Record<string, unknown> = { atualizado_por: quem, atualizado_em: agora };
  if (patch.gramas !== undefined) linha.gramas = patch.gramas;
  if (patch.resto !== undefined) linha.resto = patch.resto;
  if (patch.custoFixo !== undefined) linha.custo_fixo = patch.custoFixo;

  if (atual) {
    const { error } = await db.from("produto_custos").update(linha).eq("product_id", productId);
    if (error) throw new ErroDeMargem(error.message);
    return;
  }
  // Linha nova: material e família saem do nome, como na planilha.
  const { data: produto } = await db.from("products").select("name").eq("id", productId).maybeSingle();
  if (!produto) throw new ErroDeMargem("Produto não encontrado.");
  const chave = patch.custoFixo === undefined ? chaveDaFamilia(produto.name) : null;
  let familia: string | null = null;
  if (chave) {
    const { data: f } = await db
      .from("custo_familias")
      .select("codigo")
      .match(chave)
      .maybeSingle();
    familia = f?.codigo ?? null;
  }
  const { error } = await db.from("produto_custos").insert({
    product_id: productId,
    material: patch.custoFixo === undefined ? materialPeloNome(produto.name) : null,
    familia,
    ...linha,
  });
  if (error) throw new ErroDeMargem(error.message);
}

// ------------------------------------------------------------------ importação

export type ResultadoDaImportacao = {
  parametros: number;
  familias: number;
  ouro: number;
  fixos: number;
  naoAchados: string[];
};

/**
 * Leva para o banco o que o dono digitou na planilha. Só o que veio
 * preenchido muda: célula vazia nunca apaga custo que já estava no painel.
 */
export async function importarCustos(db: SupabaseClient, d: ImportacaoDeCustos, quem: string): Promise<ResultadoDaImportacao> {
  const agora = new Date().toISOString();

  if (Object.keys(d.parametros).length) await salvarParametros(db, d.parametros, quem);

  // Famílias: só atualiza as que existem (os códigos vêm da planilha gerada).
  let familias = 0;
  for (const f of d.familias) {
    const linha: Record<string, unknown> = { atualizado_por: quem, atualizado_em: agora };
    if (f.gramas !== null) linha.gramas = f.gramas;
    if (f.resto !== null) linha.resto = f.resto;
    if (f.arosReferencia !== null) linha.aros_referencia = f.arosReferencia;
    const { data, error } = await db.from("custo_familias").update(linha).eq("codigo", f.codigo).select("codigo");
    if (error) throw new ErroDeMargem(`Família ${f.codigo}: ${error.message}`);
    familias += data?.length ?? 0;
  }

  // Produtos: código da Tray para id do portal.
  const codigos = Array.from(new Set([...d.ouro.map((o) => o.trayId), ...d.fixos.map((x) => x.trayId)]));
  const idPorCodigo = new Map<string, { id: string; name: string }>();
  for (let i = 0; i < codigos.length; i += 300) {
    const { data } = await db.from("products").select("id, tray_id, name").in("tray_id", codigos.slice(i, i + 300));
    for (const p of data ?? []) idPorCodigo.set(p.tray_id, { id: p.id, name: p.name });
  }
  const naoAchados = codigos.filter((c) => !idPorCodigo.has(c));

  const existentes = new Map((await linhasDeCusto(db)).map((l) => [l.product_id, l]));
  const linhas = new Map<string, LinhaDeCusto & { atualizado_por: string; atualizado_em: string }>();
  const base = (id: string, nome: string) =>
    linhas.get(id) ??
    ({
      ...(existentes.get(id) ?? { product_id: id, material: null, familia: null, gramas: null, resto: null, custo_fixo: null }),
      atualizado_por: quem,
      atualizado_em: agora,
      ...(existentes.has(id) ? {} : { material: materialPeloNome(nome) }),
    } as LinhaDeCusto & { atualizado_por: string; atualizado_em: string });

  let ouro = 0;
  for (const o of d.ouro) {
    const p = idPorCodigo.get(o.trayId);
    if (!p) continue;
    const l = base(p.id, p.name);
    if (o.gramas !== null) l.gramas = o.gramas;
    if (o.resto !== null) l.resto = o.resto;
    linhas.set(p.id, l);
    ouro++;
  }
  let fixos = 0;
  for (const x of d.fixos) {
    const p = idPorCodigo.get(x.trayId);
    if (!p) continue;
    const l = base(p.id, p.name);
    l.custo_fixo = x.custo;
    linhas.set(p.id, l);
    fixos++;
  }

  const lote = Array.from(linhas.values());
  for (let i = 0; i < lote.length; i += 300) {
    const { error } = await db.from("produto_custos").upsert(lote.slice(i, i + 300), { onConflict: "product_id" });
    if (error) throw new ErroDeMargem(`Não deu para gravar os custos: ${error.message}`);
  }

  return { parametros: Object.keys(d.parametros).length, familias, ouro, fixos, naoAchados };
}
