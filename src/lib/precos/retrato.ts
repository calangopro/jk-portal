import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { hojeEmSaoPaulo, precoVigente } from "@/lib/tray/preco";

/**
 * O retrato diário de preço (cartão 112): o preço que a loja cobrava de cada
 * produto ativo, por dia de São Paulo, em `precos_do_dia` (0243).
 *
 * Quem chama é a rotina de sincronização com a Tray, de quinze em quinze
 * minutos, depois de gravar o catálogo. A conta do preço é a MESMA do site
 * (`precoVigente`, com a janela da promoção), e só sobe o que mudou desde a
 * última rodada do dia: o que fica em cada dia é o último preço visto nele.
 * Falha aqui não derruba a sincronização: quem chama só registra.
 */

const PAGINA = 1000;
const LOTE = 500;

type Linha = { tray_id: string; status: string | null; price: number | string | null; promotional_price: number | string | null; inicio: string | null; fim: string | null };
type Retrato = { dia: string; tray_id: string; cheio: number | null; promocional: number | null; praticado: number | null; disponivel: boolean };

const centavos = (n: number | null) => (n === null ? null : Math.round(n * 100));

export async function gravarRetratoDoDia(db: SupabaseClient, agora: Date = new Date()): Promise<{ produtos: number; gravados: number }> {
  const dia = hojeEmSaoPaulo(agora);
  const produtos: Linha[] = [];
  for (let de = 0; ; de += PAGINA) {
    const { data, error } = await db
      .from("products")
      .select("tray_id, status, price, promotional_price, inicio:raw->>start_promotion, fim:raw->>end_promotion")
      .eq("is_active", true)
      .order("tray_id")
      .range(de, de + PAGINA - 1);
    if (error) throw new Error(`produtos: ${error.message}`);
    produtos.push(...((data ?? []) as Linha[]));
    if ((data ?? []).length < PAGINA) break;
  }

  const { data: deHoje, error: e2 } = await db.from("precos_do_dia").select("tray_id, cheio, promocional, praticado, disponivel").eq("dia", dia).limit(5000);
  if (e2) throw new Error(`retrato de hoje: ${e2.message}`);
  const jaTem = new Map((deHoje ?? []).map((r) => [String(r.tray_id), r as { cheio: number | null; promocional: number | null; praticado: number | null; disponivel: boolean }]));

  const mudaram: Retrato[] = [];
  for (const p of produtos) {
    const v = precoVigente({ price: p.price, promotional_price: p.promotional_price, start_promotion: p.inicio, end_promotion: p.fim }, dia);
    const r: Retrato = {
      dia,
      tray_id: String(p.tray_id),
      cheio: v.anterior ?? v.atual,
      promocional: v.anterior !== null ? v.atual : null,
      praticado: v.atual,
      disponivel: p.status === "available",
    };
    const antes = jaTem.get(r.tray_id);
    const igual =
      antes &&
      centavos(antes.cheio === null ? null : Number(antes.cheio)) === centavos(r.cheio) &&
      centavos(antes.promocional === null ? null : Number(antes.promocional)) === centavos(r.promocional) &&
      centavos(antes.praticado === null ? null : Number(antes.praticado)) === centavos(r.praticado) &&
      antes.disponivel === r.disponivel;
    if (!igual) mudaram.push(r);
  }

  for (let i = 0; i < mudaram.length; i += LOTE) {
    const lote = mudaram.slice(i, i + LOTE).map((r) => ({ ...r, atualizado_em: agora.toISOString() }));
    const { error } = await db.from("precos_do_dia").upsert(lote, { onConflict: "dia,tray_id" });
    if (error) throw new Error(`gravar o retrato: ${error.message}`);
  }
  return { produtos: produtos.length, gravados: mudaram.length };
}
