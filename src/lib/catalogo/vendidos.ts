import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * Quantas peças de cada produto foram PAGAS nos últimos dias (cartão 103).
 *
 * O contador `quantity_sold` da Tray conta desde sempre: em 29/11 a Eternal
 * Love tinha 802 nele e 113 pagos em 90 dias, a Elegance 328 e 147. Pesar o
 * veredito, a cobertura, a Consulta e a fila de fotos por ele punha na frente
 * o que vendeu no passado. Daqui sai o que vende hoje (`vendidos_por_produto`,
 * 0221), por código da Tray.
 *
 * Se a leitura falhar, devolve null e quem chama volta ao contador da Tray,
 * que é pior mas não deixa a lista sem ordem.
 */
export const DIAS_DOS_VENDIDOS = 90;

export async function lerVendidos(db: SupabaseClient, dias = DIAS_DOS_VENDIDOS): Promise<Map<string, number> | null> {
  const { data, error } = await db.rpc("vendidos_por_produto", { p_dias: dias });
  if (error || !data || typeof data !== "object") {
    if (error) console.error("[catalogo] vendidos_por_produto:", error.message);
    return null;
  }
  const mapa = new Map<string, number>();
  for (const [codigo, qtd] of Object.entries(data as Record<string, unknown>)) {
    const n = Number(qtd);
    if (Number.isFinite(n) && n > 0) mapa.set(String(codigo), n);
  }
  return mapa;
}
