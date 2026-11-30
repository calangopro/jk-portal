"use server";

import { revalidatePath, revalidateTag } from "next/cache";
import { requireAdmin } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  ErroDeMargem,
  importarCustos,
  margensDoCatalogo,
  salvarCustoDoProduto,
  salvarFamilia,
  salvarParametros,
  type ResultadoDaImportacao,
} from "@/lib/margem/dados";
import { GATEWAY_VAZIO, contaDoPreco, lerRegras, partesDoDetalhe, type LinhaDaConta, type Parametros, type TaxasDoGateway } from "@/lib/margem/calculo";
import { paraMargemNaLista, type MargemNaLista } from "../produtos/util";
import type { ImportacaoDeCustos } from "@/lib/margem/planilha-do-dono";

type Resposta<T = object> = ({ ok: true } & T) | { ok: false; erro: string };

async function tentar<T extends object>(fn: () => Promise<T>): Promise<Resposta<T>> {
  try {
    const r = await fn();
    revalidatePath("/admin/margem");
    revalidatePath("/admin/produtos");
    revalidatePath("/admin/campanhas", "layout");
    revalidatePath("/admin/anuncios");
    revalidatePath("/admin/vendas");
    // A cascata e o CPA ideal guardam as médias por alguns minutos: custo novo vale na hora.
    revalidateTag("medias-da-loja");
    revalidateTag("sobra-do-periodo");
    return { ok: true, ...r };
  } catch (e) {
    return { ok: false, erro: e instanceof ErroDeMargem || e instanceof Error ? e.message : "Algo deu errado." };
  }
}

const finito = (v: unknown) => (v === null ? null : typeof v === "number" && Number.isFinite(v) ? v : undefined);

export async function salvarParametrosDeCusto(p: Partial<Parametros>): Promise<Resposta> {
  const perfil = await requireAdmin();
  return tentar(async () => {
    const limpo: Partial<Parametros> = {};
    for (const [k, v] of Object.entries(p) as [keyof Parametros, unknown][]) {
      if (k === "regras") {
        if (typeof v !== "object" || v === null) throw new ErroDeMargem("Valor inválido.");
        limpo.regras = lerRegras(v);
        continue;
      }
      if (k === "gateway") {
        if (typeof v !== "object" || v === null) throw new ErroDeMargem("Valor inválido.");
        const partes: Partial<TaxasDoGateway> = {};
        for (const [parte, valor] of Object.entries(v) as [keyof TaxasDoGateway, unknown][]) {
          if (!(parte in GATEWAY_VAZIO)) throw new ErroDeMargem("Valor inválido.");
          const n = finito(valor);
          if (n === undefined || (n !== null && n < 0)) throw new ErroDeMargem("Valor inválido.");
          partes[parte] = n;
        }
        limpo.gateway = partes as TaxasDoGateway;
        continue;
      }
      const n = finito(v);
      if (n === undefined) throw new ErroDeMargem("Valor inválido.");
      (limpo as Record<string, number | null>)[k] = n;
    }
    await salvarParametros(await createClient(), limpo, perfil.id);
    return {};
  });
}

export async function salvarFamiliaDeOuro(
  codigo: string,
  v: { gramas: number | null; arosReferencia: string | null; resto: number | null },
): Promise<Resposta> {
  const perfil = await requireAdmin();
  return tentar(async () => {
    await salvarFamilia(await createClient(), codigo, v, perfil.id);
    return {};
  });
}

export async function salvarCustoDeProduto(
  productId: string,
  patch: { gramas?: number | null; resto?: number | null; custoFixo?: number | null },
): Promise<Resposta> {
  const perfil = await requireAdmin();
  return tentar(async () => {
    await salvarCustoDoProduto(await createClient(), productId, patch, perfil.id);
    return {};
  });
}

/** A cravação lida da peça (cartão 135), como a gaveta mostra para conferir. */
export type CravacaoNaGaveta = {
  pequenas: number;
  grandes: number;
  laser: number;
  manual: number;
  torcida: boolean;
  nota: string | null;
  fonte: "ia" | "pessoa";
  confirmada: boolean;
};

export type ProdutoNaMargem = {
  margem: MargemNaLista;
  /** Nula quando a peça ainda não foi lida; indefinida na demonstração. */
  cravacao?: CravacaoNaGaveta | null;
  /** A conta aberta no preço cheio: do preço até a margem, linha por linha. Nula sem custo. */
  conta: { linhas: LinhaDaConta[]; margem: { reais: number; fracao: number } } | null;
};

/**
 * Um produto aberto dentro da Margem: o custo para editar e a conta aberta.
 * Só lê; quem grava é `salvarCustoDeProduto` e, o preço, o "Editar na loja".
 */
export async function abrirProdutoNaMargem(p: { id: string; nome: string; preco: number | null; precoAntes: number | null; trayId?: string }): Promise<Resposta<ProdutoNaMargem>> {
  await requireAdmin();
  try {
    const { efetivos, porProduto } = await margensDoCatalogo(await createClient(), [p]);
    const c = porProduto[p.id];
    if (!c) return { ok: false, erro: "Produto não encontrado." };
    const cheio = p.precoAntes ?? p.preco;
    // A conta aberta é no preço que o cliente paga hoje (cartão 94).
    const hoje = p.preco ?? cheio;
    const conta = c.custo !== null && hoje ? contaDoPreco(hoje, c.custo, efetivos) : null;
    // Cartão 132: a linha das peças vem aberta, parte por parte (metal, anel, caixinha, fábrica).
    if (conta) conta.linhas = conta.linhas.map((l) => (l.rotulo === "Peças" ? { ...l, ...partesDoDetalhe(c.detalhe) } : l));
    const { data: cr } = p.trayId
      ? await createAdminClient().from("produto_cravacao").select("*").eq("tray_id", p.trayId).maybeSingle()
      : { data: null };
    const cravacao: CravacaoNaGaveta | null = cr
      ? {
          pequenas: cr.pedras_pequenas, grandes: cr.pedras_grandes, laser: cr.gravacao_laser, manual: cr.gravacao_manual,
          torcida: cr.torcida === true, nota: cr.nota ?? null, fonte: cr.fonte === "pessoa" ? "pessoa" : "ia", confirmada: Boolean(cr.confirmado_em),
        }
      : null;
    return { ok: true, margem: paraMargemNaLista(c), conta, cravacao };
  } catch (e) {
    return { ok: false, erro: e instanceof Error ? e.message : "Algo deu errado." };
  }
}

/**
 * Recebe a planilha JÁ LIDA no navegador (o .xlsx passa de 1 MB, teto da
 * Server Action): só os números que o dono digitou.
 */
export async function importarPlanilhaDeCustos(d: ImportacaoDeCustos): Promise<Resposta<ResultadoDaImportacao>> {
  const perfil = await requireAdmin();
  return tentar(async () => {
    if (d.familias.length > 500 || d.ouro.length > 3000 || d.fixos.length > 3000) {
      throw new ErroDeMargem("A planilha veio grande demais para ser a de custos da JK.");
    }
    return importarCustos(await createClient(), d, perfil.id);
  });
}

/**
 * Confere a cravação de uma peça (cartão 135): grava os números como a pessoa deixou, marca como
 * conferido e passa a valer sem o "a confirmar". Só diretoria, como o resto da Margem.
 */
export async function confirmarCravacao(
  trayId: string,
  v: { pequenas: number; grandes: number; laser: number; manual: number; torcida: boolean },
): Promise<Resposta> {
  const perfil = await requireAdmin();
  return tentar(async () => {
    const n = (x: unknown, max: number) => {
      const k = Math.round(Number(x));
      if (!Number.isFinite(k) || k < 0 || k > max) throw new ErroDeMargem("Número inválido.");
      return k;
    };
    if (!/^[0-9]{1,12}$/.test(trayId)) throw new ErroDeMargem("Produto inválido.");
    const linha = {
      tray_id: trayId,
      pedras_pequenas: n(v.pequenas, 500),
      pedras_grandes: n(v.grandes, 200),
      gravacao_laser: n(v.laser, 20),
      gravacao_manual: n(v.manual, 20),
      torcida: v.torcida === true,
      fonte: "pessoa",
      confirmado_por: perfil.id,
      confirmado_em: new Date().toISOString(),
    };
    const { error } = await (await createClient()).from("produto_cravacao").upsert(linha);
    if (error) throw new ErroDeMargem(error.message);
    return {};
  });
}
