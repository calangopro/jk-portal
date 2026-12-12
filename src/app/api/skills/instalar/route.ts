import { identificar } from "@/lib/conector/chaves";
import { origemPublica } from "@/lib/conector/base";
import { BASE_PATH } from "@/lib/seo/base-path";
import { createAdminClient } from "@/lib/supabase/admin";
import { lerSkills, linksDasSkills } from "@/lib/skills/dados";
import { lerFiltro, scriptDeErro, scriptDeInstalar } from "@/lib/skills/instalar";

/**
 * O comando de instalar as skills da JK (cartão 149):
 *
 *   curl -fsSL -H "Authorization: Bearer jk_..." https://www.jkaliancas.com.br/guias/api/skills/instalar | sh
 *
 * A chave é a do conector, de cada pessoa (/admin/conector), e vale para quem
 * pode usar o conector. A resposta é um script de shell com links assinados de
 * dez minutos para cada zip. Erro também responde 200 com um script que diz o
 * erro e sai com 1: com `curl -fsS | sh`, um 401 terminaria calado.
 * `?so=jk-criativos,jkaliancas-feed` instala só essas.
 */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const VALIDADE = 10 * 60;

const shell = (corpo: string) =>
  new Response(corpo, { status: 200, headers: { "content-type": "text/x-shellscript; charset=utf-8", "cache-control": "no-store" } });

export async function GET(req: Request) {
  const quem = await identificar(req);
  if ("erro" in quem) return shell(scriptDeErro(quem.erro));

  const db = createAdminClient();
  let skills;
  try {
    skills = await lerSkills(db);
  } catch {
    return shell(scriptDeErro("o painel não conseguiu ler a lista agora. Tente de novo em um minuto."));
  }
  const so = lerFiltro(new URL(req.url).searchParams.get("so"));
  if (so) skills = skills.filter((s) => so.includes(s.nome));
  if (!skills.length) return shell(scriptDeErro(so ? "nenhuma skill com esse nome." : "o painel ainda não tem skills."));

  const links = await linksDasSkills(db, skills, VALIDADE);
  const painel = `${origemPublica(req)}${BASE_PATH}`;
  return shell(scriptDeInstalar(skills.flatMap((s) => (links.has(s.nome) ? [{ nome: s.nome, url: links.get(s.nome)!, sha256: s.sha256 }] : [])), painel));
}
