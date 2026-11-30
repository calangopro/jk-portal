import { NextResponse } from "next/server";
import { getSessionProfile } from "@/lib/auth/session";
import { pacoteDoPost } from "@/lib/redes/baixar-dados";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * Entrega UM arquivo de um post do painel, pelo próprio domínio do painel.
 *
 * Existe para quando o navegador não consegue buscar direto no armazenamento
 * (a regra de CORS do R2 só abre para `www.jkaliancas.com.br`; prévia da
 * Vercel e servidor local ficam de fora). O endereço sai do BANCO, pelo número
 * do arquivo no post, e só se for do nosso armazenamento: quem chama nunca
 * escolhe a URL.
 *
 * O corpo passa em fluxo (stream), sem juntar o arquivo na memória da função:
 * vídeo pode ter centenas de MB.
 */
export const dynamic = "force-dynamic";
// Vídeo grande numa rede de celular demora: a função fica aberta enquanto o arquivo passa.
export const maxDuration = 300;

export async function GET(_: Request, { params }: { params: Promise<{ post: string; n: string }> }) {
  const perfil = await getSessionProfile();
  if (!perfil || !perfil.isActive) return NextResponse.json({ erro: "Sua sessão acabou. Entre de novo no painel." }, { status: 401 });
  if (!perfil.areas.includes("redes")) return NextResponse.json({ erro: "Seu acesso não abre o Social Media." }, { status: 403 });
  const { post, n } = await params;
  const pacote = await pacoteDoPost(createAdminClient(), post);
  const arquivo = pacote?.arquivos.find((a) => String(a.n) === n);
  if (!arquivo) return NextResponse.json({ erro: "Arquivo não encontrado." }, { status: 404 });

  let origem: Response;
  try {
    origem = await fetch(arquivo.url, { cache: "no-store", signal: AbortSignal.timeout(30_000) });
  } catch {
    return NextResponse.json({ erro: "O armazenamento não respondeu. Tente de novo." }, { status: 502 });
  }
  if (!origem.ok || !origem.body) return NextResponse.json({ erro: `O armazenamento não entregou o arquivo (HTTP ${origem.status}).` }, { status: 502 });

  const cabecalhos = new Headers({
    "content-type": arquivo.mime,
    "content-disposition": `attachment; filename="${arquivo.nome}"`,
    "cache-control": "private, no-store",
    "x-content-type-options": "nosniff",
  });
  const tamanho = origem.headers.get("content-length");
  if (tamanho) cabecalhos.set("content-length", tamanho);
  return new Response(origem.body, { status: 200, headers: cabecalhos });
}
