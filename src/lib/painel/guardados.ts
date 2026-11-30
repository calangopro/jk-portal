import "server-only";
import { unstable_cache } from "next/cache";
import type { SupabaseClient } from "@supabase/supabase-js";
import { PRAZOS_DA_KOMMO, type AlertasDaKommo } from "@/lib/kommo/funil";
import type { SaudeDoColetor } from "@/lib/origem/anotado";
import { lerSaudeDoColetor } from "@/lib/origem/dados";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * Leituras pesadas que não dependem de quem pergunta, guardadas por um minuto no servidor (cartão 79).
 *
 * Medido em 30/11/2026: o banco roda numa máquina pequena e passa boa parte do tempo trazendo do disco a memória
 * que foi para o swap. A mesma conta dos alertas da Kommo levou 1,8 s numa chamada e 10 ms na seguinte. Cada tela
 * que chamava essas funções a cada visita (Visão geral, Hoje, Funil, Tráfego) acordava o banco de novo. Guardadas,
 * elas rodam no máximo uma vez por minuto, seja quantas telas forem abertas.
 *
 * REGRA: quem chama já conferiu o acesso da pessoa (pela área do perfil, a mesma tabela `acessos_por_papel` que o
 * banco usa). A leitura guardada roda com a chave de serviço, então NUNCA chame isto sem conferir antes.
 *
 * Erro não entra no cache: a função de dentro lança, e a de fora devolve o caminho antigo (a leitura com a sessão
 * da pessoa). Senão um soluço do banco ficaria guardado por um minuto.
 */
const GUARDAR_POR = 60;

const alertasGuardados = unstable_cache(
  async (): Promise<AlertasDaKommo> => {
    const { data, error } = await createAdminClient().rpc("kommo_alertas", {
      p_atencao_min: PRAZOS_DA_KOMMO.atencao,
      p_ruim_min: PRAZOS_DA_KOMMO.ruim,
    });
    if (error) throw new Error(error.message);
    // Nulo com a chave de serviço quer dizer que a função do banco ainda não aceita a chave (migration 0247 fora do
    // ar, ou refeita sem a linha dela): lança para cair no caminho da sessão, sem guardar o nulo.
    if (!data) throw new Error("kommo_alertas sem resposta para a chave de serviço");
    return data as AlertasDaKommo;
  },
  ["painel-kommo-alertas-v1"],
  { revalidate: GUARDAR_POR },
);

/** Alertas da Kommo (esperando vendedor, cliente sem resposta). Só depois de conferir `vendas` ou diretoria. */
export async function alertasDaKommoGuardados(db: SupabaseClient): Promise<AlertasDaKommo | null> {
  try {
    return await alertasGuardados();
  } catch (e) {
    console.error("[guardados] kommo_alertas:", e instanceof Error ? e.message : e);
    const { data, error } = await db.rpc("kommo_alertas", { p_atencao_min: PRAZOS_DA_KOMMO.atencao, p_ruim_min: PRAZOS_DA_KOMMO.ruim });
    if (error) console.error("[guardados] kommo_alertas pela sessão:", error.message);
    return (data ?? null) as AlertasDaKommo | null;
  }
}

const coletorGuardado = unstable_cache(
  async (): Promise<SaudeDoColetor> => {
    const r = await lerSaudeDoColetor(createAdminClient());
    if (!r) throw new Error("saude_do_coletor falhou");
    return r;
  },
  ["painel-saude-do-coletor-v1"],
  { revalidate: GUARDAR_POR },
);

/** Saúde do coletor de origem (a leitura mais lenta de Tráfego). Só depois de conferir a área `trafego`. */
export async function saudeDoColetorGuardada(db: SupabaseClient): Promise<SaudeDoColetor | null> {
  try {
    return await coletorGuardado();
  } catch (e) {
    console.error("[guardados] saude_do_coletor:", e instanceof Error ? e.message : e);
    return lerSaudeDoColetor(db);
  }
}
