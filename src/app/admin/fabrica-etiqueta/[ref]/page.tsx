import { notFound } from "next/navigation";
import { requireArea } from "@/lib/auth/session";
import { lerEtiqueta } from "@/lib/fabrica/etiqueta-dados";
import { Etiqueta } from "./Etiqueta";

export const metadata = { title: "Etiqueta de envio" };
// O endereço do pedido da loja é lido na Tray a cada abertura e nunca guardado.
export const dynamic = "force-dynamic";

/**
 * A etiqueta de envio de um trabalho da fábrica (cartão 125), em 10 x 15 cm,
 * o tamanho das impressoras térmicas de etiqueta. Fica fora da moldura do
 * painel, como o cartão de garantia: a página é só a etiqueta.
 *
 * Só para a área `fabrica`, que é quem despacha: a página mostra o endereço
 * do cliente. O remetente a fábrica escreve uma vez e fica guardado no
 * computador da bancada.
 */
export default async function EtiquetaPage({ params }: { params: Promise<{ ref: string }> }) {
  await requireArea("fabrica");
  const ref = decodeURIComponent((await params).ref);
  const dados = await lerEtiqueta(ref);
  if (!dados) notFound();
  return <Etiqueta dados={dados} />;
}
