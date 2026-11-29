import "server-only";
import { lerParametros } from "@/lib/margem/dados";
import { MARGEM_DE_REFERENCIA } from "@/lib/painel/premissas";
import { createAdminClient } from "@/lib/supabase/admin";
import { hojeEmSaoPaulo, somarDias } from "@/lib/vendas/periodo";
import { sobraDoPeriodo } from "@/lib/vendas/sobra";
import type { ReguaDoAnuncio } from "./regua-texto";

export type { ReguaDoAnuncio } from "./regua-texto";
export { deOndeVemOEmpate } from "./regua-texto";

export async function lerReguaDoAnuncio(): Promise<ReguaDoAnuncio> {
  const hoje = hojeEmSaoPaulo();
  const [sobra, parametros] = await Promise.all([
    sobraDoPeriodo(somarDias(hoje, -29), hoje).catch(() => null),
    lerParametros(createAdminClient()).catch(() => null),
  ]);
  const cpa = sobra?.cpa ?? null;
  const medida = cpa && cpa.ticket > 0 && cpa.contribuicao > 0 ? cpa.contribuicao / cpa.ticket : null;
  return {
    margem: medida ?? MARGEM_DE_REFERENCIA,
    origem: medida !== null ? "medida" : "premissa",
    parcial: medida !== null && !!cpa?.parcial,
    meta: parametros?.anuncioMeta ?? null,
    faturamento: sobra?.medias.faturamentoTotal ?? null,
    gasto: sobra?.medias.anuncio?.gasto ?? null,
  };
}

