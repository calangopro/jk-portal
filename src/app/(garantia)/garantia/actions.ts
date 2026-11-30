"use server";

import { acharGarantia, type GarantiaAchada } from "@/lib/garantia/dados";

/** A busca da página do QR único (cartão 128). Sem sessão: a trava de tentativas mora no banco. */
export async function achar(telefone: string, numero: string): Promise<GarantiaAchada> {
  const tel = String(telefone ?? "").replace(/\D/g, "").slice(0, 15);
  const num = String(numero ?? "").replace(/\D/g, "").slice(0, 12);
  if (tel.length < 10 || !num) return { ok: false, motivo: "formato" };
  return acharGarantia(tel, num);
}
