import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { ItemDoCatalogo } from "@/lib/catalogo/fotos";
import { custoDoProduto, pecasDoNome, type CustoGravado, type Familia, type Parametros } from "@/lib/margem/calculo";
import type { CustoDoItem, FamiliaComProdutos } from "@/lib/margem/dados";
import {
  ENCARGOS_PADRAO,
  custoDeProducaoDoProduto,
  type Encargos,
  type GastoDaConta,
  type Grupo,
  type Setor,
  type Tipo,
} from "./conta";

/**
 * Custo de produção no banco (0202): os gastos da fábrica, do marketing e do
 * administrativo, e os parâmetros da conta.
 *
 * Tudo aqui é lido com o cliente da SESSÃO: a RLS das duas tabelas só abre
 * para administrador. Os valores entram pelo painel e nunca pelo repositório.
 */

export type Gasto = GastoDaConta & {
  id: string;
  nome: string;
  confirmado: boolean;
  fonte: string | null;
  observacao: string | null;
  atualizado_em: string;
};

export type ParametrosDaProducao = {
  /** Par de alianças conta duas. `null` enquanto ninguém informou. */
  pecasPorMes: number | null;
  encargos: Encargos;
  /** Fração do metal que se perde no processo. */
  perdaDeMetal: number | null;
};

export const PARAMETROS_VAZIOS: ParametrosDaProducao = { pecasPorMes: null, encargos: ENCARGOS_PADRAO, perdaDeMetal: null };

const num = (v: unknown) => (v === null || v === undefined || v === "" ? null : Number(v));

/** Todos os gastos, ativos primeiro e do maior para o menor. `null` se o banco falhar. */
export async function lerGastos(db: SupabaseClient): Promise<Gasto[] | null> {
  const { data, error } = await db
    .from("custo_producao_gastos")
    .select("id, nome, setor, grupo, tipo, valor, beneficios, com_encargos, parte, confirmado, fonte, observacao, ativo, atualizado_em")
    .order("ativo", { ascending: false })
    .order("valor", { ascending: false });
  if (error) {
    console.error("[custo-de-producao] gastos:", error.message);
    return null;
  }
  return (data ?? []).map((l) => ({
    id: l.id,
    nome: l.nome,
    setor: l.setor as Setor,
    grupo: l.grupo as Grupo,
    tipo: l.tipo as Tipo,
    valor: Number(l.valor),
    beneficios: Number(l.beneficios),
    comEncargos: l.com_encargos,
    parte: Number(l.parte),
    confirmado: l.confirmado,
    fonte: l.fonte,
    observacao: l.observacao,
    ativo: l.ativo,
    atualizado_em: l.atualizado_em,
  }));
}

/** Os parâmetros da conta. `null` se o banco falhar (a tela avisa em vez de mostrar conta errada). */
export async function lerParametrosDaProducao(db: SupabaseClient): Promise<ParametrosDaProducao | null> {
  const { data, error } = await db
    .from("custo_producao_parametros")
    .select("pecas_por_mes, encargo_fgts, encargo_decimo_terceiro, encargo_ferias, encargo_outros, perda_de_metal")
    .maybeSingle();
  if (error) {
    console.error("[custo-de-producao] parametros:", error.message);
    return null;
  }
  if (!data) return PARAMETROS_VAZIOS;
  return {
    pecasPorMes: num(data.pecas_por_mes),
    encargos: {
      fgts: num(data.encargo_fgts),
      decimoTerceiro: num(data.encargo_decimo_terceiro),
      ferias: num(data.encargo_ferias),
      outros: num(data.encargo_outros),
    },
    perdaDeMetal: num(data.perda_de_metal),
  };
}

// ------------------------------------------------------------------ custo por produto

export type ProdutoDaProducao = {
  codigo: string;
  nome: string;
  vendidos: number;
  /** 2 no par de alianças, 1 no resto. */
  pecas: 1 | 2;
  /** Gramas x preço do grama, sem o resto e antes da perda. */
  metal: number;
  /** O "resto" que a Margem usa hoje para este produto: é o que a fabricação calculada substitui. */
  restoNaMargem: number;
  /** Metal com perda mais a fabricação. `null` enquanto falta o custo por peça. */
  producao: { metal: number; fabricacao: number; total: number } | null;
};

export type ProdutosDaProducao = {
  linhas: ProdutoDaProducao[];
  /** Produtos disponíveis na loja. */
  total: number;
  /** Com custo fixo em Margem: não têm peso de metal para separar, ficam fora da lista. */
  comCustoFixo: number;
  /** Sem peso ou sem preço do grama em Margem. */
  semMetal: number;
};

/**
 * O metal de um produto, sem o resto. Reaproveita a conta da Margem com o
 * resto zerado nos três lugares em que ele pode morar (produto, família e o
 * parâmetro da prata), para o peso e o preço do grama saírem do mesmo lugar.
 */
function metalDoProduto(
  gravado: CustoGravado | null,
  familiasSemResto: Map<string, Familia>,
  parametros: Parametros,
  nome: string,
): number | null {
  if (gravado?.custoFixo !== null && gravado?.custoFixo !== undefined) return null;
  const c = custoDoProduto(gravado ? { ...gravado, resto: 0 } : null, familiasSemResto, { ...parametros, prataResto: 0 }, nome);
  return c.valor;
}

/**
 * O custo de produção de cada produto disponível: o metal que a Margem já
 * calcula, a perda do processo e a fabricação por peça desta tela. Do mais
 * vendido para o menos vendido.
 */
export function produtosDaProducao(entrada: {
  itens: Pick<ItemDoCatalogo, "id" | "trayId" | "nome" | "vendidos">[];
  porProduto: Record<string, CustoDoItem>;
  familias: FamiliaComProdutos[];
  parametros: Parametros;
  fabricacaoPorPeca: number | null;
  perdaDeMetal: number | null;
}): ProdutosDaProducao {
  const semResto = new Map<string, Familia>(entrada.familias.map((f) => [f.codigo, { ...f, resto: 0 }]));
  const linhas: ProdutoDaProducao[] = [];
  let comCustoFixo = 0;
  let semMetal = 0;

  for (const p of entrada.itens) {
    const item = entrada.porProduto[p.id];
    const gravado = item?.gravado ?? null;
    if (gravado?.custoFixo !== null && gravado?.custoFixo !== undefined) {
      comCustoFixo++;
      continue;
    }
    const metal = metalDoProduto(gravado, semResto, entrada.parametros, p.nome);
    if (metal === null) {
      semMetal++;
      continue;
    }
    const pecas = pecasDoNome(p.nome);
    linhas.push({
      codigo: p.trayId,
      nome: p.nome,
      vendidos: p.vendidos,
      pecas,
      metal,
      restoNaMargem: Math.round(((item?.custo ?? metal) - metal) * 100) / 100,
      producao: custoDeProducaoDoProduto({ metal, pecas, fabricacaoPorPeca: entrada.fabricacaoPorPeca, perdaDeMetal: entrada.perdaDeMetal }),
    });
  }

  linhas.sort((a, b) => b.vendidos - a.vendidos);
  return { linhas, total: entrada.itens.length, comCustoFixo, semMetal };
}
