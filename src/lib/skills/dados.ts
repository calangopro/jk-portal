import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * As skills da JK no banco (cartão 149, 0259). A lista mora em `skills`, sem
 * policy, e os zips no balde PRIVADO `skills`: o repositório é público e as
 * skills trazem o método de trabalho da casa. Só a chave de serviço lê, e
 * quem chama confere antes quem está pedindo (a chave `jk_` ou a sessão).
 */

export const BALDE_DE_SKILLS = "skills";

export type Skill = {
  nome: string;
  descricao: string;
  versao: number;
  arquivos: number;
  tamanho: number;
  sha256: string;
  caminho: string;
  atualizadoEm: string;
  atualizadoPor: string | null;
};

export async function lerSkills(db: SupabaseClient): Promise<Skill[]> {
  const { data, error } = await db
    .from("skills")
    .select("nome, descricao, versao, arquivos, tamanho, sha256, caminho, atualizado_em, profiles:atualizado_por(full_name)")
    .eq("ativa", true)
    .order("nome");
  if (error) throw new Error(`Não deu para ler as skills: ${error.message}`);
  return (data ?? []).map((l) => {
    const p = l.profiles as unknown as { full_name: string | null } | null;
    return {
      nome: l.nome,
      descricao: l.descricao,
      versao: l.versao,
      arquivos: l.arquivos,
      tamanho: Number(l.tamanho),
      sha256: l.sha256,
      caminho: l.caminho,
      atualizadoEm: l.atualizado_em,
      atualizadoPor: p?.full_name ?? null,
    };
  });
}

/** Link assinado de cada zip. `baixarComo` põe o nome do arquivo no download do navegador. */
export async function linksDasSkills(
  db: SupabaseClient,
  skills: Skill[],
  segundos: number,
  baixarComo = false,
): Promise<Map<string, string>> {
  const links = new Map<string, string>();
  await Promise.all(
    skills.map(async (s) => {
      const { data } = await db.storage
        .from(BALDE_DE_SKILLS)
        .createSignedUrl(s.caminho, segundos, baixarComo ? { download: `${s.nome}.zip` } : undefined);
      if (data?.signedUrl) links.set(s.nome, data.signedUrl);
    }),
  );
  return links;
}

export const tamanhoLegivel = (bytes: number) =>
  bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1).replace(".", ",")} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;
