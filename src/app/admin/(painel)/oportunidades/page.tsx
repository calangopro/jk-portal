import { requireArea } from "@/lib/auth/session";
import { lerLojasFisicas, lerOportunidades } from "@/lib/clientes/dados";
import { DIAS_DO_AVISO, JANELAS, JANELA_PADRAO } from "@/lib/clientes/oportunidades";
import { MAIS } from "@/lib/clientes/prospeccao";
import { lerBaseDaListaDoDia, listaDoDia } from "@/lib/clientes/prospeccao-dados";
import { createClient } from "@/lib/supabase/server";
import { hojeEmSaoPaulo } from "@/lib/vendas/periodo";
import { desfazerContatoDaLista, marcar, registrarContatoDaLista } from "../clientes/actions";
import { TelaDeOportunidades } from "./Tela";

export const metadata = { title: "Oportunidades" };

/**
 * Oportunidades de venda, em duas abas.
 *
 * A LISTA DO DIA (cartão 106) é a fila de cada vendedor: as oportunidades com
 * data dos próximos dias mais as bases de prospecção (escada do casal,
 * contatos sem compra, conversas sem retorno na Kommo, prata para ouro). As
 * bases vêm de `base_da_prospeccao` (0215) e a conta é `prospeccao.ts`.
 *
 * POR DATA é a lista de antes: o que vence na janela escolhida. O banco separa
 * quem pode ter alguma coisa (`base_de_oportunidades`, 0069) e a decisão de
 * cada caso é de `oportunidades.ts`, que tem teste.
 *
 * Quem tem a área de lançar venda entra. O portal não manda mensagem a
 * cliente: a tela só traz o link que abre a conversa. O desenho mora em `Tela.tsx`.
 */
export default async function OportunidadesPage({
  searchParams,
}: {
  searchParams: Promise<{ aba?: string; dias?: string; de?: string; mais?: string }>;
}) {
  await requireArea("lancar_venda");
  const q = await searchParams;
  const aba = q.aba === "datas" ? "datas" : "lista";
  const pedido = Number(q.dias);
  const dias = JANELAS.includes(pedido) ? pedido : JANELA_PADRAO;
  const mais = Math.min(Math.max(Math.floor(Number(q.mais) / MAIS) * MAIS || 0, 0), 60);
  const hoje = hojeEmSaoPaulo();
  const [db, lojas] = await Promise.all([createClient(), lerLojasFisicas()]);

  if (aba === "datas") {
    const dados = await lerOportunidades(db, hoje, dias, lojas);
    return <TelaDeOportunidades aba="datas" dados={dados} dias={dias} marcar={marcar} />;
  }

  const oportunidades = await lerOportunidades(db, hoje, DIAS_DO_AVISO, lojas);
  const base = await lerBaseDaListaDoDia(db, hoje, oportunidades?.lista ?? []);
  let visto = "todos";
  if (base) {
    const ehVendedor = base.vendedores.some((v) => v.id === base.eu);
    const pedidoDe = q.de && (q.de === "todos" || base.vendedores.some((v) => v.id === q.de)) ? q.de : null;
    // Quem não é da gerência vê só a própria lista, diga o endereço o que disser.
    visto = base.verTodos ? pedidoDe ?? (ehVendedor ? (base.eu as string) : "todos") : base.eu ?? "todos";
  }
  // O "puxar mais" vale só para a lista aberta.
  const dados = base ? listaDoDia(base, mais > 0 && visto !== "todos" ? { [visto]: mais } : {}) : null;
  return (
    <TelaDeOportunidades
      aba="lista"
      lista={dados}
      visto={visto}
      mais={mais}
      registrar={registrarContatoDaLista}
      desfazer={desfazerContatoDaLista}
    />
  );
}
