import { notFound, redirect } from "next/navigation";
import { SEM_ACESSO, requireSessao } from "@/lib/auth/session";
import { lerFilaDaFabrica } from "@/lib/fabrica/dados";
import { qrEmSvg } from "@/lib/qrcode/arte";
import { absoluteUrl } from "@/lib/seo/site";
import { createClient } from "@/lib/supabase/server";
import { hojeEmSaoPaulo } from "@/lib/vendas/periodo";
import { OsImpressa } from "./OsImpressa";

export const metadata = { title: "OS impressa" };
export const dynamic = "force-dynamic";

/**
 * A OS impressa da fábrica (cartão 131), em 10 x 15 cm, a etiqueta que vai
 * junto do trabalho a partir da separação: o número grande, a loja, o prazo,
 * cada peça com numeração, material, pedras e o texto da gravação por local,
 * e um QR que abre o trabalho na fila. Uma OS por página; várias de uma vez
 * separadas por vírgula no endereço (o botão "Imprimir as OS" da separação).
 *
 * Fora da moldura do painel, como a etiqueta de envio. A leitura é a MESMA
 * fila da tela, com a sessão de quem abriu: o banco confere a área.
 */
export default async function OsImpressaPage({ params }: { params: Promise<{ refs: string }> }) {
  const quem = await requireSessao();
  if (!quem.areas.includes("fabrica") && !quem.areas.includes("lancar_venda")) redirect(SEM_ACESSO);
  const refs = decodeURIComponent((await params).refs)
    .split(",")
    .map((r) => r.trim())
    .filter((r) => /^(\d{1,12}|[va][0-9a-f-]{36})$/i.test(r))
    .slice(0, 40);
  if (!refs.length) notFound();

  const fila = await lerFilaDaFabrica(await createClient(), 120);
  if (!fila) throw new Error("Não deu para ler a fila da fábrica agora. Tente de novo.");
  const porRef = new Map(fila.pedidos.map((p) => [p.ref.toLowerCase(), p]));
  const achados = refs.map((r) => porRef.get(r.toLowerCase())).filter((p): p is NonNullable<typeof p> => Boolean(p));
  if (!achados.length) notFound();

  const os = await Promise.all(
    achados.map(async (p) => ({ pedido: p, qr: await qrEmSvg(absoluteUrl(`/admin/fabrica?busca=${encodeURIComponent(p.os ? String(p.os) : p.ref)}`)) })),
  );
  return <OsImpressa lista={os} etapas={fila.etapas} hoje={hojeEmSaoPaulo()} faltaram={refs.length - achados.length} />;
}
