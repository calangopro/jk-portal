import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { IMPOSTO_DA_FATURA } from "../painel/premissas";
import { hojeEmSaoPaulo, somarDias } from "../vendas/periodo";
import { ehTurbinado, montarTurbinados, redeDoTurbinado, textoDoTurbinado, type LinhaDoTurbinado, type PostDoTurbinado, type ResumoDosTurbinados } from "./turbinados";

/**
 * A leitura dos turbinados (cartão 144). Recebe o cliente de SERVIÇO: quem
 * chama já conferiu a área `redes` (a tela, por `requireArea`; o conector, por
 * `exigirArea`). É preciso porque `anuncios_itens` só abre para a área
 * `tráfego`, e quem cuida das redes não tem essa área. Daqui só sai a linha de
 * campanha cujo nome é de turbinado, nunca o resto da conta de anúncios.
 */

/** Quanto para trás procurar turbinado: o mês passado inteiro entra, para o que começou no fim dele. */
const DIAS_PARA_TRAS = 62;

export async function lerTurbinados(db: SupabaseClient, agora: Date = new Date()): Promise<ResumoDosTurbinados | null> {
  const hoje = hojeEmSaoPaulo(agora);
  const desde = somarDias(hoje, -DIAS_PARA_TRAS);

  const { data: itens, error } = await db
    .from("anuncios_itens")
    .select("dia, item_id, nome, ativo, gasto, impressoes, cliques")
    .eq("plataforma", "meta")
    .eq("nivel", "campanha")
    .gte("dia", desde)
    .or("nome.ilike.%do Instagram%,nome.ilike.%do Facebook%")
    .order("dia")
    .limit(5000);
  if (error) {
    console.error("[redes] turbinados:", error.message);
    return null;
  }
  const linhas = ((itens ?? []) as LinhaDoTurbinado[])
    .filter((l) => ehTurbinado(l.nome))
    .map((l) => ({ ...l, gasto: Number(l.gasto), impressoes: Number(l.impressoes), cliques: Number(l.cliques) }));

  const inicio = linhas.length ? linhas.map((l) => l.dia).sort()[0] : hoje;
  // O post de cada turbinado, procurado pelo começo da legenda que o nome traz.
  // Procurar por texto, e não numa lista dos últimos posts, acha também o post
  // antigo (os primeiros turbinados eram de setembro) no meio dos stories.
  const alvos = new Map<string, { texto: string; rede: string }>();
  for (const l of linhas) {
    const texto = textoDoTurbinado(l.nome);
    if (texto.length >= 8) alvos.set(`${redeDoTurbinado(l.nome)}|${texto}`, { texto, rede: redeDoTurbinado(l.nome) });
  }
  const escapar = (t: string) => t.replace(/[\\%_]/g, (c) => `\\${c}`);
  const [contas, ...achados] = await Promise.all([
    db.from("redes_contas").select("id, rede").eq("rede", "instagram").neq("status", "desligada"),
    ...[...alvos.values()].map((a) =>
      db
        .from("redes_publicacoes")
        .select("id, rede, legenda, link, miniatura_url, publicado_em")
        .eq("rede", a.rede)
        .ilike("legenda", `${escapar(a.texto)}%`)
        .order("publicado_em", { ascending: false })
        .limit(5),
    ),
  ]);
  const posts = { data: achados.flatMap((r) => (r.data ?? []) as PostDoTurbinado[]) };
  const idsDoInstagram = ((contas.data ?? []) as { id: string }[]).map((c) => c.id);
  const seguidores = idsDoInstagram.length
    ? await db.from("redes_contas_dia").select("dia, seguidores").in("conta_id", idsDoInstagram).gte("dia", somarDias(inicio, -9)).order("dia")
    : { data: [] };

  return montarTurbinados({
    linhas,
    posts: (posts.data ?? []) as PostDoTurbinado[],
    seguidores: (seguidores.data ?? []) as { dia: string; seguidores: number | null }[],
    hoje,
    imposto: IMPOSTO_DA_FATURA.meta ?? 0,
  });
}
