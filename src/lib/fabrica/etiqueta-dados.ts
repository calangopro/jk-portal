import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { clienteDaLoja } from "@/lib/tray/lojas";
import { lerEntrega, type Entrega } from "./etapas";
import { enderecoDaTray, enderecoEscrito, type EnderecoDaEtiqueta } from "./etiqueta";

/**
 * Lê o que a etiqueta de envio precisa (cartão 125). Só é chamada pela página
 * da etiqueta, DEPOIS de ela conferir a área `fabrica`; por isso usa a chave de
 * serviço, como a garantia.
 *
 * O pedido da loja tem o endereço lido na Tray na hora (`pedidoCompleto`, a
 * mesma rota homologada da leitura dos pedidos) e nada é gravado. A OS aberta
 * à mão a partir de um pedido da loja, sem endereço próprio, usa o do pedido.
 */
export type DadosDaEtiqueta = {
  ref: string;
  os: number | null;
  pedido: number | null;
  entrega: Entrega | null;
  rastreio: string | null;
  endereco: EnderecoDaEtiqueta | null;
  /** Por que não há endereço, quando não há. */
  motivo: string | null;
};

const SEM_ENDERECO_NA_TRAY = "A Tray não devolveu o endereço de entrega deste pedido. Confira no painel da loja.";

async function daTray(pedido: number): Promise<{ endereco: EnderecoDaEtiqueta | null; motivo: string | null }> {
  const cliente = await clienteDaLoja(createAdminClient(), "jk");
  if (!cliente) return { endereco: null, motivo: "A loja não está autorizada para leitura pela API. Copie o endereço do painel da Tray." };
  try {
    const endereco = enderecoDaTray(await cliente.pedidoCompleto(pedido));
    return { endereco, motivo: endereco ? null : SEM_ENDERECO_NA_TRAY };
  } catch {
    return { endereco: null, motivo: "Não deu para ler o pedido na Tray agora. Tente de novo em alguns segundos." };
  }
}

export async function lerEtiqueta(ref: string): Promise<DadosDaEtiqueta | null> {
  const db = createAdminClient();

  if (/^\d{1,12}$/.test(ref)) {
    const pedido = Number(ref);
    const [{ data: t }, { data: f }] = await Promise.all([
      db.from("tray_pedidos").select("pedido, frete_tipo, envio_codigo").eq("pedido", pedido).maybeSingle(),
      db.from("fabrica_pedidos").select("os, rastreio").eq("pedido", pedido).maybeSingle(),
    ]);
    if (!t) return null;
    const entrega = lerEntrega(t.frete_tipo as string | null);
    const lido = entrega?.tipo === "retirada" ? { endereco: null, motivo: null } : await daTray(pedido);
    return {
      ref, pedido, os: (f?.os as number | null) ?? null, entrega,
      rastreio: (f?.rastreio as string | null) || (t.envio_codigo as string | null) || null,
      ...lido,
    };
  }

  const venda = /^v(\d{1,12})$/.exec(ref);
  if (venda) {
    const id = Number(venda[1]);
    const [{ data: v }, { data: p }, { data: f }] = await Promise.all([
      db.from("vendas_avulsas").select("cliente_nome").eq("id", id).maybeSingle(),
      db.from("vendas_producao").select("entrega, endereco, cidade, uf").eq("venda", id).maybeSingle(),
      db.from("fabrica_pedidos").select("os, rastreio").eq("venda", id).maybeSingle(),
    ]);
    if (!v || !p) return null;
    const entrega = lerEntrega(p.entrega as string | null);
    const endereco = enderecoEscrito(v.cliente_nome as string | null, p.endereco as string | null, p.cidade as string | null, p.uf as string | null);
    return {
      ref, pedido: null, os: (f?.os as number | null) ?? null, entrega, rastreio: (f?.rastreio as string | null) ?? null, endereco,
      motivo: endereco || entrega?.tipo === "retirada" ? null : "Quem lançou a venda não escreveu o endereço de entrega.",
    };
  }

  const avulso = /^a([0-9a-f-]{36})$/i.exec(ref);
  if (avulso) {
    const id = avulso[1];
    const [{ data: a }, { data: f }] = await Promise.all([
      db.from("fabrica_avulsos").select("cliente_nome, entrega, endereco, cidade, uf, pedido_origem").eq("id", id).maybeSingle(),
      db.from("fabrica_pedidos").select("os, rastreio").eq("avulso", id).maybeSingle(),
    ]);
    if (!a) return null;
    const entrega = lerEntrega(a.entrega as string | null);
    const base = { ref, pedido: (a.pedido_origem as number | null) ?? null, os: (f?.os as number | null) ?? null, entrega, rastreio: (f?.rastreio as string | null) ?? null };
    const escrito = enderecoEscrito(a.cliente_nome as string | null, a.endereco as string | null, a.cidade as string | null, a.uf as string | null);
    if (escrito || entrega?.tipo === "retirada") return { ...base, endereco: escrito, motivo: null };
    if (a.pedido_origem) return { ...base, ...(await daTray(Number(a.pedido_origem))) };
    return { ...base, endereco: null, motivo: "A OS não tem endereço de entrega." };
  }

  return null;
}
