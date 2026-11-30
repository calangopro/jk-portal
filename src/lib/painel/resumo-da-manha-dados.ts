import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { NOME_DO_CANAL, canalDaOrigem } from "@/lib/vendas/origem";
import { montarResumo, type ResumoDaManha } from "./resumo-da-manha";

/**
 * Lê os números de ontem (`resumo_da_manha`, 0240) e monta as três frases
 * (`montarResumo`, puro e testado). Serve à Visão geral, com a sessão da
 * pessoa, e ao push das 8h, com a chave de serviço. Erro vira `null`.
 */
const lista = (v: unknown): Record<string, unknown>[] => (Array.isArray(v) ? (v as Record<string, unknown>[]) : []);
const DE_ANUNCIO = new Set(["google_ads", "meta"]);

export async function lerResumoDaManha(db: SupabaseClient, dia?: string): Promise<ResumoDaManha | null> {
  const { data, error } = await db.rpc("resumo_da_manha", dia ? { p_dia: dia } : {});
  if (error || !data || typeof data !== "object") {
    if (error) console.error("[resumo da manhã] resumo_da_manha:", error.message);
    return null;
  }
  const r = data as Record<string, unknown>;
  const travados = (r.travados ?? {}) as Record<string, unknown>;
  return montarResumo({
    dia: String(r.dia),
    dias: lista(r.dias).map((d) => ({
      dia: String(d.dia),
      pagos: Number(d.pagos) || 0,
      valor: Number(d.valor) || 0,
      criados: Number(d.criados) || 0,
      criadosCartao: Number(d.criados_cartao) || 0,
      pagosCartao: Number(d.pagos_cartao) || 0,
    })),
    canais: lista(r.origens).map((o) => {
      const canal = canalDaOrigem(typeof o.origem === "string" ? o.origem : "");
      return { dia: String(o.dia), canal: NOME_DO_CANAL[canal], pedidos: Number(o.pedidos) || 0, deAnuncio: DE_ANUNCIO.has(canal) };
    }),
    gasto: lista(r.gasto).map((g) => ({ dia: String(g.dia), plataforma: String(g.plataforma), gasto: Number(g.gasto) || 0 })),
    travados: { clientes: Number(travados.clientes) || 0, valor: Number(travados.valor) || 0 },
  });
}
