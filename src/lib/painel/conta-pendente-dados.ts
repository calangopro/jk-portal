import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { lerDespesas, type Despesa } from "@/lib/custos/dados";
import { doEcommerce } from "@/lib/custos/fabrica";
import { lerParametros } from "@/lib/margem/dados";
import { primeiroDoMes } from "@/lib/vendas/periodo";
import { mediasDeHoje } from "@/lib/vendas/sobra";
import { contaPendente, type Pendencia } from "./conta-pendente";

/**
 * A leitura do "O que falta para fechar a conta" (cartão 98), a mesma para a
 * Visão geral e para a Margem. Quem chama garante que é diretoria: o cliente
 * passado precisa enxergar despesas e parâmetros (RLS de administrador).
 * Cada fonte que falha some da conta; sem parâmetros, não há lista.
 */
export async function lerContaPendente(db: SupabaseClient, hoje: string, despesasLidas?: Despesa[] | null): Promise<Pendencia[] | null> {
  const [todas, parametros, medias, meta] = await Promise.all([
    despesasLidas !== undefined ? Promise.resolve(despesasLidas) : lerDespesas(db).catch(() => null),
    lerParametros(db).catch(() => null),
    mediasDeHoje().catch(() => null),
    Promise.resolve(db.from("metas").select("valor").eq("mes", primeiroDoMes(hoje)).maybeSingle()).then((r) => Number(r.data?.valor ?? 0)).catch(() => 0),
  ]);
  if (!parametros) return null;
  return contaPendente({
    despesas: doEcommerce(todas ?? [], hoje).map((d) => ({ nome: d.nome, categoria: d.categoria, valor: d.valor, confirmado: d.confirmado, tipo: d.tipo })),
    parametros: {
      margemMinima: parametros.margemMinima,
      margemIdeal: parametros.margemIdeal ?? null,
      anuncioMeta: parametros.anuncioMeta ?? null,
      brindeGratis: parametros.regras?.brindeGratis ?? null,
      antecipacaoAoMes: parametros.gateway?.antecipacaoAoMes ?? null,
      fracaoAntecipada: parametros.gateway?.fracaoAntecipada ?? null,
      prazoMeses: parametros.gateway?.prazoMeses ?? null,
    },
    periodo: medias
      ? {
          pedidos: medias.pedidos,
          faturamento: medias.medias.faturamento,
          receitaSemCusto: medias.lacunas.receitaSemCusto,
          pedidosComPecaSemCusto: medias.lacunas.pedidosComPecaSemCusto,
          motivos: medias.lacunas.motivos,
          brindes: medias.lacunas.brindes,
          taxaMedida: medias.medias.taxa?.fracao ?? null,
        }
      : null,
    temMetaDoMes: meta > 0,
  });
}
