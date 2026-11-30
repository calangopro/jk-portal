import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { ehEnderecoNosso } from "./armazenamento";
import { dataDoPost, montarPacote, slugDoPost, type PacoteParaBaixar } from "./baixar";
import type { Midia } from "./tipos";

/**
 * A leitura do "Baixar post": as mídias de um post do painel, na ordem. Recebe
 * o cliente com a chave de serviço, DEPOIS de a área `redes` ser conferida.
 *
 * Só sai mídia que mora no armazenamento do painel (R2 ou balde `redes`): a
 * rota que entrega o arquivo nunca busca endereço de fora, então um post com
 * mídia estranha fica sem ela em vez de virar porta para qualquer site.
 *
 * Story de sequência: depois de liberada, cada story é um post com a mesma
 * `sequencia`, e o pacote leva todos eles em ordem, porque a social media
 * posta a sequência inteira.
 */

type PostCru = { id: string; titulo: string | null; legenda: string; midias: unknown; publicado_em: string | null; agendado_para: string | null; criado_em: string; sequencia: string | null; ordem: number | null };
const CAMPOS = "id, titulo, legenda, midias, publicado_em, agendado_para, criado_em, sequencia, ordem";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const midiasDe = (p: { midias: unknown }): Midia[] => (Array.isArray(p.midias) ? (p.midias as Midia[]) : []);

export async function pacoteDoPost(admin: SupabaseClient, postId: string): Promise<PacoteParaBaixar | null> {
  if (!UUID.test(postId)) return null;
  const { data } = await admin.from("redes_posts").select(CAMPOS).eq("id", postId).maybeSingle();
  const post = data as PostCru | null;
  if (!post) return null;

  let partes: PostCru[] = [post];
  if (post.sequencia) {
    const { data: irmaos } = await admin.from("redes_posts").select(CAMPOS).eq("sequencia", post.sequencia).order("ordem").limit(50);
    if (irmaos?.length) partes = irmaos as PostCru[];
  }

  const nossas = await Promise.all(partes.map(async (p) => ({ midias: (await Promise.all(midiasDe(p).map(async (m) => ((await ehEnderecoNosso(admin, m.url)) ? m : null)))).filter((m): m is Midia => m !== null) })));
  const primeiro = partes[0];
  return montarPacote(post.id, nossas, { data: dataDoPost(primeiro.publicado_em ?? primeiro.agendado_para ?? primeiro.criado_em), slug: slugDoPost(primeiro.titulo, primeiro.legenda) });
}

/**
 * O post do painel que gerou uma publicação lida da rede, se houver (pelo
 * envio). Publicação feita fora do painel não tem: as mídias dela moram na
 * rede, em endereço que expira, e ficam de fora do "Baixar post".
 */
export async function postDaPublicacao(admin: SupabaseClient, publicacaoId: string): Promise<{ id: string; quantas: number } | null> {
  if (!UUID.test(publicacaoId)) return null;
  const { data: pub } = await admin.from("redes_publicacoes").select("envio_id").eq("id", publicacaoId).maybeSingle();
  if (!pub?.envio_id) return null;
  const { data: envio } = await admin.from("redes_envios").select("post_id, redes_posts(midias)").eq("id", pub.envio_id).maybeSingle();
  const post = envio as { post_id: string; redes_posts: { midias: unknown } | null } | null;
  if (!post?.post_id) return null;
  return { id: post.post_id, quantas: midiasDe(post.redes_posts ?? { midias: [] }).length };
}
