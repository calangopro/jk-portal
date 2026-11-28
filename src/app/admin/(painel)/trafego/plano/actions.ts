"use server";

import { revalidatePath } from "next/cache";
import { requireArea } from "@/lib/auth/session";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  arquivarPendencia, criarPendencia, editarPeca, marcarPendencia, mudarEstadoDaPeca, salvarPecas, type Resultado,
} from "@/lib/trafego/plano-dados";
import type { PecaSugerida } from "@/lib/trafego/plano";

/**
 * As ações do plano de criativos. Pedem a área `trafego` e chamam o núcleo
 * (`lib/trafego/plano-dados.ts`). Nada aqui mexe em campanha no Meta ou no
 * Google: o plano é o roteiro, quem sobe o anúncio é a pessoa.
 */

const atualizar = () => revalidatePath("/admin/trafego/plano");

export async function salvar(mes: string, pecas: PecaSugerida[]): Promise<Resultado<{ gravadas: number; puladas: number }>> {
  const perfil = await requireArea("trafego");
  const r = await salvarPecas(createAdminClient(), perfil.id, String(mes ?? ""), pecas);
  if (r.ok) atualizar();
  return r;
}

export async function mudarEstado(id: string, estado: string): Promise<Resultado> {
  const perfil = await requireArea("trafego");
  const r = await mudarEstadoDaPeca(createAdminClient(), perfil.id, String(id ?? ""), String(estado ?? ""));
  if (r.ok) atualizar();
  return r;
}

export async function editar(id: string, dados: { gancho?: string; notas?: string }): Promise<Resultado> {
  await requireArea("trafego");
  const r = await editarPeca(createAdminClient(), String(id ?? ""), dados ?? {});
  if (r.ok) atualizar();
  return r;
}

export async function marcar(id: string, feita: boolean): Promise<Resultado> {
  const perfil = await requireArea("trafego");
  const r = await marcarPendencia(createAdminClient(), perfil.id, String(id ?? ""), feita === true);
  if (r.ok) atualizar();
  return r;
}

export async function criar(grupo: string, titulo: string): Promise<Resultado> {
  const perfil = await requireArea("trafego");
  const r = await criarPendencia(createAdminClient(), perfil.id, String(grupo ?? ""), String(titulo ?? ""));
  if (r.ok) atualizar();
  return r;
}

export async function arquivar(id: string): Promise<Resultado> {
  await requireArea("trafego");
  const r = await arquivarPendencia(createAdminClient(), String(id ?? ""));
  if (r.ok) atualizar();
  return r;
}
