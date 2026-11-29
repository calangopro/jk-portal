import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { custoDeFabrica, type CustoDeFabrica, type ProducaoDoMes, type Rateio, type Setor } from "./fabrica";

/**
 * Custos da empresa (0055): o que a loja gasta para funcionar, fora o custo
 * das peças, que mora em Margem.
 *
 * Tudo aqui é lido com o cliente da SESSÃO: a RLS das tabelas e a policy do
 * bucket `comprovantes` só abrem para administrador. Os valores entram pelo
 * painel e nunca pelo repositório.
 */

export const BUCKET_DE_COMPROVANTES = "comprovantes";

export const CATEGORIAS = [
  { chave: "pessoal", nome: "Pessoas" },
  { chave: "encargos", nome: "Encargos e provisões da folha" },
  { chave: "anuncios", nome: "Anúncios" },
  { chave: "servicos", nome: "Serviços e agências" },
  { chave: "plataformas", nome: "Plataformas" },
  { chave: "embalagem", nome: "Embalagem" },
  { chave: "frete", nome: "Frete" },
  { chave: "impostos_e_taxas", nome: "Impostos e taxas" },
  { chave: "estrutura", nome: "Estrutura e aluguel" },
  { chave: "utilidades", nome: "Água, luz e gás" },
  { chave: "insumos", nome: "Insumos da produção" },
  { chave: "outros", nome: "Outros" },
] as const;

export type Categoria = (typeof CATEGORIAS)[number]["chave"];
export type Tipo = "mensal" | "por_pedido";

export const NOME_DA_CATEGORIA = Object.fromEntries(CATEGORIAS.map((c) => [c.chave, c.nome])) as Record<Categoria, string>;

export type Anexo = { id: string; nome: string; tipo: string | null; tamanho: number | null; link: string | null };

export type Despesa = {
  id: string;
  nome: string;
  categoria: Categoria;
  tipo: Tipo;
  valor: number;
  confirmado: boolean;
  fonte: string | null;
  observacao: string | null;
  ativo: boolean;
  /** De que setor é o custo (cartão 93). */
  setor: Setor;
  /** Só na fábrica: peça (custo por peça) ou proporcional (parte do site no custo fixo). */
  rateio: Rateio;
  /** Primeiro e último mês em que vale (AAAA-MM-01), ou nulo. */
  vigenteDe: string | null;
  vigenteAte: string | null;
  atualizado_em: string;
  anexos: Anexo[];
};

/** Link assinado vale uma hora: dá para abrir o comprovante, não para guardar o endereço. */
const VALIDADE_DO_LINK_S = 3600;

/** Todas as despesas, ativas primeiro, com os comprovantes e o link de cada um. `null` se o banco falhar. */
export async function lerDespesas(db: SupabaseClient): Promise<Despesa[] | null> {
  const { data, error } = await db
    .from("despesas")
    .select("id, nome, categoria, tipo, valor, confirmado, fonte, observacao, ativo, setor, rateio, vigente_de, vigente_ate, atualizado_em, despesa_anexos(id, nome, tipo, tamanho, caminho, criado_em)")
    .order("ativo", { ascending: false })
    .order("valor", { ascending: false });
  if (error) {
    console.error("[custos] despesas:", error.message);
    return null;
  }

  type Linha = Omit<Despesa, "anexos" | "valor" | "vigenteDe" | "vigenteAte"> & {
    valor: number | string;
    vigente_de: string | null;
    vigente_ate: string | null;
    despesa_anexos: { id: string; nome: string; tipo: string | null; tamanho: number | null; caminho: string; criado_em: string }[] | null;
  };
  const linhas = (data ?? []) as unknown as Linha[];

  const caminhos = linhas.flatMap((l) => (l.despesa_anexos ?? []).map((a) => a.caminho));
  const links = new Map<string, string>();
  if (caminhos.length > 0) {
    const { data: assinados } = await db.storage.from(BUCKET_DE_COMPROVANTES).createSignedUrls(caminhos, VALIDADE_DO_LINK_S);
    for (const a of assinados ?? []) if (a.path && a.signedUrl) links.set(a.path, a.signedUrl);
  }

  return linhas.map(({ despesa_anexos, vigente_de, vigente_ate, ...l }) => ({
    ...l,
    setor: l.setor === "fabrica" ? "fabrica" : "ecommerce",
    rateio: l.rateio === "proporcional" ? "proporcional" : "peca",
    vigenteDe: vigente_de,
    vigenteAte: vigente_ate,
    valor: Number(l.valor),
    anexos: (despesa_anexos ?? [])
      .sort((a, b) => (a.criado_em < b.criado_em ? -1 : 1))
      .map((a) => ({ id: a.id, nome: a.nome, tipo: a.tipo, tamanho: a.tamanho, link: links.get(a.caminho) ?? null })),
  }));
}

export type TotaisDeCustos = { mensal: number; porPedido: number; itens: number; confirmados: number };

export function somarDespesas(despesas: Despesa[]): TotaisDeCustos {
  const ativas = despesas.filter((d) => d.ativo);
  const soma = (tipo: Tipo) => Math.round(ativas.filter((d) => d.tipo === tipo).reduce((s, d) => s + d.valor, 0) * 100) / 100;
  return {
    mensal: soma("mensal"),
    porPedido: soma("por_pedido"),
    itens: ativas.length,
    confirmados: ativas.filter((d) => d.confirmado).length,
  };
}

// ------------------------------------------------------------------ fábrica (cartão 93)

export type ProducaoLida = ProducaoDoMes & { fonte: string | null; observacao: string | null };

/** As peças produzidas por mês, do mais novo para o mais antigo. `null` se o banco falhar. */
export async function lerProducao(db: SupabaseClient): Promise<ProducaoLida[] | null> {
  const { data, error } = await db.from("fabrica_producao").select("mes, pecas_lojas, pecas_site, fonte, observacao").order("mes", { ascending: false }).limit(36);
  if (error) {
    console.error("[custos] produção:", error.message);
    return null;
  }
  return (data ?? []).map((l) => ({
    mes: String(l.mes),
    pecasLojas: Number(l.pecas_lojas) || 0,
    pecasSite: Number(l.pecas_site) || 0,
    fonte: l.fonte ?? null,
    observacao: l.observacao ?? null,
  }));
}

/**
 * O custo de fábrica por peça de hoje, lido do banco: os custos do setor fábrica
 * e a produção dos últimos meses. Lê só as colunas da conta, sem anexo, porque a
 * Margem e o custo de cada pedido chamam isto com frequência.
 */
export async function lerCustoDeFabrica(db: SupabaseClient, hoje: string): Promise<CustoDeFabrica> {
  const [{ data: despesas, error }, producao] = await Promise.all([
    db.from("despesas").select("categoria, tipo, valor, ativo, setor, rateio, vigente_de, vigente_ate").eq("setor", "fabrica"),
    lerProducao(db),
  ]);
  if (error) throw new Error(error.message);
  return custoDeFabrica(
    (despesas ?? []).map((d) => ({
      setor: "fabrica" as const,
      rateio: d.rateio === "proporcional" ? ("proporcional" as const) : ("peca" as const),
      tipo: d.tipo === "por_pedido" ? ("por_pedido" as const) : ("mensal" as const),
      categoria: String(d.categoria),
      valor: Number(d.valor) || 0,
      ativo: d.ativo !== false,
      vigenteDe: d.vigente_de ?? null,
      vigenteAte: d.vigente_ate ?? null,
    })),
    producao ?? [],
    hoje,
  );
}

/**
 * A parte proporcional da fábrica que cabe ao e-commerce, como uma linha de custo
 * fixo, para entrar nas contas do e-commerce (tela de Custos, Visão geral, médias).
 * Nula quando não há parte proporcional.
 */
export function linhaDaOperacaoDoSite(f: CustoDeFabrica | null): { nome: string; categoria: "pessoal"; tipo: "mensal"; valor: number; ativo: true; confirmado: false } | null {
  if (!f || !f.doSiteNoMes) return null;
  return { nome: "Parte do site na operação compartilhada (expedição, motoboy, escritório)", categoria: "pessoal", tipo: "mensal", valor: f.doSiteNoMes, ativo: true, confirmado: false };
}
