import "server-only";
import { unstable_cache } from "next/cache";
import { ESCOPO_ANALYTICS, lerContaDeServico, tokenDeAcesso } from "@/lib/search-console/conta";
import { PROPRIEDADE_GA4 } from "./visitas";

/**
 * Quantas vezes cada produto foi visto na loja, por mês (cartão 112): a métrica
 * `itemsViewed` do GA4 por `itemId`, que é o código da Tray (a integração da
 * loja manda o `view_item` com o mesmo código da compra). É o denominador da
 * conversão do antes e depois de preço: peças pagas ÷ visualizações.
 *
 * A mesma conta de serviço das Métricas. Guardado por seis horas; erro não
 * entra no cache e vira `problema`, e a tela mostra a venda sem a conversão.
 */

export type VisualizacoesPorMes = { mapa: Record<string, number>; problema?: undefined } | { mapa: null; problema: string };

/** A chave do mapa: código da Tray e o mês em `AAAA-MM`. */
export const chaveDaVisualizacao = (codigo: string, mes: string) => `${codigo}|${mes}`;

type Linha = { dimensionValues?: { value?: string }[]; metricValues?: { value?: string }[] };

async function buscar(codigos: string[], de: string, ate: string): Promise<Record<string, number>> {
  const leitura = lerContaDeServico();
  if (!leitura.conta) throw new Error(leitura.problema);
  const token = await tokenDeAcesso(leitura.conta, ESCOPO_ANALYTICS);
  const r = await fetch(`https://analyticsdata.googleapis.com/v1beta/properties/${PROPRIEDADE_GA4}:runReport`, {
    method: "POST",
    headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
    body: JSON.stringify({
      dateRanges: [{ startDate: de, endDate: ate }],
      dimensions: [{ name: "itemId" }, { name: "yearMonth" }],
      metrics: [{ name: "itemsViewed" }],
      dimensionFilter: { filter: { fieldName: "itemId", inListFilter: { values: codigos } } },
      limit: 10000,
    }),
    cache: "no-store",
    signal: AbortSignal.timeout(20_000),
  });
  const corpo = (await r.json().catch(() => ({}))) as { rows?: Linha[]; error?: { message?: string } };
  if (!r.ok) {
    const msg = corpo.error?.message ?? `status ${r.status}`;
    if (/has not been used|is disabled|SERVICE_DISABLED/i.test(msg)) throw new Error("A Google Analytics Data API não está ativada no projeto do Google Cloud.");
    if (r.status === 403) throw new Error("A conta de serviço do portal não tem acesso de leitura à propriedade do GA4.");
    throw new Error(`O GA4 respondeu ${r.status}: ${msg.slice(0, 200)}`);
  }
  const mapa: Record<string, number> = {};
  for (const l of corpo.rows ?? []) {
    const codigo = l.dimensionValues?.[0]?.value ?? "";
    const am = l.dimensionValues?.[1]?.value ?? "";
    if (!codigo || !/^\d{6}$/.test(am)) continue;
    mapa[chaveDaVisualizacao(codigo, `${am.slice(0, 4)}-${am.slice(4)}`)] = Number(l.metricValues?.[0]?.value ?? 0) || 0;
  }
  return mapa;
}

const buscarComCache = unstable_cache(buscar, ["ga4-visualizacoes-por-item-v1"], { revalidate: 6 * 3600 });

export async function lerVisualizacoesPorMes(codigos: string[], de: string, ate: string): Promise<VisualizacoesPorMes> {
  if (codigos.length === 0) return { mapa: {} };
  try {
    return { mapa: await buscarComCache([...new Set(codigos)].sort(), de, ate) };
  } catch (e) {
    return { mapa: null, problema: e instanceof Error ? e.message : "Não deu para ler o GA4 agora." };
  }
}
