import { requireAdmin } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { listarCatalogo } from "@/lib/catalogo/fotos";
import { lerFamilias, margensDoCatalogo, periodoDoVeredito, produtosParaAvaliar } from "@/lib/margem/dados";
import { avaliarCatalogo, coberturaDoCusto, gramasPorMmMedidas, porcento, reais, type Custo } from "@/lib/margem/calculo";
import { lerContaPendente } from "@/lib/painel/conta-pendente-dados";
import { hojeEmSaoPaulo } from "@/lib/vendas/periodo";
import { lerTestesDePreco } from "@/lib/precos/dados";
import { TelaDaMargem, type LinhaDaMargem } from "./TelaDaMargem";

export const metadata = { title: "Margem" };

/**
 * Custo e margem do catálogo. Só administrador: é custo da empresa.
 *
 * Logo abaixo da cobertura, o veredito de preço de cada produto (cartão 85).
 * O topo responde a pergunta da Black: quais produtos já estão com promoção
 * abaixo da margem mínima, e quais nem custo têm. Embaixo fica o que o dono
 * preenche (preço do grama, taxas, as regras de custo das peças e o peso de cada
 * família de ouro), igual à planilha que foi para ele, que também pode ser
 * importada aqui. A cobertura diz quanto do catálogo as regras já calculam.
 */
export default async function MargemPage() {
  await requireAdmin();
  const db = await createClient();
  const itens = (await listarCatalogo(db)).filter((p) => p.disponivel);
  const [{ parametros, efetivos, daLista, porProduto }, familias, periodo, pendencias] = await Promise.all([
    margensDoCatalogo(db, itens),
    lerFamilias(db),
    periodoDoVeredito(),
    lerContaPendente(db, hojeEmSaoPaulo()).catch(() => null),
  ]);
  const precos = avaliarCatalogo(produtosParaAvaliar(itens, porProduto), efetivos, periodo);
  // Cartão 112: o antes e depois de preço dos que mais vendem. Falha não derruba a tela.
  const testes = await lerTestesDePreco(db, { itens, porProduto, efetivos }).catch((e) => {
    console.error("[margem] testes de preço:", e instanceof Error ? e.message : e);
    return null;
  });

  const comCusto = itens.filter((p) => porProduto[p.id]?.custo !== null);
  const porVenda = (a: { vendidos: number }, b: { vendidos: number }) => b.vendidos - a.vendidos;
  const hojePassa = itens.filter((p) => porProduto[p.id]?.margem?.hojePassa).sort(porVenda);
  const abaixo = itens.filter((p) => porProduto[p.id]?.margem?.abaixoDoMinimo).sort(porVenda);
  const semCustoMaisVendidos = itens.filter((p) => porProduto[p.id]?.custo === null).sort(porVenda).slice(0, 10);

  const cobertura = coberturaDoCusto(
    itens.map((p) => {
      const c = porProduto[p.id];
      const custo: Custo = c && c.custo !== null
        ? { valor: c.custo, detalhe: c.detalhe ?? "", falta: null, origem: c.origem ?? "gravado" }
        : { valor: null, detalhe: null, falta: c?.falta ?? "Sem custo", motivo: c?.motivo ?? "sem_material" };
      return { nome: p.nome, vendidos: p.vendidos, custo };
    }),
  );
  const medidas = gramasPorMmMedidas(itens.map((p) => ({ nome: p.nome, material: porProduto[p.id]?.material ?? null, gramas: porProduto[p.id]?.gravado?.gramas ?? null })));

  const linhaDe = (p: (typeof itens)[number], direita: string): LinhaDaMargem => ({ codigo: p.trayId, nome: p.nome, direita });
  return (
    <TelaDaMargem
      parametros={parametros}
      daLista={daLista}
      familias={familias}
      comCusto={comCusto.length}
      total={itens.length}
      hojePassa={{
        n: hojePassa.length,
        linhas: hojePassa.slice(0, 15).map((p) => {
          const m = porProduto[p.id].margem!;
          return linhaDe(p, `${porcento(m.descontoHoje ?? 0, 0)} de desconto hoje, máximo ${porcento(m.descontoMaximo, 0)}. Margem hoje ${porcento(m.depoisHoje?.fracao ?? 0)}`);
        }),
      }}
      abaixo={{
        n: abaixo.length,
        linhas: abaixo.slice(0, 15).map((p) => {
          const m = porProduto[p.id].margem!;
          return linhaDe(p, `Margem ${porcento(m.depois.fracao)} (${reais(m.depois.reais)})`);
        }),
      }}
      cobertura={cobertura}
      medidas={medidas}
      precos={{
        alvo: precos.alvo,
        resumo: precos.resumo,
        semCusto: precos.semCusto.length,
        itens: precos.itens.map((i) => ({
          id: i.id, codigo: i.codigo, foto: i.foto, modelo: i.modelo, url: i.url, nome: i.nome, vendidos: i.vendidos, precoCheio: i.precoCheio, precoHoje: i.precoHoje, margem: i.margem,
          precoPraticado: i.precoPraticado, margemCheio: i.margemCheio, veredito: i.veredito, prejuizo: i.prejuizo, abaixoDaMinima: i.abaixoDaMinima, precoIdeal: i.precoIdeal, diferenca: i.diferenca, regra: i.regra, margemDoOuro: i.margemDoOuro, metal: i.metal,
        })),
      }}
      pendencias={pendencias}
      testes={testes}
      hoje={hojeEmSaoPaulo()}
      semCusto={semCustoMaisVendidos.map((p) => linhaDe(p, porProduto[p.id].falta ?? "Sem custo"))}
    />
  );
}
