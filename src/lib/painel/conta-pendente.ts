/**
 * O que falta para fechar a conta de custo e preço (cartão 98).
 *
 * A Visão geral da diretoria (e o topo da Margem) mostra, em dinheiro, cada
 * dado que ainda está vazio ou estimado e que muda a conta de margem, de CPA e
 * do resultado do mês. Cada item diz o que falta, quanto pesa e onde se
 * preenche. Item que já está certo não aparece: lista vazia é conta fechada.
 *
 * Pura, com teste (`verificar:pedidos`).
 */

export type GravidadeDaPendencia = "alta" | "media";

export type Pendencia = {
  chave: string;
  gravidade: GravidadeDaPendencia;
  titulo: string;
  /** Por que importa, com o número que pesa. */
  texto: string;
  link: { href: string; rotulo: string };
};

export type DespesaParaPendencia = { nome: string; categoria: string; valor: number; confirmado: boolean; tipo: "mensal" | "por_pedido" };

export type EntradaDaContaPendente = {
  /** As despesas do e-commerce que valem no mês. */
  despesas: DespesaParaPendencia[];
  parametros: {
    margemMinima: number | null;
    margemIdeal: number | null;
    anuncioMeta: number | null;
    brindeGratis: number | null;
    antecipacaoAoMes: number | null;
    fracaoAntecipada: number | null;
    prazoMeses: number | null;
  };
  /** Os últimos 30 dias de vendas pagas. Nulo quando a leitura falhou. */
  periodo: {
    pedidos: number;
    faturamento: number;
    receitaSemCusto: number;
    pedidosComPecaSemCusto: number;
    motivos: { motivo: string; receita: number; itens: number }[];
    brindes: { itens: number; pedidos: number };
    /** A taxa medida na Appmax, em fração do faturamento. */
    taxaMedida: number | null;
  } | null;
  /** Existe meta de faturamento para o mês. */
  temMetaDoMes: boolean;
};

/**
 * As plataformas que uma loja como a JK costuma pagar e que a lista de Custos
 * não traz. O nome casa sem acento e sem caixa; a pendência pede para conferir,
 * não afirma que a JK paga.
 */
export const PLATAFORMAS_ESPERADAS = [
  { nome: "Kommo", casa: /kommo/ },
  { nome: "RD Station", casa: /\brd\b|rd station/ },
  { nome: "Google Workspace", casa: /workspace|google/ },
  { nome: "Vercel", casa: /vercel/ },
  { nome: "Supabase", casa: /supabase/ },
  { nome: "OpenAI", casa: /openai|chatgpt/ },
  { nome: "DevZapp", casa: /devzapp/ },
] as const;

const semAcento = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
const reais = (v: number) => `R$ ${Math.round(v).toLocaleString("pt-BR")}`;
const pct = (v: number) => `${(v * 100).toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%`;

/** A linha da lista que é a taxa de cartão (estimativa): as contas usam a taxa medida no lugar dela. */
export const ehTaxaDeCartao = (d: { nome?: string; categoria: string }) => d.categoria === "impostos_e_taxas" && /taxa/i.test(d.nome ?? "");
/** A linha da lista que é o imposto. */
export const ehImposto = (d: { nome?: string; categoria: string }) => d.categoria === "impostos_e_taxas" && /imposto/i.test(d.nome ?? "");

const ORDEM: Record<GravidadeDaPendencia, number> = { alta: 0, media: 1 };

export function contaPendente(e: EntradaDaContaPendente): Pendencia[] {
  const lista: (Pendencia & { peso: number })[] = [];
  const p = e.parametros;
  const per = e.periodo;
  const add = (x: Pendencia, peso: number) => lista.push({ ...x, peso });

  // As metas que dão a régua do preço e do anúncio.
  const metasFaltando = [
    p.margemMinima === null ? "margem mínima" : null,
    p.margemIdeal === null ? "margem ideal" : null,
    p.anuncioMeta === null ? "meta de anúncio" : null,
  ].filter(Boolean) as string[];
  if (metasFaltando.length) {
    add(
      {
        chave: "metas",
        gravidade: "alta",
        titulo: `Falta ${metasFaltando.join(", ")}`,
        texto: "Sem elas o painel não diz se um preço está barato ou caro, nem quanto o anúncio pode custar por venda.",
        link: { href: "/admin/margem", rotulo: "Preencher em Margem" },
      },
      Infinity,
    );
  }

  if (per && per.pedidos > 0) {
    // O brinde de R$ 0 que sai em quase todo pedido.
    if (p.brindeGratis === null && per.brindes.pedidos > 0) {
      add(
        {
          chave: "brinde_gratis",
          gravidade: per.brindes.pedidos / per.pedidos >= 0.2 ? "alta" : "media",
          titulo: "Custo do brinde que vai de graça no pedido",
          texto: `${per.brindes.pedidos} de ${per.pedidos} pedidos pagos em 30 dias levaram um item de R$ 0 (o brinco de brinde), e ele está contando zero no custo. Basta o custo de uma peça.`,
          link: { href: "/admin/margem#regras", rotulo: "Preencher em Regras de custo" },
        },
        per.brindes.pedidos * 10,
      );
    }

    // Peça vendida sem custo.
    const parte = per.faturamento > 0 ? per.receitaSemCusto / per.faturamento : 0;
    if (parte >= 0.02) {
      const principais = per.motivos.slice(0, 3).map((m) => `${m.motivo.toLowerCase()} (${reais(m.receita)})`).join(", ");
      add(
        {
          chave: "pecas_sem_custo",
          gravidade: parte >= 0.1 ? "alta" : "media",
          titulo: `${pct(parte)} do que se vendeu é peça sem custo`,
          texto: `${reais(per.receitaSemCusto)} em ${per.pedidosComPecaSemCusto} pedidos nos últimos 30 dias entram pela média das outras peças. O maior peso: ${principais}.`,
          link: { href: "/admin/margem#cobertura", rotulo: "Ver a cobertura em Margem" },
        },
        per.receitaSemCusto,
      );
    }
  }

  // O imposto: estimado na lista ou ausente.
  const imposto = e.despesas.filter(ehImposto);
  const impostoMes = imposto.reduce((s, d) => s + (d.tipo === "mensal" ? d.valor : 0), 0);
  if (!imposto.length || imposto.some((d) => !d.confirmado)) {
    add(
      {
        chave: "imposto",
        gravidade: "alta",
        titulo: imposto.length ? "O imposto ainda é estimativa" : "Falta o imposto na lista de Custos",
        texto: imposto.length
          ? `A lista estima ${reais(impostoMes)} por mês${per && per.faturamento > 0 ? ` (${pct(impostoMes / per.faturamento)} do faturamento)` : ""}. A guia do Simples (DAS) do mês dá o valor real, e ele entra em toda margem e todo CPA.`
          : "Sem o imposto, toda margem sai maior do que é. A guia do Simples (DAS) do mês dá o valor.",
        link: { href: "/admin/custos", rotulo: "Lançar em Custos" },
      },
      impostoMes || 1e6,
    );
  }

  // A taxa de cartão da lista contra a medida.
  const taxaDaLista = e.despesas.filter(ehTaxaDeCartao).reduce((s, d) => s + (d.tipo === "mensal" ? d.valor : 0), 0);
  if (taxaDaLista > 0 && per?.taxaMedida != null && per.faturamento > 0) {
    const medida = per.taxaMedida * per.faturamento;
    if (Math.abs(taxaDaLista - medida) / Math.max(medida, 1) > 0.25) {
      add(
        {
          chave: "taxa_da_lista",
          gravidade: "media",
          titulo: "A taxa de cartão da lista não bate com a medida",
          texto: `A lista de Custos estima ${reais(taxaDaLista)} por mês; a Appmax descontou ${reais(medida)} em 30 dias (${pct(per.taxaMedida)}). As contas do painel já usam a medida. Atualize a linha da lista, ou diga se a diferença é antecipação.`,
          link: { href: "/admin/custos", rotulo: "Corrigir em Custos" },
        },
        Math.abs(taxaDaLista - medida),
      );
    }
  }

  // A antecipação da Appmax: a taxa está gravada, mas falta quanto se antecipa.
  if (p.antecipacaoAoMes && (p.fracaoAntecipada === null || p.prazoMeses === null)) {
    add(
      {
        chave: "antecipacao",
        gravidade: "media",
        titulo: "A antecipação do cartão não entra na conta",
        texto: `A taxa de antecipação (${pct(p.antecipacaoAoMes)} ao mês) está gravada, mas falta dizer quanto das vendas no cartão é antecipado e o prazo médio. Sem isso, a taxa da venda sai menor do que é, se a JK antecipa.`,
        link: { href: "/admin/margem", rotulo: "Preencher em Margem" },
      },
      500,
    );
  }

  // As plataformas que não estão na lista.
  const nomes = e.despesas.map((d) => semAcento(d.nome));
  const faltam = PLATAFORMAS_ESPERADAS.filter((pl) => !nomes.some((n) => pl.casa.test(n))).map((pl) => pl.nome);
  if (faltam.length) {
    add(
      {
        chave: "plataformas",
        gravidade: "media",
        titulo: `${faltam.length} ${faltam.length === 1 ? "plataforma não está" : "plataformas não estão"} na lista de Custos`,
        texto: `${faltam.join(", ")}. Confira quais a JK paga e lance o valor do mês: entram no custo fixo, que decide o CPA de lucro.`,
        link: { href: "/admin/custos", rotulo: "Lançar em Custos" },
      },
      300,
    );
  }

  // O resto da lista que é estimativa (fora imposto e taxa, que têm item próprio).
  const estimadas = e.despesas.filter((d) => !d.confirmado && !ehImposto(d) && !ehTaxaDeCartao(d) && d.categoria !== "anuncios" && d.tipo === "mensal");
  if (estimadas.length) {
    const soma = estimadas.reduce((s, d) => s + d.valor, 0);
    add(
      {
        chave: "estimativas",
        gravidade: "media",
        titulo: `${estimadas.length} ${estimadas.length === 1 ? "custo da lista é estimativa" : "custos da lista são estimativa"}`,
        texto: `Somam ${reais(soma)} por mês: ${estimadas
          .sort((a, b) => b.valor - a.valor)
          .slice(0, 4)
          .map((d) => d.nome)
          .join(", ")}${estimadas.length > 4 ? " e outros" : ""}. Com o valor do comprovante, a conta deixa de ser estimativa.`,
        link: { href: "/admin/custos", rotulo: "Conferir em Custos" },
      },
      soma / 10,
    );
  }

  if (!e.temMetaDoMes) {
    add(
      {
        chave: "meta_do_mes",
        gravidade: "media",
        titulo: "Falta a meta de faturamento do mês",
        texto: "Sem ela, a Visão geral não diz se o mês está no ritmo.",
        link: { href: "/admin#meta", rotulo: "Definir a meta" },
      },
      100,
    );
  }

  return lista.sort((a, b) => ORDEM[a.gravidade] - ORDEM[b.gravidade] || b.peso - a.peso).map(({ peso: _peso, ...x }) => x);
}
