"use server";

import { revalidatePath } from "next/cache";
import { ehAdmin } from "@/lib/auth/acessos";
import { requireArea } from "@/lib/auth/session";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import {
  aplicarMudanca, lerAlteracoes, lerItemNaPlataforma, type Alteracao, type ItemPedido, type Leitura, type Resultado,
} from "@/lib/trafego/gerenciar";
import type { Acao } from "@/lib/trafego/gerenciar-regras";

/**
 * As portas da gaveta de gerenciar (cartão 115). Ver todo mundo da área
 * `trafego` vê; MUDAR é de quem compra mídia: o nível tráfego e a diretoria
 * (administrador, dono e GM). O gerente vê a tela e não pausa campanha.
 */

async function podeMudar() {
  const perfil = await requireArea("trafego");
  return { perfil, pode: ehAdmin(perfil.role) || perfil.role === "trafego" };
}

export async function lerParaGerenciar(item: ItemPedido): Promise<{ leitura: Leitura; historico: Alteracao[]; podeMudar: boolean }> {
  const { pode } = await podeMudar();
  const [leitura, historico] = await Promise.all([
    lerItemNaPlataforma(createAdminClient(), item),
    lerAlteracoes(await createClient(), item.plataforma, item.id, 8),
  ]);
  return { leitura, historico, podeMudar: pode };
}

export async function mudarAnuncio(item: ItemPedido, acao: Acao, valor?: number): Promise<Resultado> {
  const { perfil, pode } = await podeMudar();
  if (!pode) return { estado: "invalida", mensagem: "Seu nível vê as campanhas, mas quem muda é o tráfego ou a diretoria." };
  const r = await aplicarMudanca(createAdminClient(), { id: perfil.id, nome: perfil.fullName || perfil.email || "" }, item, acao, valor);
  if (r.estado === "ok" || r.estado === "nao_pegou") revalidatePath("/admin/trafego/campanhas");
  return r;
}
