"use server";

import { revalidatePath } from "next/cache";
import { requireArea } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";

/**
 * Cartão 104: a venda por fora que parecia repetida foi conferida. Some do
 * "Para conferir". A área é conferida aqui e de novo na função do banco.
 */
export async function conferirVendaPorFora(id: string): Promise<{ ok: true } | { ok: false; erro: string }> {
  await requireArea("vendas");
  if (!/^[0-9a-f-]{36}$/i.test(String(id ?? ""))) return { ok: false, erro: "Não achei esta venda." };
  const { data, error } = await (await createClient()).rpc("venda_avulsa_conferida", { p_id: id });
  if (error) {
    console.error("[vendedores] venda_avulsa_conferida:", error.message);
    return { ok: false, erro: "Não deu para marcar agora. Tente de novo em alguns segundos." };
  }
  const r = (data ?? {}) as { ok?: boolean; motivo?: string };
  if (!r.ok) return { ok: false, erro: r.motivo === "sem_acesso" ? "Sua conta não confere vendas." : "Esta venda já foi conferida." };
  revalidatePath("/admin/vendedores");
  return { ok: true };
}
