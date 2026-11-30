/**
 * Regras de gerenciar anúncio pelo painel (cartão 115): ler o estado que a
 * plataforma devolve, conferir um orçamento novo, sugerir a ação pelo veredito
 * e dizer em palavras o que vai mudar.
 *
 * Arquivo puro, sem `@/` e sem rede: o teste (`npm run verificar:pedidos`)
 * roda ele direto. Quem fala com o Meta e o Google é `gerenciar.ts`.
 */

export type Plataforma = "meta" | "google";
export type Nivel = "campanha" | "conjunto" | "anuncio";
export type Acao = "pausar" | "ligar" | "orcamento";
export type VereditoDoItem = "bom" | "na_media" | "atencao" | "ruim" | "sem_dado";
export type ObjetivoDoItem = "venda" | "conversa" | "clique" | "engajamento";

export type Orcamento = {
  /** Valor do dia, em reais. `null` quando o orçamento é total (Meta) ou não diário. */
  diario: number | null;
  /** Onde o orçamento mora: na própria campanha ou no conjunto. */
  onde: "campanha" | "conjunto";
  /** O id do objeto que recebe a mudança (campanha, conjunto ou o orçamento do Google). */
  alvo: string;
  /** Google: orçamento compartilhado entre campanhas. Mudar mexe em todas. */
  compartilhado: boolean;
  /** Por que não dá para mudar por aqui, quando não dá. */
  bloqueio: string | null;
};

export type EstadoDoItem = {
  plataforma: Plataforma;
  nivel: Nivel;
  id: string;
  nome: string;
  /** O que a pessoa ligou ou desligou no próprio item. */
  status: "ligado" | "pausado" | "removido" | "outro";
  /** O texto da plataforma, para o registro. */
  statusBruto: string;
  /**
   * Se está veiculando de fato. No Meta, um anúncio ligado dentro de campanha
   * pausada não veicula; `entrega` diz isso por extenso.
   */
  entrega: string | null;
  orcamento: Orcamento | null;
  /** Google: o recurso que recebe o mutate de status. Meta: o próprio id. */
  recurso: string;
};

// ------------------------------------------------------------------ META

const STATUS_DO_META: Record<string, EstadoDoItem["status"]> = {
  ACTIVE: "ligado",
  PAUSED: "pausado",
  DELETED: "removido",
  ARCHIVED: "removido",
};

const ENTREGA_DO_META: Record<string, string> = {
  ACTIVE: "Veiculando",
  PAUSED: "Pausado",
  CAMPAIGN_PAUSED: "Parado: a campanha está pausada",
  ADSET_PAUSED: "Parado: o conjunto está pausado",
  IN_PROCESS: "Em processamento",
  WITH_ISSUES: "Com problema na plataforma",
  PENDING_REVIEW: "Em análise do Meta",
  DISAPPROVED: "Reprovado pelo Meta",
  PREAPPROVED: "Pré-aprovado",
  PENDING_BILLING_INFO: "Esperando dados de pagamento",
  DELETED: "Apagado",
  ARCHIVED: "Arquivado",
};

const centavos = (v: unknown): number | null => {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? Math.round(n) / 100 : null;
};

type ObjetoDoMeta = {
  id?: unknown;
  name?: unknown;
  status?: unknown;
  effective_status?: unknown;
  daily_budget?: unknown;
  lifetime_budget?: unknown;
};

/**
 * Lê o que o Meta devolve em `GET /{id}`. O orçamento mora na campanha (CBO)
 * ou no conjunto; para um anúncio ele está sempre acima, então quem chama
 * passa o conjunto e a campanha em `acima` para achar onde está.
 */
export function lerEstadoDoMeta(
  nivel: Nivel,
  objeto: ObjetoDoMeta,
  acima: { conjunto?: ObjetoDoMeta | null; campanha?: ObjetoDoMeta | null } = {},
): EstadoDoItem {
  const bruto = String(objeto.status ?? "");
  const efetivo = String(objeto.effective_status ?? "");
  const id = String(objeto.id ?? "");

  const orcamentoDe = (o: ObjetoDoMeta | null | undefined, onde: "campanha" | "conjunto"): Orcamento | null => {
    if (!o) return null;
    const diario = centavos(o.daily_budget);
    if (diario !== null) return { diario, onde, alvo: String(o.id ?? ""), compartilhado: false, bloqueio: null };
    if (centavos(o.lifetime_budget) !== null) {
      return { diario: null, onde, alvo: String(o.id ?? ""), compartilhado: false, bloqueio: "O orçamento é total, não por dia. Mude no Gerenciador de Anúncios." };
    }
    return null;
  };

  let orcamento: Orcamento | null = null;
  if (nivel === "campanha") orcamento = orcamentoDe(objeto, "campanha");
  if (nivel === "conjunto") orcamento = orcamentoDe(objeto, "conjunto") ?? orcamentoDe(acima.campanha, "campanha");
  if (nivel === "anuncio") orcamento = orcamentoDe(acima.conjunto, "conjunto") ?? orcamentoDe(acima.campanha, "campanha");

  return {
    plataforma: "meta",
    nivel,
    id,
    nome: String(objeto.name ?? ""),
    status: STATUS_DO_META[bruto] ?? "outro",
    statusBruto: bruto,
    entrega: efetivo ? ENTREGA_DO_META[efetivo] ?? efetivo : null,
    orcamento,
    recurso: id,
  };
}

// ------------------------------------------------------------------ GOOGLE

const STATUS_DO_GOOGLE: Record<string, EstadoDoItem["status"]> = {
  ENABLED: "ligado",
  PAUSED: "pausado",
  REMOVED: "removido",
};

type Linha = Record<string, Record<string, unknown> | undefined>;

/** O searchStream devolve lotes com `results`; junta tudo numa lista só. */
export function linhasDoGoogle(lotes: unknown): Linha[] {
  const saida: Linha[] = [];
  for (const lote of Array.isArray(lotes) ? lotes : [lotes]) {
    const r = (lote as { results?: unknown })?.results;
    if (Array.isArray(r)) saida.push(...(r as Linha[]));
  }
  return saida;
}

/**
 * Lê uma linha do Google Ads. `chave` é o recurso consultado: `campaign`,
 * `adGroup`, `assetGroup` ou `adGroupAd`. O orçamento vem sempre da campanha
 * (`campaignBudget`), porque no Google ele não mora em grupo nem anúncio.
 */
export function lerEstadoDoGoogle(nivel: Nivel, chave: "campaign" | "adGroup" | "assetGroup" | "adGroupAd", linha: Linha): EstadoDoItem {
  const obj = linha[chave] ?? {};
  const campanha = linha.campaign ?? {};
  const budget = linha.campaignBudget;
  const bruto = String(obj.status ?? "");
  const ad = (obj.ad ?? {}) as Record<string, unknown>;
  const id = chave === "adGroupAd" ? String(ad.id ?? "") : String(obj.id ?? "");
  const nome = chave === "adGroupAd" ? String(ad.name ?? "") : String(obj.name ?? "");

  let orcamento: Orcamento | null = null;
  if (budget) {
    const micros = Number(budget.amountMicros);
    const diario = budget.period === undefined || budget.period === "DAILY" ? (Number.isFinite(micros) && micros > 0 ? Math.round(micros / 10_000) / 100 : null) : null;
    const compartilhado = budget.explicitlyShared === true;
    orcamento = {
      diario,
      onde: "campanha",
      alvo: String(budget.resourceName ?? ""),
      compartilhado,
      bloqueio: diario === null ? "Esse orçamento não é por dia. Mude no Google Ads." : null,
    };
  }

  const servindo = String(campanha.servingStatus ?? "");
  const entregaCampanha: Record<string, string> = {
    SERVING: "Veiculando",
    ENDED: "Encerrada",
    PENDING: "Ainda não começou",
    SUSPENDED: "Suspensa",
    NONE: "Sem veiculação",
  };
  let entrega: string | null = null;
  if (STATUS_DO_GOOGLE[bruto] === "pausado") entrega = "Pausado";
  else if (nivel !== "campanha" && campanha.status === "PAUSED") entrega = "Parado: a campanha está pausada";
  else if (servindo) entrega = entregaCampanha[servindo] ?? servindo;

  return {
    plataforma: "google",
    nivel,
    id,
    nome,
    status: STATUS_DO_GOOGLE[bruto] ?? "outro",
    statusBruto: bruto,
    entrega,
    orcamento,
    recurso: String(obj.resourceName ?? ""),
  };
}

// ------------------------------------------------------------------ ORÇAMENTO

/** Teto por segurança de uma mudança feita aqui: nada acima de R$ 5 mil por dia. */
export const TETO_DO_DIA = 5000;
/** Menor orçamento do dia aceito por aqui. O Meta recusa valores muito baixos. */
export const PISO_DO_DIA = 5;
/** Subida acima disso pode fazer o Meta recomeçar a fase de aprendizado. */
export const SUBIDA_SEGURA = 0.2;

export type ConferenciaDoOrcamento = { ok: true; valor: number; avisos: string[] } | { ok: false; erro: string };

const reais = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

export function conferirOrcamento(plataforma: Plataforma, atual: Orcamento | null, pedido: number): ConferenciaDoOrcamento {
  if (!atual) return { ok: false, erro: "Esse item não tem orçamento por dia que dê para mudar daqui." };
  if (atual.bloqueio) return { ok: false, erro: atual.bloqueio };
  if (!Number.isFinite(pedido)) return { ok: false, erro: "Escreva o valor do dia em reais." };
  const valor = Math.round(pedido * 100) / 100;
  if (valor < PISO_DO_DIA) return { ok: false, erro: `O orçamento do dia precisa ser de pelo menos ${reais(PISO_DO_DIA)}.` };
  if (valor > TETO_DO_DIA) return { ok: false, erro: `Por segurança, daqui o teto é ${reais(TETO_DO_DIA)} por dia. Valor maior, só no gerenciador.` };
  if (atual.diario !== null && valor === atual.diario) return { ok: false, erro: "É o mesmo valor de hoje." };
  if (atual.diario !== null && valor > atual.diario * 3) {
    return { ok: false, erro: `Mais que o triplo de uma vez (${reais(atual.diario)} para ${reais(valor)}). Suba em passos, ou mude no gerenciador.` };
  }

  const avisos: string[] = [];
  if (atual.diario !== null) {
    const variacao = valor / atual.diario - 1;
    if (plataforma === "meta" && variacao > SUBIDA_SEGURA) {
      avisos.push("Subir mais de 20% de uma vez pode fazer o Meta recomeçar o aprendizado e o custo oscilar por uns dias.");
    }
    if (variacao < -0.5) avisos.push("Cortar mais da metade costuma derrubar a entrega por uns dias.");
  }
  if (atual.compartilhado) avisos.push("Esse orçamento é compartilhado no Google Ads: a mudança vale para todas as campanhas que usam ele.");
  return { ok: true, valor, avisos };
}

/** Os atalhos de valor: -20%, +20% e +50%, arredondados para real inteiro. */
export function atalhosDeOrcamento(diario: number | null): { rotulo: string; valor: number }[] {
  if (diario === null || diario <= 0) return [];
  const atalhos = [
    { rotulo: "-20%", valor: Math.round(diario * 0.8) },
    { rotulo: "+20%", valor: Math.round(diario * 1.2) },
    { rotulo: "+50%", valor: Math.round(diario * 1.5) },
  ];
  return atalhos.filter((a) => a.valor >= PISO_DO_DIA && a.valor <= TETO_DO_DIA && a.valor !== diario);
}

// ------------------------------------------------------------------ SUGESTÃO

/**
 * `valor` é o orçamento do dia sugerido. Na tabela o orçamento ainda não foi
 * lido (ele vem da plataforma, na gaveta), então lá ele chega `null` e a
 * sugestão é só "subir".
 */
export type Sugestao = { acao: "pausar"; porque: string } | { acao: "orcamento"; valor: number | null; porque: string } | null;

type DadosDaSugestao = {
  nivel: Nivel;
  veredito: VereditoDoItem;
  objetivo: ObjetivoDoItem;
  ativo: boolean | null;
  gasto: number;
  resultados: number;
  motivo: string;
  /** Pedidos pagos da loja ligados pela UTM. */
  pagosNaLoja: number;
  /** Volta da loja por real, quando há. */
  voltaDaLoja: number | null;
  /** Empate da loja (volta mínima para não perder dinheiro). */
  empate: number | null;
  orcamentoDiario: number | null;
};

/**
 * O que o painel sugere fazer com o item, pela mesma conta do veredito. Nunca
 * age sozinho: a sugestão só aparece na gaveta, e quem decide é a pessoa.
 *
 * - Ruim e ligado: pausar.
 * - Engajamento ligado que gastou sem nenhuma venda na loja: pausar (é verba
 *   que não volta como pedido).
 * - Bom, ligado, com venda PAGA pela UTM e a volta da loja no empate ou acima:
 *   subir 20% (o passo que não reinicia o aprendizado do Meta). Sem venda pela
 *   UTM não sugere subir, por melhor que seja o número da plataforma.
 * - O resto: nenhuma sugestão.
 */
export function sugerir(d: DadosDaSugestao): Sugestao {
  if (d.ativo === false) return null;
  if (d.veredito === "ruim") return { acao: "pausar", porque: d.motivo || "Gasta mais que a média da conta sem trazer resultado." };
  if (d.objetivo === "engajamento" && d.gasto >= 50 && d.pagosNaLoja === 0) {
    return { acao: "pausar", porque: "Campanha de engajamento que gastou sem nenhuma venda paga na loja." };
  }
  // Orçamento não mora no anúncio: a sugestão de subir é de campanha ou conjunto.
  // Subir pede prova da LOJA (cartão 117): venda paga pela UTM e a volta dela no
  // empate ou acima. Só o número da plataforma não basta: ela conta quem só viu,
  // pedido não pago e venda que outra campanha trouxe.
  if (d.veredito === "bom" && d.nivel !== "anuncio") {
    const pagaOAnuncio = d.pagosNaLoja >= 1 && d.voltaDaLoja !== null && d.empate !== null && d.voltaDaLoja >= d.empate;
    if (pagaOAnuncio) {
      const porque = `Custa abaixo da média da conta e a loja confirma: ${d.pagosNaLoja} ${d.pagosNaLoja === 1 ? "pedido pago" : "pedidos pagos"} pela UTM, com a volta acima do empate. Subir 20% amplia sem fazer o Meta recomeçar o aprendizado.`;
      if (d.orcamentoDiario === null) return { acao: "orcamento", valor: null, porque };
      const valor = Math.round(d.orcamentoDiario * (1 + SUBIDA_SEGURA));
      if (valor > d.orcamentoDiario && valor <= TETO_DO_DIA) return { acao: "orcamento", valor, porque };
    }
  }
  return null;
}

// ------------------------------------------------------------------ TEXTO E CONFERÊNCIA

const NOME_DO_NIVEL: Record<Nivel, string> = { campanha: "a campanha", conjunto: "o conjunto", anuncio: "o anúncio" };

export function descreverMudanca(acao: Acao, estado: EstadoDoItem, valor?: number): string {
  const qual = `${NOME_DO_NIVEL[estado.nivel]} "${estado.nome}"`;
  if (acao === "pausar") return `Pausar ${qual}. Ele para de gastar em alguns minutos.`;
  if (acao === "ligar") return `Ligar ${qual}. Ele volta a veicular e a gastar.`;
  const o = estado.orcamento;
  const de = o?.diario !== null && o?.diario !== undefined ? reais(o.diario) : "o valor de hoje";
  const onde = o && o.onde !== estado.nivel ? ` (o orçamento mora ${o.onde === "campanha" ? "na campanha" : "no conjunto"}, e vale para tudo o que está nela)` : "";
  return `Mudar o orçamento do dia de ${de} para ${reais(valor ?? 0)}${onde}.`;
}

/** A leitura de depois confirma o pedido? */
export function pegou(acao: Acao, depois: EstadoDoItem, valor?: number): boolean {
  if (acao === "pausar") return depois.status === "pausado";
  if (acao === "ligar") return depois.status === "ligado";
  return depois.orcamento?.diario !== null && depois.orcamento?.diario !== undefined && Math.abs(depois.orcamento.diario - (valor ?? -1)) < 0.01;
}

/** O que a ação pede, conferido contra o estado de agora. */
export function conferirAcao(acao: Acao, estado: EstadoDoItem): string | null {
  if (estado.status === "removido") return "Esse item foi apagado ou arquivado na plataforma.";
  if (acao === "pausar" && estado.status === "pausado") return "Já está pausado.";
  if (acao === "ligar" && estado.status === "ligado") return "Já está ligado.";
  return null;
}

/** O retrato que vai para o registro: só o que muda e o que ajuda a conferir. */
export function retrato(e: EstadoDoItem): Record<string, unknown> {
  return {
    status: e.statusBruto,
    entrega: e.entrega,
    orcamento_dia: e.orcamento?.diario ?? null,
    orcamento_onde: e.orcamento?.onde ?? null,
    orcamento_alvo: e.orcamento?.alvo ?? null,
  };
}
