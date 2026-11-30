import { after, NextResponse, type NextRequest } from "next/server";
import { COOKIE_DO_VISITANTE, daCasa, visitanteDoCookie } from "@/lib/origem/registrar";
import { lerResposta } from "@/lib/origem/respostas";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * A resposta de "Onde você conheceu a JK?", vinda da página de obrigado da loja
 * (o coletor `o.js`, cartão 118).
 *
 * PÚBLICA, e desconfiada como `/api/origem`: só aceita pedido de página nossa,
 * corpo pequeno e uma das respostas da lista. Grava com o visitante do cookie,
 * e a resposta só VALE quando esse visitante é o que a loja viu fazer o pedido
 * (`respostas_validas`, 0225). Quem forjar à mão grava uma resposta que nunca
 * aparece. A primeira resposta de cada visitante para o pedido é a que fica.
 */

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  const vazio = () => new NextResponse(null, { status: 204, headers: { "cache-control": "no-store" } });

  const origem = request.headers.get("origin") ?? request.headers.get("referer");
  let host = "";
  try {
    host = origem ? new URL(origem).host : "";
  } catch {
    // Cabeçalho torto é o mesmo que cabeçalho ausente.
  }
  if (!host || !daCasa(host)) return vazio();

  const visitante = visitanteDoCookie(request.cookies.get(COOKIE_DO_VISITANTE)?.value);
  if (!visitante) return vazio();

  const texto = await request.text().catch(() => "");
  if (!texto || texto.length > 300) return vazio();
  let corpo: { p?: unknown; r?: unknown };
  try {
    corpo = JSON.parse(texto) as { p?: unknown; r?: unknown };
  } catch {
    return vazio();
  }
  const pedido = /^\d{1,10}$/.test(String(corpo?.p ?? "")) ? Number(corpo.p) : 0;
  const resposta = lerResposta(corpo?.r);
  if (!pedido || !resposta) return vazio();

  after(async () => {
    const { error } = await createAdminClient()
      .from("origem_respostas")
      .upsert({ pedido, visitante, resposta }, { onConflict: "pedido,visitante", ignoreDuplicates: true });
    if (error) console.error("[origem] resposta:", error.message);
  });
  return vazio();
}
