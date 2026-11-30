import { notFound, redirect } from "next/navigation";
import { SEM_ACESSO, requireSessao } from "@/lib/auth/session";
import { lerGarantiaParaImprimir } from "@/lib/garantia/dados";
import { lerCodigo } from "@/lib/garantia/garantia";
import { qrEmSvg } from "@/lib/qrcode/arte";
import { absoluteUrl } from "@/lib/seo/site";
import { createClient } from "@/lib/supabase/server";
import { FORMATOS, ImpressaoDaGarantia, type Formato } from "./Impressao";

export const metadata = { title: "Cartão de garantia" };



/**
 * O cartão de garantia para imprimir (cartão 65): tamanho de cartão de visita
 * (85 x 55 mm), com o QR que abre a garantia e o código por extenso, para quem
 * prefere digitar. Fica fora da moldura do painel: a página é só o cartão.
 *
 * O cartão não leva nome, telefone nem gravação: ele sai da loja dentro da
 * caixinha, e quem o achar no chão vê só o que a página pública mostra.
 */
export default async function CartaoDeGarantiaPage({ params, searchParams }: { params: Promise<{ codigo: string }>; searchParams: Promise<{ formato?: string }> }) {
  const quem = await requireSessao();
  if (!quem.areas.includes("fabrica") && !quem.areas.includes("lancar_venda")) redirect(SEM_ACESSO);
  const codigo = lerCodigo((await params).codigo);
  if (!codigo) notFound();
  const g = await lerGarantiaParaImprimir(await createClient(), codigo);
  if (!g) notFound();
  const endereco = absoluteUrl(`/garantia/${g.codigo}`);
  const qr = await qrEmSvg(endereco);
  const pedido = (await searchParams).formato;
  const formato: Formato = pedido && pedido in FORMATOS ? (pedido as Formato) : "adesivo";

  return <ImpressaoDaGarantia g={g} qr={qr} endereco={endereco} formato={formato} />;
}
