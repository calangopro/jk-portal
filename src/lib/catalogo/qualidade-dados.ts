import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { diasDeProducao } from "@/lib/vendas/prazos";
import { hojeEmSaoPaulo, precoVigente } from "@/lib/tray/preco";
import { createAdminClient } from "@/lib/supabase/admin";
import { caminhoDaCategoria, diasDesdeOComeco, MOTIVO_EM_PALAVRAS, motivoDeFora, situacoesDeVenda, type Categoria } from "./arquivo";
import type { SituacaoNaQualidade } from "./qualidade";
import { lerVendidos } from "./vendidos";

const PAGINA = 1000;

/** O que a aba Qualidade precisa além da lista de produtos, por id do produto no painel. */
export type ExtrasDaQualidade = Record<string, { situacao: SituacaoNaQualidade | null; preparo: number | null; foraDoGoogle?: string | null }>;

/**
 * Lê a situação de venda (a mesma régua do arquivo do Google) e o prazo de
 * produção de cada produto ativo. Falha vira mapa vazio: a aba mostra o resto
 * das tarefas e avisa que a venda não foi lida.
 */
export async function lerExtrasDaQualidade(db: SupabaseClient): Promise<{ extras: ExtrasDaQualidade; vendasLidas: boolean; googleLido: boolean }> {
  const agora = Date.now();
  // A árvore de categorias e os detalhes da loja não abrem para a sessão (RLS sem policy): são lidos com a chave
  // de serviço, como o próprio arquivo do Google faz. Quem chega aqui já passou pela área `catalogo` da tela.
  const servico = createAdminClient();
  type Linha = {
    id: string; tray_id: string; created_at: string | null; status: string | null; disponibilidade: string | null;
    url: string | null; main_image_url: string | null; price: number | string | null; promotional_price: number | string | null;
    categoria: string | null; inicio: string | null; fim: string | null;
  };
  // O Supabase entrega no máximo mil linhas por pedido, e o catálogo ativo passa disso: as páginas saem juntas.
  const pagina = (i: number) =>
    db
      .from("products")
      .select(
        "id, tray_id, created_at, status, disponibilidade:raw->>availability, url, main_image_url, price, promotional_price, " +
          "categoria:raw->>category_id, inicio:raw->>start_promotion, fim:raw->>end_promotion",
      )
      .eq("is_active", true)
      .order("id")
      .range(i * PAGINA, (i + 1) * PAGINA - 1);
  const [paginas, v90, vDesde, arvore] = await Promise.all([
    Promise.all([pagina(0), pagina(1), pagina(2)]),
    lerVendidos(db, 90),
    lerVendidos(db, diasDesdeOComeco(agora)),
    servico.from("catalogo_categorias").select("tray_id, nome, pai").limit(1000),
  ]);
  const erro = paginas.find((p) => p.error)?.error;
  if (erro) {
    console.error("[catalogo] qualidade:", erro.message);
    return { extras: {}, vendasLidas: false, googleLido: false };
  }
  const linhas = paginas.flatMap((p) => (p.data ?? []) as unknown as Linha[]);
  if ((paginas[2].data ?? []).length === PAGINA) console.error("[catalogo] qualidade: o catálogo ativo passou de três mil produtos; a aba mostra só os três mil primeiros.");
  // A posição dos mais vendidos é entre os disponíveis, como no arquivo do Google.
  const disponiveis = linhas.filter((l) => l.status === "available");
  const situacoes = situacoesDeVenda(disponiveis.map((l) => ({ trayId: String(l.tray_id), vistoEm: l.created_at })), v90, vDesde, agora);
  // Quem fica fora do arquivo do Google, pela MESMA régua do arquivo (`motivoDeFora`). Sem foto principal, a
  // foto da API ainda pode salvar a peça: só para essas a leitura de `catalogo_detalhes` é feita.
  const categorias = arvore.error ? [] : ((arvore.data ?? []) as { tray_id: string; nome: string; pai: string | null }[]);
  // Árvore vazia é leitura que falhou, não catálogo sem categoria: sem ela ninguém é dado como fora do Google.
  const mapa = categorias.length ? new Map(categorias.map((c) => [c.tray_id, { id: c.tray_id, nome: c.nome, pai: c.pai } as Categoria])) : null;
  const semFoto = disponiveis.filter((l) => !l.main_image_url).map((l) => String(l.tray_id));
  const fotosDaApi = new Set<string>();
  if (semFoto.length) {
    const { data } = await servico.from("catalogo_detalhes").select("tray_id, imagens").in("tray_id", semFoto.slice(0, 300));
    for (const d of (data ?? []) as { tray_id: string; imagens: string[] | null }[]) if (d.imagens?.length) fotosDaApi.add(String(d.tray_id));
  }
  const hoje = hojeEmSaoPaulo();
  const foraDoGoogle = (l: Linha): string | null => {
    if (!mapa || l.status !== "available") return null;
    const preco = precoVigente({ price: l.price, promotional_price: l.promotional_price, start_promotion: l.inicio, end_promotion: l.fim }, hoje);
    const motivo = motivoDeFora(
      {
        trayId: String(l.tray_id), nome: "", url: l.url, ativo: true, disponivel: true, categoriaId: l.categoria, marca: null,
        imagemPrincipal: l.main_image_url, descricaoCurta: null, preco: { atual: preco.atual, anterior: preco.anterior },
        promocao: { inicio: l.inicio, fim: l.fim },
        detalhe: fotosDaApi.has(String(l.tray_id))
          ? { encontrado: true, descricaoHtml: null, imagens: ["x"], referencia: null, modelo: null, ean: null, peso: null, comprimento: null, largura: null, altura: null, estoque: null, modificadoNaLoja: null }
          : null,
      },
      caminhoDaCategoria(l.categoria, mapa),
      "google",
    );
    return motivo ? MOTIVO_EM_PALAVRAS[motivo] : null;
  };
  const extras: ExtrasDaQualidade = {};
  for (const l of linhas) {
    extras[l.id] = { situacao: situacoes?.get(String(l.tray_id)) ?? null, preparo: diasDeProducao(l.disponibilidade), foraDoGoogle: foraDoGoogle(l) };
  }
  return { extras, vendasLidas: situacoes !== null, googleLido: mapa !== null };
}
