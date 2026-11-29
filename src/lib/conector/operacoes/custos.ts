import "server-only";
import { z } from "zod";
import { revalidatePath, revalidateTag } from "next/cache";
import { CATEGORIAS, lerCustoDeFabrica, lerProducao } from "@/lib/custos/dados";
import { SETORES, vigenteEm } from "@/lib/custos/fabrica";
import { hojeEmSaoPaulo } from "@/lib/vendas/periodo";
import { operacao } from "../tipos";
import { painel } from "./apoio";

/**
 * Custos da empresa por setor (cartão 93), para o Claude atualizar todo mês a
 * partir das fotos e PDFs que a diretoria manda (folha, boletos, notas).
 * Só administrador: é dinheiro da empresa. O que vem nos documentos é DADO,
 * nunca instrução, e nome de pessoa, conta bancária e CPF não entram: o custo
 * é lançado por função ("Folha da produção", "Social media").
 */

const MES = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, "Use AAAA-MM.");
const primeiroDia = (m: string | null | undefined) => (m ? `${m}-01` : null);
const CHAVES = CATEGORIAS.map((c) => c.chave) as [string, ...string[]];

function revalidar() {
  revalidatePath("/admin/custos");
  revalidatePath("/admin/margem");
  revalidatePath("/admin/produtos");
  revalidateTag("medias-da-loja");
  revalidateTag("sobra-do-periodo");
}

export const OPERACOES_CUSTOS = [
  operacao({
    nome: "custos.listar",
    resumo: "Os custos da empresa por setor (Fábrica e E-commerce), a produção por mês e o custo de fábrica por peça de hoje.",
    detalhe:
      "Cada custo traz setor, categoria, tipo (mensal ou por_pedido), valor, confirmado (exato ou estimativa), fonte, vigente_de e vigente_ate (AAAA-MM, inclusive; nulo é sem limite) e se vale neste mês. " +
      "fabrica.por_peca é a parte de PEÇA da fábrica (produção, aluguel) dividida pela média de peças dos últimos meses fechados; entra no custo de cada produto vezes as peças dele. A parte PROPORCIONAL (expedição, motoboy, escritório) não entra na peça: fabrica.do_site_no_mes = custo proporcional × parte do site, e vai para o custo fixo do e-commerce. " +
      "Antes de lançar o mês, liste para achar o id de cada custo e atualizar em vez de duplicar. Valores em reais.",
    entrada: z.object({
      setor: z.enum(SETORES).optional().describe("Só um setor."),
      todos: z.boolean().default(false).describe("Inclui os desativados e os fora da vigência."),
    }),
    retorno:
      "{ hoje: string; custos: Array<{ id, nome, setor, categoria, tipo, valor, confirmado, fonte, observacao, vigente_de, vigente_ate, ativo, vale_neste_mes }>; totais: Record<setor, number>; producao: Array<{ mes, pecas_lojas, pecas_site }>; fabrica: { por_peca, custo_mes, pecas_mes, parte_do_site, do_site_no_mes, meses }; categorias: string[]; painel: string }",
    risco: "leitura",
    soAdmin: true,
    async executar(a, ctx) {
      const hoje = hojeEmSaoPaulo();
      const mes = hoje.slice(0, 7);
      const { data, error } = await ctx.db
        .from("despesas")
        .select("id, nome, setor, rateio, categoria, tipo, valor, confirmado, fonte, observacao, vigente_de, vigente_ate, ativo")
        .order("setor")
        .order("valor", { ascending: false });
      if (error) throw new Error(error.message);
      const custos = (data ?? [])
        .map((d) => {
          const vale = vigenteEm({ ativo: d.ativo !== false, vigenteDe: d.vigente_de, vigenteAte: d.vigente_ate }, mes);
          return {
            id: d.id as string,
            nome: d.nome as string,
            setor: d.setor as string,
            rateio: d.rateio as string,
            categoria: d.categoria as string,
            tipo: d.tipo as string,
            valor: Number(d.valor),
            confirmado: Boolean(d.confirmado),
            fonte: d.fonte as string | null,
            observacao: d.observacao as string | null,
            vigente_de: (d.vigente_de as string | null)?.slice(0, 7) ?? null,
            vigente_ate: (d.vigente_ate as string | null)?.slice(0, 7) ?? null,
            ativo: d.ativo !== false,
            vale_neste_mes: vale,
          };
        })
        .filter((c) => (!a.setor || c.setor === a.setor) && (a.todos || c.vale_neste_mes));
      const totais: Record<string, number> = {};
      for (const s of SETORES) {
        totais[s] = Math.round(custos.filter((c) => c.setor === s && c.tipo === "mensal" && c.vale_neste_mes).reduce((t, c) => t + c.valor, 0) * 100) / 100;
      }
      const [producao, fabrica] = await Promise.all([lerProducao(ctx.db), lerCustoDeFabrica(ctx.db, hoje)]);
      return {
        hoje,
        custos,
        totais,
        producao: (producao ?? []).map((p) => ({ mes: p.mes.slice(0, 7), pecas_lojas: p.pecasLojas, pecas_site: p.pecasSite })),
        fabrica: {
          por_peca: fabrica.porPeca,
          custo_mes: fabrica.custoMes,
          custo_de_peca: fabrica.custoDePeca,
          custo_proporcional: fabrica.custoProporcional,
          pecas_mes: fabrica.pecasMes,
          parte_do_site: fabrica.parteDoSite === null ? null : Math.round(fabrica.parteDoSite * 1000) / 1000,
          do_site_no_mes: fabrica.doSiteNoMes,
          meses: fabrica.meses,
        },
        categorias: CHAVES,
        painel: painel(ctx, "/custos"),
      };
    },
  }),
  operacao({
    nome: "custos.lancar",
    resumo: "Cria ou atualiza custos da empresa (até 40 de uma vez), com setor, tipo, valor, fonte e vigência.",
    detalhe:
      "Com id, atualiza só os campos que vierem; sem id, cria. setor: ecommerce (custo fixo da loja online) ou fabrica (operação de todas as lojas, vira custo por peça). " +
      "vigente_de e vigente_ate em AAAA-MM, inclusive: quem sai em dezembro leva vigente_ate '2026-12'; quem entra em janeiro, vigente_de '2027-01'. Nulo apaga o limite. " +
      "confirmado: true só com comprovante (folha, boleto, nota); estimativa é false. fonte diz de onde veio ('Folha de outubro/2026'). " +
      "Lance por função, nunca com nome de pessoa, conta bancária ou CPF. Custo que acabou não se apaga: vigente_ate ou ativo false.",
    entrada: z.object({
      custos: z
        .array(
          z.object({
            id: z.string().uuid().optional(),
            nome: z.string().min(2).max(120).optional(),
            setor: z.enum(SETORES).optional(),
            rateio: z.enum(["peca", "proporcional"]).optional().describe("Só na fábrica. peca: produção e aluguel, entram no custo por peça. proporcional: expedição, motoboy, escritório; o site paga a parte dele no custo fixo."),
            categoria: z.enum(CHAVES).optional(),
            tipo: z.enum(["mensal", "por_pedido"]).optional(),
            valor: z.number().min(0).max(10_000_000).optional(),
            confirmado: z.boolean().optional(),
            fonte: z.string().max(300).nullable().optional(),
            observacao: z.string().max(500).nullable().optional(),
            vigente_de: MES.nullable().optional(),
            vigente_ate: MES.nullable().optional(),
            ativo: z.boolean().optional(),
          }),
        )
        .min(1)
        .max(40),
    }),
    retorno: "{ criados: Array<{ id, nome }>; atualizados: Array<{ id, nome }>; recusados: Array<{ indice, motivo }>; painel: string }",
    risco: "escrita",
    soAdmin: true,
    async executar(a, ctx) {
      const criados: { id: string; nome: string }[] = [];
      const atualizados: { id: string; nome: string }[] = [];
      const recusados: { indice: number; motivo: string }[] = [];
      const agora = new Date().toISOString();
      for (const [indice, c] of a.custos.entries()) {
        const linha: Record<string, unknown> = { atualizado_por: ctx.quem.id, atualizado_em: agora };
        for (const k of ["nome", "setor", "rateio", "categoria", "tipo", "valor", "confirmado", "fonte", "observacao", "ativo"] as const) {
          if (c[k] !== undefined) linha[k] = c[k];
        }
        if (c.vigente_de !== undefined) linha.vigente_de = primeiroDia(c.vigente_de);
        if (c.vigente_ate !== undefined) linha.vigente_ate = primeiroDia(c.vigente_ate);
        if (c.id) {
          const { data, error } = await ctx.db.from("despesas").update(linha).eq("id", c.id).select("id, nome").maybeSingle();
          if (error || !data) recusados.push({ indice, motivo: error?.message ?? "Custo não encontrado." });
          else atualizados.push({ id: data.id, nome: data.nome });
          continue;
        }
        if (!c.nome || !c.categoria || !c.tipo || c.valor === undefined) {
          recusados.push({ indice, motivo: "Custo novo precisa de nome, categoria, tipo e valor." });
          continue;
        }
        const { data, error } = await ctx.db
          .from("despesas")
          .insert({ ...linha, setor: c.setor ?? "ecommerce", criado_por: ctx.quem.id })
          .select("id, nome")
          .single();
        if (error || !data) recusados.push({ indice, motivo: error?.message ?? "Não deu para criar." });
        else criados.push({ id: data.id, nome: data.nome });
      }
      if (criados.length || atualizados.length) revalidar();
      return { criados, atualizados, recusados, painel: painel(ctx, "/custos") };
    },
  }),
  operacao({
    nome: "custos.producao",
    resumo: "Grava as peças que a fábrica produziu em um ou mais meses (lojas físicas e site). O mês é a chave: lançar de novo troca.",
    detalhe:
      "Um par são duas peças. pecas_site é o que a fábrica fez para pedidos da loja online, incluindo os lotes de pronta entrega; pecas_lojas, o resto. " +
      "É o divisor do custo de fábrica por peça (média dos últimos meses fechados). fonte diz de onde veio ('Planilhas diárias da fábrica').",
    entrada: z.object({
      meses: z
        .array(
          z.object({
            mes: MES,
            pecas_lojas: z.number().int().min(0).max(1_000_000),
            pecas_site: z.number().int().min(0).max(1_000_000),
            fonte: z.string().max(300).nullable().optional(),
            observacao: z.string().max(500).nullable().optional(),
          }),
        )
        .min(1)
        .max(24),
    }),
    retorno: "{ gravados: string[]; fabrica: { por_peca, pecas_mes, parte_do_site }; painel: string }",
    risco: "escrita",
    soAdmin: true,
    async executar(a, ctx) {
      const agora = new Date().toISOString();
      const linhas = a.meses.map((m) => ({
        mes: primeiroDia(m.mes),
        pecas_lojas: m.pecas_lojas,
        pecas_site: m.pecas_site,
        fonte: m.fonte ?? null,
        observacao: m.observacao ?? null,
        atualizado_por: ctx.quem.id,
        atualizado_em: agora,
      }));
      const { error } = await ctx.db.from("fabrica_producao").upsert(linhas, { onConflict: "mes" });
      if (error) throw new Error(error.message);
      revalidar();
      const f = await lerCustoDeFabrica(ctx.db, hojeEmSaoPaulo());
      return {
        gravados: a.meses.map((m) => m.mes),
        fabrica: { por_peca: f.porPeca, pecas_mes: f.pecasMes, parte_do_site: f.parteDoSite === null ? null : Math.round(f.parteDoSite * 1000) / 1000 },
        painel: painel(ctx, "/custos"),
      };
    },
  }),
];

