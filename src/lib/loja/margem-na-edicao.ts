import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { margemDepoisDoAnuncio, porcento, reais } from "@/lib/margem/calculo";
import { margensDoCatalogo } from "@/lib/margem/dados";
import type { EstadoNaLoja, Mudanca } from "./produto";

/**
 * Cartão 114: a edição de preço direto na loja passa a conferir a margem, como
 * a campanha já conferia. É AVISO, não trava: quem muda preço é a diretoria, e
 * ela pode ter motivo para vender abaixo da mínima (queima de estoque, brinde).
 *
 * Confere o preço cheio novo e, havendo promoção, o preço da promoção, com o
 * mesmo custo e os mesmos parâmetros da Margem (`margensDoCatalogo`). Sem
 * custo no painel, diz que não deu para conferir.
 */
const DE_PRECO = new Set(["preco", "promocional", "promocaoDe", "promocaoAte"]);

export async function avisosDeMargem(db: SupabaseClient, trayId: string, final: EstadoNaLoja, mudancas: Mudanca[]): Promise<string[]> {
  if (!mudancas.some((m) => DE_PRECO.has(m.campo))) return [];
  const { data: produto } = await db.from("products").select("id, name").eq("tray_id", trayId).maybeSingle();
  if (!produto) return ["Este produto ainda não está no catálogo do painel: não deu para conferir a margem do preço novo."];
  const { efetivos, porProduto } = await margensDoCatalogo(db, [{ id: String(produto.id), nome: String(produto.name ?? ""), preco: final.preco, precoAntes: null, trayId }]);
  const custo = porProduto[String(produto.id)]?.custo ?? null;
  if (custo === null) return ["O produto não tem custo no painel: não deu para conferir a margem do preço novo. O custo se preenche na Margem."];

  const minima = efetivos.margemMinima;
  const linha = (rotulo: string, preco: number) => {
    const m = margemDepoisDoAnuncio(preco, custo, efetivos);
    const abaixo = minima !== null && m.fracao < minima;
    return {
      abaixo,
      texto: `${rotulo} (${reais(preco)}), a margem depois do anúncio fica em ${porcento(m.fracao)} (${reais(m.reais)})${abaixo ? `, abaixo da mínima de ${porcento(minima!)}` : ""}.`,
    };
  };
  const avisos: string[] = [];
  const cheio = linha("Com o preço novo", final.preco);
  if (cheio.abaixo || m(mudancas, "preco")) avisos.push(cheio.texto);
  if (final.promocional !== null && final.promocional > 0) {
    const promo = linha("Na promoção", final.promocional);
    avisos.push(promo.texto);
  }
  if (minima === null) avisos.push("A margem mínima não está preenchida na Margem: o painel mostra a margem, mas não diz se ela está abaixo do que a casa aceita.");
  return avisos;
}

const m = (mudancas: Mudanca[], campo: string) => mudancas.some((x) => x.campo === campo);
