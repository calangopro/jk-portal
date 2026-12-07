"use server";

import { revalidatePath } from "next/cache";
import { ehAdmin } from "@/lib/auth/acessos";
import { requireArea } from "@/lib/auth/session";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  decidirCriativo, editarFicha, gravarCriativo, marcarNoGerenciador, prepararArquivos,
  type ArquivoEnviado, type EnvioDeArquivo, type Resultado,
} from "@/lib/trafego/criativos-dados";

/**
 * As ações dos criativos para aprovar. Subir, mudar a ficha e marcar que foi
 * para o Gerenciador pedem a área `trafego`; aprovar e recusar são da
 * diretoria (administrador, dono e GM). Nada aqui sobe anúncio no Meta: quem
 * sobe é a pessoa, com o arquivo baixado daqui.
 */

const atualizar = () => revalidatePath("/admin/trafego/criativos");
const SO_DIRETORIA = { ok: false as const, erro: "Aprovar e recusar é da diretoria." };

export async function preparar(
  id: string,
  arquivos: { mime: string; tamanho: number; proporcao: string; ordem?: number }[],
): Promise<Resultado<{ envios: EnvioDeArquivo[] }>> {
  await requireArea("trafego");
  return prepararArquivos(createAdminClient(), String(id ?? ""), Array.isArray(arquivos) ? arquivos : []);
}

export async function enviar(
  id: string,
  ficha: Record<string, unknown>,
  arquivos: ArquivoEnviado[],
  substitui: string | null,
): Promise<Resultado<{ id: string }>> {
  const perfil = await requireArea("trafego");
  const r = await gravarCriativo(createAdminClient(), { id: String(id ?? ""), autor: perfil.id, ficha: ficha ?? {}, arquivos: arquivos ?? [], substitui: substitui || null });
  if (r.ok) atualizar();
  return r;
}

export async function editar(id: string, ficha: Record<string, unknown>): Promise<Resultado> {
  await requireArea("trafego");
  const r = await editarFicha(createAdminClient(), String(id ?? ""), ficha ?? {});
  if (r.ok) atualizar();
  return r;
}

export async function decidir(id: string, decisao: Record<string, unknown>): Promise<Resultado> {
  const perfil = await requireArea("trafego");
  if (!ehAdmin(perfil.role)) return SO_DIRETORIA;
  const r = await decidirCriativo(createAdminClient(), perfil.id, String(id ?? ""), decisao ?? {});
  if (r.ok) atualizar();
  return r;
}

export async function noGerenciador(id: string, sim: boolean): Promise<Resultado> {
  const perfil = await requireArea("trafego");
  const r = await marcarNoGerenciador(createAdminClient(), perfil.id, String(id ?? ""), sim === true);
  if (r.ok) atualizar();
  return r;
}
