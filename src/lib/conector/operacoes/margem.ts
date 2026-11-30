import "server-only";
import { z } from "zod";
import { listarCatalogo } from "@/lib/catalogo/fotos";
import { margensDoCatalogo, precosDoCatalogo } from "@/lib/margem/dados";
import { lerTestesDePreco, QUANTOS_TESTAR } from "@/lib/precos/dados";
import { conversaoDoMes, precoDoMes } from "@/lib/precos/testes";
import { limiteDeAnuncio, metaDeAnuncio, precoComDesconto, VEREDITOS } from "@/lib/margem/calculo";
import { operacao } from "../tipos";
import { painel } from "./apoio";

/**
 * Margem e limite de anúncio. Só administrador: o CPA máximo, junto do preço,
 * entrega o custo da peça, que é dado da empresa.
 */

const semAcento = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
const dinheiro = (n: number) => Math.round(n * 100) / 100;

export const OPERACOES_MARGEM = [
  operacao({
    nome: "margem.limite_de_anuncio",
    resumo: "Quanto cada produto aguenta pagar de anúncio por venda (CPA máximo e ROAS mínimo) sem ficar abaixo da margem mínima.",
    detalhe:
      "cpa_maximo: o máximo por venda que ainda deixa a margem mínima (zero ou negativo: não anunciar neste preço). " +
      "cpa_empate: a partir daí é prejuízo. roas_minimo: o retorno que o anúncio precisa dar (5 = R$ 5 vendidos por R$ 1 de anúncio). " +
      "Sem desconto_pct, a conta usa o preço de hoje na loja; com ele, o preço cheio menos o desconto, em ,90, como numa campanha. " +
      "Produto sem custo cadastrado não entra (conta em sem_custo). Valores em reais. " +
      "A META (cartão 98): meta_anuncio é a parte do faturamento que a diretoria aceita gastar em anúncio (gravada em Margem). cpa_meta = meta x preço; teto_ideal é o máximo por venda que ainda deixa a margem ideal; cabe_na_meta diz se a meta cabe nesse preço. " +
      "Esses CPAs são da loja inteira (gasto dividido por todas as vendas); o CPA que o Meta e o Google mostram por campanha conta só a venda atribuída e sai maior.",
    entrada: z.object({
      produto: z.string().max(60).optional().describe("Código da Tray ou nome (parte do nome serve)."),
      categoria: z.string().max(80).optional().describe("Nome da categoria, ou parte dele."),
      desconto_pct: z.number().min(0).max(90).optional().describe("Cenário de campanha: desconto sobre o preço cheio."),
      ordem: z.enum(["folga", "roas", "vendidos"]).default("folga"),
      quantos: z.number().int().min(1).max(200).default(20),
    }),
    retorno:
      "{ margem_minima: number|null; margem_ideal: number|null; meta_anuncio: number|null; cenario: string; itens: Array<{ produto, nome, categoria, preco, cpa_maximo, cpa_empate, roas_minimo: number|null, cpa_meta: number|null, teto_ideal: number|null, cabe_na_meta: boolean|null, vendidos, painel }>; sem_custo: number }",
    risco: "leitura",
    soAdmin: true,
    async executar(a, ctx) {
      const itens = (await listarCatalogo(ctx.db)).filter((p) => p.disponivel);
      const { efetivos: parametros, porProduto } = await margensDoCatalogo(ctx.db, itens);
      const termo = a.produto ? semAcento(a.produto.trim()) : "";
      const cat = a.categoria ? semAcento(a.categoria.trim()) : "";
      const escolhidos = itens.filter(
        (p) =>
          (!termo || p.trayId === a.produto?.trim() || semAcento(p.nome).includes(termo)) &&
          (!cat || semAcento(p.categoria).includes(cat)),
      );
      const comCusto = escolhidos.filter((p) => porProduto[p.id]?.custo !== null && (p.precoAntes ?? p.preco));
      const linhas = comCusto.map((p) => {
        const cheio = (p.precoAntes ?? p.preco)!;
        const preco = a.desconto_pct !== undefined ? precoComDesconto(cheio, a.desconto_pct / 100) : (p.preco ?? cheio);
        const l = limiteDeAnuncio(preco, porProduto[p.id].custo!, parametros);
        const m = metaDeAnuncio(preco, porProduto[p.id].custo!, parametros);
        return {
          produto: p.trayId,
          nome: p.nome,
          categoria: p.categoria,
          preco: dinheiro(preco),
          cpa_maximo: dinheiro(l.cpaMaximo),
          cpa_empate: dinheiro(l.cpaEmpate),
          roas_minimo: l.roasMinimo === null ? null : Math.round(l.roasMinimo * 10) / 10,
          cpa_meta: m ? dinheiro(m.cpaMeta) : null,
          teto_ideal: m ? dinheiro(m.teto) : null,
          cabe_na_meta: m ? m.cabe : null,
          vendidos: p.vendidos,
          painel: painel(ctx, `/produtos?p=${p.trayId}`),
        };
      });
      const ordem = {
        folga: (x: (typeof linhas)[number], y: (typeof linhas)[number]) => y.cpa_maximo - x.cpa_maximo,
        roas: (x: (typeof linhas)[number], y: (typeof linhas)[number]) => (x.roas_minimo ?? Infinity) - (y.roas_minimo ?? Infinity),
        vendidos: (x: (typeof linhas)[number], y: (typeof linhas)[number]) => y.vendidos - x.vendidos,
      }[a.ordem];
      return {
        margem_minima: parametros.margemMinima,
        margem_ideal: parametros.margemIdeal ?? null,
        meta_anuncio: parametros.anuncioMeta ?? null,
        cenario: a.desconto_pct !== undefined ? `${a.desconto_pct}% sobre o preço cheio` : "preço de hoje na loja",
        itens: linhas.sort(ordem).slice(0, a.quantos),
        sem_custo: escolhidos.length - comCusto.length,
      };
    },
  }),
  operacao({
    nome: "margem.precos",
    resumo: "O veredito de preço de cada produto: barato, bom, ideal ou caro, contra a margem ideal, com o preço que daria a margem ideal.",
    detalhe:
      "margem: fração DEPOIS do anúncio, no preço praticado hoje (o da promoção, quando há; margem_no_riscado é a do preço cheio): preço menos peças, taxa, imposto, frete, embalagem e anúncio médio (alvo.anuncio, a parte do faturamento de 30 dias que foi para anúncio), sobre o preço. É o que paga o custo fixo e vira lucro. " +
      "alvo.alvo é a margem ideal (o alvo): a margem ideal dos parâmetros ou, sem ela, a sugestão do painel (alvo.sugestao: a margem do meio dos produtos com custo, pesada pela raiz das vendas). " +
      "alvo.minima é o piso (margem mínima); abaixo_da_minima marca o produto abaixo dele. nao_paga_anuncio: margem negativa, a venda não paga nem o anúncio médio. alvo.equilibrio: custo fixo sobre o faturamento, a margem que pagaria o fixo inteiro no volume de hoje, só referência. " +
      "Faixas: barato abaixo de alvo menos 8 pontos, bom até 2 abaixo, ideal até 8 acima, caro acima. " +
      "preco_ideal em ,90, contando peça, taxa, imposto, frete, embalagem e anúncio (o custo fixo não entra no preço de uma peça); diferenca positiva é subir, negativa é quanto dá para baixar. Produto sem custo não entra (conta em sem_custo). Valores em reais.",
    entrada: z.object({
      veredito: z.enum(VEREDITOS).optional().describe("Só os produtos com este veredito."),
      produto: z.string().max(60).optional().describe("Código da Tray ou nome (parte do nome serve)."),
      categoria: z.string().max(80).optional().describe("Nome da categoria, ou parte dele."),
      ordem: z.enum(["vendidos", "diferenca", "margem"]).default("vendidos"),
      quantos: z.number().int().min(1).max(200).default(30),
    }),
    retorno:
      "{ alvo: { alvo, origem, sugestao, minima, anuncio, anuncio_real, anuncio_eh_meta, equilibrio }; resumo: Record<'barato'|'bom'|'ideal'|'caro'|'prejuizo', { produtos, vendidos }>; itens: Array<{ produto, nome, categoria, preco_cheio, preco_hoje, preco_praticado, margem, margem_no_riscado, veredito, nao_paga_anuncio, abaixo_da_minima, preco_ideal, diferenca, vendidos, painel }>; sem_custo: number }",
    risco: "leitura",
    soAdmin: true,
    async executar(a, ctx) {
      const todos = (await listarCatalogo(ctx.db)).filter((p) => p.disponivel);
      const r = await precosDoCatalogo(ctx.db, todos);
      const termo = a.produto ? semAcento(a.produto.trim()) : "";
      const cat = a.categoria ? semAcento(a.categoria.trim()) : "";
      const escolhidos = r.itens.filter(
        (i) =>
          (!a.veredito || i.veredito === a.veredito) &&
          (!termo || i.codigo === a.produto?.trim() || semAcento(i.nome).includes(termo)) &&
          (!cat || semAcento(i.categoria).includes(cat)),
      );
      const ordem = {
        vendidos: (x: (typeof escolhidos)[number], y: (typeof escolhidos)[number]) => y.vendidos - x.vendidos,
        diferenca: (x: (typeof escolhidos)[number], y: (typeof escolhidos)[number]) => Math.abs(y.diferenca ?? 0) - Math.abs(x.diferenca ?? 0),
        margem: (x: (typeof escolhidos)[number], y: (typeof escolhidos)[number]) => x.margem - y.margem,
      }[a.ordem];
      const fr = (f: number | null) => (f === null ? null : Math.round(f * 1000) / 1000);
      return {
        alvo: { alvo: r.alvo.alvo, origem: r.alvo.origem, sugestao: r.alvo.sugestao, minima: r.alvo.minima, anuncio: fr(r.alvo.anuncio), anuncio_real: fr(r.alvo.anuncioReal ?? null), anuncio_eh_meta: Boolean(r.alvo.anuncioEhMeta), equilibrio: fr(r.alvo.equilibrio) },
        resumo: r.resumo,
        itens: escolhidos.sort(ordem).slice(0, a.quantos).map((i) => ({
          produto: i.codigo,
          nome: i.nome,
          categoria: i.categoria,
          preco_cheio: dinheiro(i.precoCheio),
          preco_hoje: i.precoHoje === null ? null : dinheiro(i.precoHoje),
          margem: fr(i.margem),
          preco_praticado: dinheiro(i.precoPraticado),
          margem_no_riscado: fr(i.margemCheio),
          veredito: i.veredito,
          nao_paga_anuncio: i.prejuizo,
          abaixo_da_minima: i.abaixoDaMinima,
          preco_ideal: i.precoIdeal,
          diferenca: i.diferenca,
          vendidos: i.vendidos,
          painel: painel(ctx, `/produtos?p=${i.codigo}`),
        })),
        sem_custo: r.semCusto.length,
      };
    },
  }),
  operacao({
    nome: "margem.testes_de_preco",
    resumo: "O antes e depois de preço dos produtos que mais vendem, com a conversão do GA4, e o teste de preço que vale a pena para cada um (cartão 112).",
    detalhe:
      "meses: os últimos seis, com o preço PAGO por peça nos pedidos (preco_pago, o mediano; o retrato diário vale no lugar quando cobre 20 dias do mês), peças pagas, visualizações do produto no GA4 e a conversão (peças ÷ visualizações, só com 30 visualizações ou mais). " +
      "mudanca: a troca de preço mais recente de 5% ou mais entre dois meses seguidos com 3 peças ou mais, com a variação do preço, da venda por dia e da conversão. " +
      "troca_no_retrato: a troca mais recente no retrato diário de preço (existe de 30/11/2026 em diante), com as peças por dia 14 dias antes e até 14 depois; resultado só com os 14 dias completos, pela sobra por dia (com custo) ou pela receita. " +
      "proposta: lancar_custo, subir_ate_minima, voltar, baixar ou subir, com o preço em ,90 e o porquê; são regras do painel (passo de 5%, 14 dias), nunca mudam preço sozinhas. " +
      "O antes e depois não separa o efeito de campanha, anúncio e época do ano. ga4 traz o problema quando a conversão não pôde ser lida.",
    entrada: z.object({
      produto: z.string().max(60).optional().describe("Código da Tray ou nome (parte do nome serve), entre os que mais vendem."),
      quantos: z.number().int().min(1).max(50).default(QUANTOS_TESTAR),
    }),
    retorno:
      "{ minima, ideal, retrato_desde: string|null, ga4: string|null; itens: Array<{ produto, nome, vendidos_90, preco_hoje, margem, meses: Array<{ mes, preco_pago, pecas, visualizacoes, conversao }>, mudanca, troca_no_retrato, resultado, proposta: { tipo, preco, porque }, painel }> }",
    risco: "leitura",
    soAdmin: true,
    async executar(a, ctx) {
      const itens = (await listarCatalogo(ctx.db)).filter((p) => p.disponivel);
      const { efetivos, porProduto } = await margensDoCatalogo(ctx.db, itens);
      const r = await lerTestesDePreco(ctx.db, { itens, porProduto, efetivos, quantos: a.quantos });
      const termo = a.produto ? semAcento(a.produto.trim()) : "";
      const fr = (f: number | null) => (f === null ? null : Math.round(f * 1000) / 1000);
      return {
        minima: r.minima,
        ideal: r.ideal,
        retrato_desde: r.retratoDesde,
        ga4: r.ga4,
        itens: r.produtos
          .filter((p) => !termo || p.codigo === a.produto?.trim() || semAcento(p.nome).includes(termo))
          .map((p) => ({
            produto: p.codigo,
            nome: p.nome,
            vendidos_90: p.vendidos90,
            preco_hoje: p.precoHoje,
            margem: fr(p.margem),
            meses: p.meses.map((m) => ({
              mes: m.mes,
              preco_pago: precoDoMes(m),
              pecas: m.pecas,
              visualizacoes: m.visualizacoes,
              conversao: fr(conversaoDoMes(m)),
            })),
            mudanca: p.mudanca
              ? { de: p.mudanca.de, para: p.mudanca.para, preco_antes: p.mudanca.precoAntes, preco_depois: p.mudanca.precoDepois, variacao_preco: fr(p.mudanca.variacaoPreco), variacao_venda: fr(p.mudanca.variacaoVenda), variacao_conversao: fr(p.mudanca.variacaoConversao) }
              : null,
            troca_no_retrato: p.troca
              ? { dia: p.troca.dia, preco_antes: p.troca.precoAntes, preco_depois: p.troca.precoDepois, pecas_dia_antes: fr(p.troca.pecasPorDiaAntes), pecas_dia_depois: fr(p.troca.pecasPorDiaDepois), completa: p.troca.completa }
              : null,
            resultado: p.resultado ? { regua: p.resultado.regua, variacao: fr(p.resultado.variacao), veredito: p.resultado.veredito } : null,
            proposta: { tipo: p.proposta.tipo, preco: p.proposta.preco, porque: p.proposta.porque },
            painel: painel(ctx, `/margem#testes-de-preco`),
          })),
      };
    },
  }),
];
