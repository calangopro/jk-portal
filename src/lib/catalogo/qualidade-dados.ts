import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { diasDeProducao } from "@/lib/vendas/prazos";
import { diasDesdeOComeco, situacoesDeVenda } from "./arquivo";
import type { SituacaoNaQualidade } from "./qualidade";
import { lerVendidos } from "./vendidos";

/** O que a aba Qualidade precisa além da lista de produtos, por id do produto no painel. */
export type ExtrasDaQualidade = Record<string, { situacao: SituacaoNaQualidade | null; preparo: number | null }>;

/**
 * Lê a situação de venda (a mesma régua do arquivo do Google) e o prazo de
 * produção de cada produto ativo. Falha vira mapa vazio: a aba mostra o resto
 * das tarefas e avisa que a venda não foi lida.
 */
export async function lerExtrasDaQualidade(db: SupabaseClient): Promise<{ extras: ExtrasDaQualidade; vendasLidas: boolean }> {
  const agora = Date.now();
  const [{ data, error }, v90, vDesde] = await Promise.all([
    db.from("products").select("id, tray_id, created_at, status, disponibilidade:raw->>availability").eq("is_active", true).limit(5000),
    lerVendidos(db, 90),
    lerVendidos(db, diasDesdeOComeco(agora)),
  ]);
  if (error || !data) {
    console.error("[catalogo] qualidade:", error?.message);
    return { extras: {}, vendasLidas: false };
  }
  const linhas = data as { id: string; tray_id: string; created_at: string | null; status: string | null; disponibilidade: string | null }[];
  // A posição dos mais vendidos é entre os disponíveis, como no arquivo do Google.
  const disponiveis = linhas.filter((l) => l.status === "available");
  const situacoes = situacoesDeVenda(disponiveis.map((l) => ({ trayId: String(l.tray_id), vistoEm: l.created_at })), v90, vDesde, agora);
  const extras: ExtrasDaQualidade = {};
  for (const l of linhas) {
    extras[l.id] = { situacao: situacoes?.get(String(l.tray_id)) ?? null, preparo: diasDeProducao(l.disponibilidade) };
  }
  return { extras, vendasLidas: situacoes !== null };
}
