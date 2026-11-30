import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { ItemDoCatalogo } from "@/lib/catalogo/fotos";
import { chaveDaVisualizacao, lerVisualizacoesPorMes } from "@/lib/ga4/itens";
import { margemDepoisDoAnuncio, precoParaMargem, terminadoEm90, terminadoEm90ParaCima, type Parametros } from "@/lib/margem/calculo";
import type { CustoDoItem } from "@/lib/margem/dados";
import { hojeEmSaoPaulo } from "@/lib/tray/preco";
import {
  propostaDeTeste,
  resultadoDaTroca,
  ultimaMudancaPorMes,
  ultimaTrocaNoRetrato,
  type DiaDoRetrato,
  type MesDeVenda,
  type MudancaDePreco,
  type Proposta,
  type TrocaNoRetrato,
} from "./testes";

/**
 * O antes e depois de preço dos produtos que mais vendem (cartão 112), para a
 * Margem e para o conector. Junta a venda por mês e por dia (0243), o retrato
 * diário, as visualizações do GA4 e o custo e a margem que a Margem já
 * calculou. Cada fonte falha sozinha: sem o GA4 sai sem a conversão, sem o
 * retrato sai só a régua por mês.
 */

export const QUANTOS_TESTAR = 25;
export const MESES_DO_HISTORICO = 6;

export type TesteDoProduto = {
  id: string;
  codigo: string;
  nome: string;
  vendidos90: number;
  precoHoje: number | null;
  precoCheio: number | null;
  custo: number | null;
  /** Margem depois do anúncio no preço praticado. */
  margem: number | null;
  meses: MesDeVenda[];
  mudanca: MudancaDePreco | null;
  troca: TrocaNoRetrato | null;
  resultado: ReturnType<typeof resultadoDaTroca>;
  proposta: Proposta & { preco: number | null };
};

export type TestesDePreco = {
  produtos: TesteDoProduto[];
  meses: string[];
  /** Problema do GA4, quando a conversão não pôde ser lida. */
  ga4: string | null;
  /** O primeiro dia com retrato diário; nulo antes da primeira gravação. */
  retratoDesde: string | null;
  minima: number | null;
  ideal: number | null;
};

function mesesAte(hoje: string, quantos: number): string[] {
  const [a, m] = hoje.split("-").map(Number);
  return Array.from({ length: quantos }, (_, i) => {
    const d = new Date(Date.UTC(a, m - 1 - (quantos - 1 - i), 1));
    return d.toISOString().slice(0, 7);
  });
}

const numero = (v: unknown): number | null => (v === null || v === undefined || v === "" ? null : Number.isFinite(Number(v)) ? Number(v) : null);

export async function lerTestesDePreco(
  db: SupabaseClient,
  e: { itens: ItemDoCatalogo[]; porProduto: Record<string, CustoDoItem>; efetivos: Parametros; quantos?: number },
): Promise<TestesDePreco> {
  const hoje = hojeEmSaoPaulo();
  const meses = mesesAte(hoje, MESES_DO_HISTORICO);
  const top = e.itens
    .filter((p) => p.disponivel && p.vendidos > 0)
    .sort((a, b) => b.vendidos - a.vendidos || a.nome.localeCompare(b.nome, "pt-BR"))
    .slice(0, e.quantos ?? QUANTOS_TESTAR);
  const codigos = top.map((p) => p.trayId);
  const minima = e.efetivos.margemMinima ?? null;
  const ideal = e.efetivos.margemIdeal ?? null;
  if (codigos.length === 0) return { produtos: [], meses, ga4: null, retratoDesde: null, minima, ideal };

  const [porMes, porDia, vis, desde] = await Promise.all([
    db.rpc("venda_por_mes_dos_produtos", { p_codigos: codigos, p_meses: MESES_DO_HISTORICO }),
    db.rpc("retrato_e_venda_por_dia", { p_codigos: codigos, p_dias: 60 }),
    lerVisualizacoesPorMes(codigos, `${meses[0]}-01`, hoje),
    db.from("precos_do_dia").select("dia").order("dia", { ascending: true }).limit(1).maybeSingle(),
  ]);
  if (porMes.error) console.error("[precos] venda por mês:", porMes.error.message);
  if (porDia.error) console.error("[precos] retrato por dia:", porDia.error.message);

  const linhasMes = (Array.isArray(porMes.data) ? porMes.data : []) as Record<string, unknown>[];
  const linhasDia = (Array.isArray(porDia.data) ? porDia.data : []) as Record<string, unknown>[];

  const produtos = top.map((p): TesteDoProduto => {
    const c = e.porProduto[p.id];
    const custo = c?.custo ?? null;
    const margem = c?.margem ? c.margem.praticado.fracao : null;
    const doProduto = linhasMes.filter((l) => String(l.produto) === p.trayId);
    const mesesDoProduto: MesDeVenda[] = meses.map((mes) => {
      const l = doProduto.find((x) => x.mes === mes);
      const v = vis.mapa ? (vis.mapa[chaveDaVisualizacao(p.trayId, mes)] ?? 0) : null;
      return {
        mes,
        pecas: numero(l?.pecas) ?? 0,
        receita: numero(l?.receita) ?? 0,
        pedidos: numero(l?.pedidos) ?? 0,
        precoMediano: numero(l?.preco_mediano),
        praticadoMedio: numero(l?.praticado_medio),
        diasComRetrato: numero(l?.dias_com_retrato) ?? 0,
        visualizacoes: v,
      };
    });
    const dias: DiaDoRetrato[] = linhasDia
      .filter((l) => String(l.produto) === p.trayId)
      .map((l) => ({ dia: String(l.dia), pecas: numero(l.pecas) ?? 0, praticado: numero(l.praticado) }));
    const mudanca = ultimaMudancaPorMes(mesesDoProduto, hoje);
    const troca = ultimaTrocaNoRetrato(dias, hoje);
    const sobra = troca && custo !== null
      ? { antes: margemDepoisDoAnuncio(troca.precoAntes, custo, e.efetivos).reais, depois: margemDepoisDoAnuncio(troca.precoDepois, custo, e.efetivos).reais }
      : null;
    const precoDaMinima = custo !== null && minima !== null ? precoParaMargem(custo, e.efetivos, minima) : null;
    const proposta = propostaDeTeste({ precoHoje: p.preco, custo, margem, minima, ideal, precoDaMinima, mudanca });
    const sobe = proposta.tipo === "subir" || proposta.tipo === "subir_ate_minima";
    return {
      id: p.id,
      codigo: p.trayId,
      nome: p.nome,
      vendidos90: p.vendidos,
      precoHoje: p.preco,
      precoCheio: p.precoAntes ?? p.preco,
      custo,
      margem,
      meses: mesesDoProduto,
      mudanca,
      troca,
      resultado: troca ? resultadoDaTroca(troca, sobra) : null,
      proposta: { ...proposta, preco: proposta.alvo === null ? null : sobe ? terminadoEm90ParaCima(proposta.alvo) : terminadoEm90(proposta.alvo) },
    };
  });

  return {
    produtos,
    meses,
    ga4: vis.mapa ? null : vis.problema,
    retratoDesde: (desde.data as { dia?: string } | null)?.dia ?? null,
    minima,
    ideal,
  };
}
