import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { hojeEmSaoPaulo, somarDias } from "../vendas/periodo";
import {
  ErroDaPlataforma, VERSAO_GRAPH, abrirGoogleAdsComEscrita, mensagemDoMeta, tokenDoMeta, type ErroDoMeta,
} from "./plataformas";
import {
  conferirAcao, conferirOrcamento, lerEstadoDoGoogle, lerEstadoDoMeta, linhasDoGoogle, pegou, retrato,
  type Acao, type EstadoDoItem, type Nivel, type Plataforma,
} from "./gerenciar-regras";

/**
 * O ÚNICO caminho por onde o painel muda anúncio no Meta e no Google Ads
 * (cartão 115). O desenho é o de `loja/alterar.ts`:
 *   1. lê o item na plataforma AGORA (a tabela do painel é lida de hora em hora);
 *   2. confere o pedido contra esse estado;
 *   3. manda só o que muda;
 *   4. lê de novo e confere se ficou como pedido;
 *   5. registra em `anuncios_alteracoes`, inclusive quando a plataforma
 *      recusou, e atualiza o "ligado" da tabela para a tela não mentir até a
 *      próxima leitura.
 *
 * Não existe mudança sem autor: rotina e conector não chamam isto.
 */

export type ItemPedido = {
  plataforma: Plataforma;
  nivel: Nivel;
  id: string;
  /** Nome que a tela já conhece, para o registro e para anúncio sem nome no Google. */
  nome?: string;
  campanhaId?: string | null;
  conjuntoId?: string | null;
};

export type Leitura = { estado: "ok"; item: EstadoDoItem } | { estado: "erro"; mensagem: string };

export type Resultado =
  | { estado: "ok"; antes: EstadoDoItem; depois: EstadoDoItem }
  | { estado: "nao_pegou"; antes: EstadoDoItem; depois: EstadoDoItem; mensagem: string }
  | { estado: "invalida"; mensagem: string }
  | { estado: "recusada" | "erro"; mensagem: string };

const soDigitos = (v: string | null | undefined): v is string => !!v && /^\d{1,30}$/.test(v);

// ------------------------------------------------------------------ META

const CAMPOS_DO_ORCAMENTO = "id,name,daily_budget,lifetime_budget";
const CAMPOS_DO_META: Record<Nivel, string> = {
  campanha: `id,name,status,effective_status,daily_budget,lifetime_budget`,
  conjunto: `id,name,status,effective_status,daily_budget,lifetime_budget,campaign{${CAMPOS_DO_ORCAMENTO}}`,
  anuncio: `id,name,status,effective_status,adset{${CAMPOS_DO_ORCAMENTO}},campaign{${CAMPOS_DO_ORCAMENTO}}`,
};

async function chamarMeta(token: string, id: string, metodo: "GET" | "POST", dados?: Record<string, string>): Promise<Record<string, unknown>> {
  const url = new URL(`https://graph.facebook.com/${VERSAO_GRAPH}/${id}`);
  if (metodo === "GET" && dados) for (const [k, v] of Object.entries(dados)) url.searchParams.set(k, v);
  const r = await fetch(url, {
    method: metodo,
    headers: { Authorization: `Bearer ${token}`, ...(metodo === "POST" ? { "content-type": "application/x-www-form-urlencoded" } : {}) },
    body: metodo === "POST" && dados ? new URLSearchParams(dados).toString() : undefined,
    cache: "no-store",
    signal: AbortSignal.timeout(25_000),
  });
  const corpo = (await r.json().catch(() => ({}))) as Record<string, unknown>;
  if (!r.ok || corpo.error) {
    const e = corpo as ErroDoMeta;
    let msg = mensagemDoMeta(e, r.status);
    if (metodo === "POST" && (e.error?.code === 200 || e.error?.code === 10 || e.error?.code === 3)) {
      msg = "O token do Meta não tem permissão de alterar campanha (ads_management). Gere outro com essa permissão e cole em Integrações.";
    }
    throw new ErroDaPlataforma(msg, r.status);
  }
  return corpo;
}

async function lerNoMeta(token: string, item: ItemPedido): Promise<EstadoDoItem> {
  const obj = await chamarMeta(token, item.id, "GET", { fields: CAMPOS_DO_META[item.nivel] });
  return lerEstadoDoMeta(item.nivel, obj, {
    conjunto: (obj.adset as Record<string, unknown> | undefined) ?? null,
    campanha: (obj.campaign as Record<string, unknown> | undefined) ?? null,
  });
}

async function mudarNoMeta(token: string, estado: EstadoDoItem, acao: Acao, valor?: number): Promise<void> {
  if (acao === "orcamento") {
    await chamarMeta(token, estado.orcamento!.alvo, "POST", { daily_budget: String(Math.round((valor ?? 0) * 100)) });
    return;
  }
  await chamarMeta(token, estado.id, "POST", { status: acao === "pausar" ? "PAUSED" : "ACTIVE" });
}

// ------------------------------------------------------------------ GOOGLE

type SessaoGoogle = Awaited<ReturnType<typeof abrirGoogleAdsComEscrita>>;

async function orcamentoDaCampanha(g: SessaoGoogle, campanhaId: string): Promise<Record<string, Record<string, unknown> | undefined> | null> {
  const linhas = linhasDoGoogle(
    await g.consultar(
      "SELECT campaign.id, campaign.status, campaign.serving_status, campaign_budget.resource_name, campaign_budget.amount_micros, " +
        `campaign_budget.explicitly_shared, campaign_budget.period FROM campaign WHERE campaign.id = ${campanhaId}`,
    ),
  );
  return linhas[0] ?? null;
}

async function lerNoGoogle(g: SessaoGoogle, item: ItemPedido): Promise<EstadoDoItem> {
  if (item.nivel === "campanha") {
    const linha = linhasDoGoogle(
      await g.consultar(
        "SELECT campaign.id, campaign.name, campaign.status, campaign.serving_status, campaign.resource_name, campaign_budget.resource_name, " +
          `campaign_budget.amount_micros, campaign_budget.explicitly_shared, campaign_budget.period FROM campaign WHERE campaign.id = ${item.id}`,
      ),
    )[0];
    if (!linha) throw new Error("O Google Ads não achou essa campanha.");
    return lerEstadoDoGoogle("campanha", "campaign", linha);
  }

  let chave: "adGroup" | "assetGroup" | "adGroupAd";
  let linha: Record<string, Record<string, unknown> | undefined> | undefined;
  if (item.nivel === "conjunto") {
    chave = "adGroup";
    linha = linhasDoGoogle(
      await g.consultar(`SELECT ad_group.id, ad_group.name, ad_group.status, ad_group.resource_name, campaign.id FROM ad_group WHERE ad_group.id = ${item.id}`),
    )[0];
    if (!linha) {
      // Performance Max: o "conjunto" é um grupo de recursos.
      chave = "assetGroup";
      linha = linhasDoGoogle(
        await g.consultar(
          `SELECT asset_group.id, asset_group.name, asset_group.status, asset_group.resource_name, campaign.id FROM asset_group WHERE asset_group.id = ${item.id}`,
        ),
      )[0];
    }
  } else {
    chave = "adGroupAd";
    const doGrupo = soDigitos(item.conjuntoId) ? ` AND ad_group.id = ${item.conjuntoId}` : "";
    const linhas = linhasDoGoogle(
      await g.consultar(
        "SELECT ad_group_ad.ad.id, ad_group_ad.ad.name, ad_group_ad.status, ad_group_ad.resource_name, ad_group.id, campaign.id " +
          `FROM ad_group_ad WHERE ad_group_ad.ad.id = ${item.id}${doGrupo}`,
      ),
    );
    if (linhas.length > 1) throw new Error("Esse anúncio está em mais de um grupo. Mude pelo Google Ads.");
    linha = linhas[0];
  }
  if (!linha) throw new Error("O Google Ads não achou esse item.");

  const campanhaId = String(linha.campaign?.id ?? item.campanhaId ?? "");
  const daCampanha = soDigitos(campanhaId) ? await orcamentoDaCampanha(g, campanhaId) : null;
  const estado = lerEstadoDoGoogle(item.nivel, chave, {
    ...linha,
    campaign: { ...(linha.campaign ?? {}), ...(daCampanha?.campaign ?? {}) },
    campaignBudget: daCampanha?.campaignBudget,
  });
  if (!estado.nome && item.nome) estado.nome = item.nome;
  return estado;
}

const SERVICO_DO_GOOGLE: Record<string, string> = {
  campanha: "campaigns",
  conjunto: "adGroups",
  anuncio: "adGroupAds",
};

async function mudarNoGoogle(g: SessaoGoogle, estado: EstadoDoItem, acao: Acao, valor?: number): Promise<void> {
  if (acao === "orcamento") {
    await g.mutar("campaignBudgets", [
      { update: { resourceName: estado.orcamento!.alvo, amountMicros: String(Math.round((valor ?? 0) * 1_000_000)) }, updateMask: "amount_micros" },
    ]);
    return;
  }
  const servico = estado.nivel === "conjunto" && estado.recurso.includes("/assetGroups/") ? "assetGroups" : SERVICO_DO_GOOGLE[estado.nivel];
  await g.mutar(servico, [{ update: { resourceName: estado.recurso, status: acao === "pausar" ? "PAUSED" : "ENABLED" }, updateMask: "status" }]);
}

// ------------------------------------------------------------------ PORTAS

type Sessao = { ler: (i: ItemPedido) => Promise<EstadoDoItem>; mudar: (e: EstadoDoItem, a: Acao, v?: number) => Promise<void> };

async function abrir(admin: SupabaseClient, plataforma: Plataforma): Promise<Sessao> {
  if (plataforma === "meta") {
    const token = await tokenDoMeta(admin);
    if (!token) throw new Error("Falta o token do Meta em Integrações.");
    return { ler: (i) => lerNoMeta(token, i), mudar: (e, a, v) => mudarNoMeta(token, e, a, v) };
  }
  const g = await abrirGoogleAdsComEscrita();
  return { ler: (i) => lerNoGoogle(g, i), mudar: (e, a, v) => mudarNoGoogle(g, e, a, v) };
}

function itemValido(item: ItemPedido): string | null {
  if (item.plataforma !== "meta" && item.plataforma !== "google") return "Plataforma desconhecida.";
  if (!["campanha", "conjunto", "anuncio"].includes(item.nivel)) return "Nível desconhecido.";
  if (!soDigitos(item.id)) return "Item sem número.";
  return null;
}

const texto = (e: unknown) => (e instanceof Error ? e.message : String(e)).slice(0, 600);

/** O estado do item na plataforma agora, para a gaveta. Cliente de serviço. */
export async function lerItemNaPlataforma(admin: SupabaseClient, item: ItemPedido): Promise<Leitura> {
  const invalido = itemValido(item);
  if (invalido) return { estado: "erro", mensagem: invalido };
  try {
    const s = await abrir(admin, item.plataforma);
    const lido = await s.ler(item);
    if (!lido.nome && item.nome) lido.nome = item.nome;
    return { estado: "ok", item: lido };
  } catch (e) {
    return { estado: "erro", mensagem: texto(e) };
  }
}

export type Quem = { id: string; nome: string };

/**
 * Faz a mudança. `admin` é o cliente de serviço (lê o token e grava o
 * registro); `quem` é a pessoa logada, que já conferiu na tela.
 */
export async function aplicarMudanca(admin: SupabaseClient, quem: Quem, item: ItemPedido, acao: Acao, valor?: number): Promise<Resultado> {
  const invalido = itemValido(item);
  if (invalido) return { estado: "invalida", mensagem: invalido };
  if (!["pausar", "ligar", "orcamento"].includes(acao)) return { estado: "invalida", mensagem: "Ação desconhecida." };

  const registrar = (
    resultado: "ok" | "nao_pegou" | "recusada" | "erro",
    antes: EstadoDoItem | null,
    depois: EstadoDoItem | null,
    mensagem: string | null,
  ) =>
    admin.from("anuncios_alteracoes").insert({
      feita_por: quem.id,
      autor_nome: quem.nome.slice(0, 120),
      plataforma: item.plataforma,
      nivel: item.nivel,
      item_id: item.id,
      item_nome: (antes?.nome || item.nome || "").slice(0, 300) || null,
      campanha_id: soDigitos(item.campanhaId) ? item.campanhaId : null,
      acao,
      antes: antes ? retrato(antes) : {},
      pedido: acao === "orcamento" ? { orcamento_dia: valor } : { status: acao === "pausar" ? "pausado" : "ligado" },
      depois: depois ? retrato(depois) : {},
      resultado,
      mensagem: mensagem?.slice(0, 600) ?? null,
    });

  let sessao: Sessao;
  let antes: EstadoDoItem;
  try {
    sessao = await abrir(admin, item.plataforma);
    antes = await sessao.ler(item);
    if (!antes.nome && item.nome) antes.nome = item.nome;
  } catch (e) {
    await registrar("erro", null, null, texto(e));
    return { estado: "erro", mensagem: texto(e) };
  }

  let valorFinal = valor;
  if (acao === "orcamento") {
    const c = conferirOrcamento(item.plataforma, antes.orcamento, Number(valor));
    if (!c.ok) return { estado: "invalida", mensagem: c.erro };
    valorFinal = c.valor;
  } else {
    const problema = conferirAcao(acao, antes);
    if (problema) return { estado: "invalida", mensagem: problema };
  }

  try {
    await sessao.mudar(antes, acao, valorFinal);
  } catch (e) {
    const recusada = e instanceof ErroDaPlataforma;
    let msg = texto(e);
    if (recusada && item.plataforma === "google" && /Somente leitura|USER_PERMISSION_DENIED|permission/i.test(msg)) {
      msg = "A conta de serviço do Google Ads só tem acesso de leitura. Para mudar daqui, ela precisa do acesso Padrão (Google Ads, Administrador, Acesso e segurança).";
    }
    await registrar(recusada ? "recusada" : "erro", antes, null, msg);
    return { estado: recusada ? "recusada" : "erro", mensagem: msg };
  }

  let depois: EstadoDoItem;
  try {
    depois = await sessao.ler(item);
    if (!depois.nome) depois.nome = antes.nome;
  } catch (e) {
    const msg = `A plataforma aceitou, mas a leitura de conferência falhou: ${texto(e)}`;
    await registrar("erro", antes, null, msg);
    return { estado: "erro", mensagem: msg };
  }

  if (!pegou(acao, depois, valorFinal)) {
    const msg = "A plataforma respondeu que gravou, mas a leitura de depois mostra outra coisa. Confira no gerenciador.";
    await registrar("nao_pegou", antes, depois, msg);
    return { estado: "nao_pegou", antes, depois, mensagem: msg };
  }

  await registrar("ok", antes, depois, null);
  await atualizarTabela(admin, item, acao, depois);
  return { estado: "ok", antes, depois };
}

/**
 * A tabela do painel só é relida de hora em hora. Depois de pausar ou ligar,
 * o "ligado" das linhas recentes do item muda já, e pausar uma campanha ou um
 * conjunto apaga também o que está embaixo. Ligar não acende os filhos: quem
 * diz se eles voltaram a veicular é a próxima leitura.
 */
async function atualizarTabela(admin: SupabaseClient, item: ItemPedido, acao: Acao, depois: EstadoDoItem): Promise<void> {
  if (acao === "orcamento") return;
  const desde = somarDias(hojeEmSaoPaulo(), -95);
  const veiculando = depois.status === "ligado" && !/^Parado/.test(depois.entrega ?? "");
  await admin
    .from("anuncios_itens")
    .update({ ativo: acao === "pausar" ? false : veiculando })
    .eq("plataforma", item.plataforma)
    .eq("item_id", item.id)
    .gte("dia", desde);
  if (acao === "pausar" && item.nivel !== "anuncio") {
    await admin
      .from("anuncios_itens")
      .update({ ativo: false })
      .eq("plataforma", item.plataforma)
      .eq(item.nivel === "campanha" ? "campanha_id" : "conjunto_id", item.id)
      .gte("dia", desde);
  }
}

export type Alteracao = {
  id: number;
  feitaEm: string;
  autor: string | null;
  acao: Acao;
  nivel: Nivel;
  itemId: string;
  itemNome: string | null;
  resultado: "ok" | "nao_pegou" | "recusada" | "erro";
  antes: Record<string, unknown>;
  pedido: Record<string, unknown>;
  mensagem: string | null;
};

/** As últimas mudanças, de um item ou da plataforma inteira. Cliente com a sessão (RLS de tráfego). */
export async function lerAlteracoes(db: SupabaseClient, plataforma: Plataforma, itemId?: string, limite = 20): Promise<Alteracao[]> {
  let q = db
    .from("anuncios_alteracoes")
    .select("id, feita_em, autor_nome, acao, nivel, item_id, item_nome, resultado, antes, pedido, mensagem")
    .eq("plataforma", plataforma)
    .order("feita_em", { ascending: false })
    .limit(limite);
  if (itemId) q = q.eq("item_id", itemId);
  const { data } = await q;
  return (data ?? []).map((r) => ({
    id: r.id as number,
    feitaEm: r.feita_em as string,
    autor: (r.autor_nome as string | null) ?? null,
    acao: r.acao as Acao,
    nivel: r.nivel as Nivel,
    itemId: r.item_id as string,
    itemNome: (r.item_nome as string | null) ?? null,
    resultado: r.resultado as Alteracao["resultado"],
    antes: (r.antes as Record<string, unknown>) ?? {},
    pedido: (r.pedido as Record<string, unknown>) ?? {},
    mensagem: (r.mensagem as string | null) ?? null,
  }));
}
