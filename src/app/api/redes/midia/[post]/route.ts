import { NextResponse } from "next/server";
import { getSessionProfile } from "@/lib/auth/session";
import { pacoteDoPost } from "@/lib/redes/baixar-dados";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * A lista de arquivos de um post do painel, para o "Baixar post": nome com que
 * cada um cai no aparelho, tipo, tamanho e o endereço público. Só quem tem a
 * área `redes`.
 */
export const dynamic = "force-dynamic";

export async function GET(_: Request, { params }: { params: Promise<{ post: string }> }) {
  const perfil = await getSessionProfile();
  if (!perfil || !perfil.isActive) return NextResponse.json({ erro: "Sua sessão acabou. Entre de novo no painel." }, { status: 401 });
  if (!perfil.areas.includes("redes")) return NextResponse.json({ erro: "Seu acesso não abre o Social Media." }, { status: 403 });
  const { post } = await params;
  const pacote = await pacoteDoPost(createAdminClient(), post);
  if (!pacote) return NextResponse.json({ erro: "Post não encontrado." }, { status: 404 });
  return NextResponse.json(pacote, { headers: { "cache-control": "no-store" } });
}
