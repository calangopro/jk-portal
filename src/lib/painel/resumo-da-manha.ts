/**
 * O resumo da manhã da diretoria (cartão 110): três frases sobre ontem.
 *
 *   1. A venda de ontem contra o NORMAL do mesmo dia da semana (a mediana das
 *      oito semanas anteriores: sábado contra sábado, porque sábado não vende
 *      como terça).
 *   2. O que saiu do trilho, se saiu: cartão recusado acima do normal, canal
 *      que costuma vender e zerou, gasto de anúncio fora do normal.
 *   3. A decisão do dia, com o número que justifica e o link de onde agir.
 *
 * REGRA ESCRITA, SEM MODELO DE LINGUAGEM. Frase de modelo pode trocar um
 * número, e esta é a frase que a diretoria lê para decidir o dia. Os limites
 * daqui são PREMISSA nossa (ditos na tela).
 *
 * Arquivo puro, para o teste rodar sem banco. O canal de cada pedido já chega
 * traduzido por quem chama (`canalDaOrigem` mora em outro arquivo).
 */

export type DiaDoResumo = { dia: string; pagos: number; valor: number; criados: number; criadosCartao: number; pagosCartao: number };

export type EntradaDoResumo = {
  /** Ontem, o dia que o resumo conta. */
  dia: string;
  /** Do dia `dia - 56` até `dia`, um por dia (dia sem pedido vem zerado). */
  dias: DiaDoResumo[];
  /** Pedidos pagos por canal nos 15 dias até `dia` (o nome do canal já em português). */
  canais: { dia: string; canal: string; pedidos: number; deAnuncio: boolean }[];
  /** Gasto de anúncio por plataforma nos 15 dias até `dia`. */
  gasto: { dia: string; plataforma: string; gasto: number }[];
  /** Quem travou no cartão ontem e ainda não pagou. */
  travados: { clientes: number; valor: number };
  /** Quantos nomes esperam na lista do dia (opcional: sem ele, a decisão não cita a lista). */
  listaDoDia?: number | null;
};

export type FraseDoResumo = { texto: string; link: { href: string; rotulo: string } | null; tom: "bom" | "atencao" | "ruim" | "neutro" };

export type ResumoDaManha = { dia: string; frases: [FraseDoResumo, FraseDoResumo, FraseDoResumo] };

// ------------------------------------------------------------- premissas

/** Diferença contra o normal abaixo disto é "perto do normal". */
export const PERTO_DO_NORMAL = 0.15;
/** Cartão: a partir de quantos pedidos no cartão ontem a taxa de recusa é julgada. */
export const CARTAO_MINIMO = 4;
/** Cartão: fora do trilho quando a parte não paga passa da normal em tantos pontos e da metade. */
export const CARTAO_ACIMA_DO_NORMAL = 0.2;
/** Canal: só é "zerado" quando vende ao menos isto por dia, em média, nos 14 dias anteriores. */
export const CANAL_MEDIA_MINIMA = 1;
/** Gasto: fora do normal acima de 1,6 vez ou abaixo de 0,4 vez a média dos 14 dias anteriores, com média de ao menos R$ 50. */
export const GASTO_ACIMA = 1.6;
export const GASTO_ABAIXO = 0.4;
export const GASTO_MEDIA_MINIMA = 50;

const SEMANA = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];

const reais = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 });
const pct = (f: number) => `${Math.round(f * 100)}%`;
const um = (n: number, singular: string, plural: string) => `${n.toLocaleString("pt-BR")} ${n === 1 ? singular : plural}`;

function somarDias(dia: string, n: number): string {
  const d = new Date(`${dia}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

export function diaDaSemana(dia: string): string {
  return SEMANA[new Date(`${dia}T12:00:00Z`).getUTCDay()];
}

export function mediana(v: number[]): number | null {
  if (v.length === 0) return null;
  const o = [...v].sort((a, b) => a - b);
  const m = Math.floor(o.length / 2);
  return o.length % 2 ? o[m] : (o[m - 1] + o[m]) / 2;
}

/** O normal do dia da semana: a mediana das oito semanas anteriores (as que existem no painel). */
export function normalDoDia(e: Pick<EntradaDoResumo, "dia" | "dias">): { valor: number | null; pedidos: number | null; semanas: number } {
  const porDia = new Map(e.dias.map((d) => [d.dia, d]));
  const semanas = Array.from({ length: 8 }, (_, k) => porDia.get(somarDias(e.dia, -7 * (k + 1)))).filter((d): d is DiaDoResumo => !!d);
  return { valor: mediana(semanas.map((d) => d.valor)), pedidos: mediana(semanas.map((d) => d.pagos)), semanas: semanas.length };
}

type Desvio =
  | { tipo: "cartao"; ontem: number; normal: number; criados: number; naoPagos: number }
  | { tipo: "canal"; canal: string; media: number; deAnuncio: boolean }
  | { tipo: "gasto"; plataforma: string; ontem: number; media: number; acima: boolean };

const NOME_DA_PLATAFORMA: Record<string, string> = { meta: "Meta", google: "Google Ads" };

/** O que saiu do trilho ontem, do mais grave para o menos. */
export function desvios(e: EntradaDoResumo): Desvio[] {
  const lista: Desvio[] = [];
  const ontem = e.dias.find((d) => d.dia === e.dia);

  // Cartão: a parte não paga de ontem contra a dos 28 dias anteriores.
  if (ontem && ontem.criadosCartao >= CARTAO_MINIMO) {
    const naoPagos = ontem.criadosCartao - ontem.pagosCartao;
    const taxa = naoPagos / ontem.criadosCartao;
    const antes = e.dias.filter((d) => d.dia < e.dia && d.dia >= somarDias(e.dia, -28));
    const criados = antes.reduce((s, d) => s + d.criadosCartao, 0);
    const normal = criados > 0 ? antes.reduce((s, d) => s + d.criadosCartao - d.pagosCartao, 0) / criados : null;
    if (normal !== null && taxa >= 0.5 && taxa >= normal + CARTAO_ACIMA_DO_NORMAL) {
      lista.push({ tipo: "cartao", ontem: taxa, normal, criados: ontem.criadosCartao, naoPagos });
    }
  }

  // Canal que costuma vender e zerou ontem. Os de anúncio primeiro.
  const nomes = [...new Set(e.canais.map((c) => c.canal))];
  const zerados: Extract<Desvio, { tipo: "canal" }>[] = [];
  for (const canal of nomes) {
    const doCanal = e.canais.filter((c) => c.canal === canal);
    const antes = doCanal.filter((c) => c.dia < e.dia && c.dia >= somarDias(e.dia, -14)).reduce((s, c) => s + c.pedidos, 0) / 14;
    const ontemCanal = doCanal.filter((c) => c.dia === e.dia).reduce((s, c) => s + c.pedidos, 0);
    if (antes >= CANAL_MEDIA_MINIMA && ontemCanal === 0) zerados.push({ tipo: "canal", canal, media: antes, deAnuncio: doCanal.some((c) => c.deAnuncio) });
  }
  zerados.sort((a, b) => Number(b.deAnuncio) - Number(a.deAnuncio) || b.media - a.media);
  lista.push(...zerados);

  // Gasto de anúncio fora do normal.
  for (const plataforma of [...new Set(e.gasto.map((g) => g.plataforma))]) {
    const daPlataforma = e.gasto.filter((g) => g.plataforma === plataforma);
    const antes = daPlataforma.filter((g) => g.dia < e.dia && g.dia >= somarDias(e.dia, -14));
    if (antes.length < 7) continue;
    const media = antes.reduce((s, g) => s + g.gasto, 0) / antes.length;
    const ontemGasto = daPlataforma.filter((g) => g.dia === e.dia).reduce((s, g) => s + g.gasto, 0);
    if (media < GASTO_MEDIA_MINIMA) continue;
    if (ontemGasto >= media * GASTO_ACIMA) lista.push({ tipo: "gasto", plataforma, ontem: ontemGasto, media, acima: true });
    else if (ontemGasto <= media * GASTO_ABAIXO) lista.push({ tipo: "gasto", plataforma, ontem: ontemGasto, media, acima: false });
  }
  return lista;
}

/** As três frases de ontem. */
export function montarResumo(e: EntradaDoResumo): ResumoDaManha {
  const ontem = e.dias.find((d) => d.dia === e.dia) ?? { dia: e.dia, pagos: 0, valor: 0, criados: 0, criadosCartao: 0, pagosCartao: 0 };
  const dia = diaDaSemana(e.dia);
  const normal = normalDoDia(e);

  // 1. A venda contra o normal do dia da semana.
  let f1: FraseDoResumo;
  const vendeu = `Ontem (${dia}) a loja vendeu ${reais(ontem.valor)} em ${um(ontem.pagos, "pedido pago", "pedidos pagos")}`;
  if (normal.valor === null || normal.semanas < 4 || normal.valor <= 0) {
    f1 = { texto: `${vendeu}. Ainda não há semanas suficientes no painel para dizer o normal de ${dia}.`, link: { href: "/admin/vendas?periodo=ontem", rotulo: "Ver as vendas de ontem" }, tom: "neutro" };
  } else {
    const d = (ontem.valor - normal.valor) / normal.valor;
    const comparado = Math.abs(d) < PERTO_DO_NORMAL ? "perto do normal" : d > 0 ? `${pct(d)} acima do normal` : `${pct(-d)} abaixo do normal`;
    f1 = {
      texto: `${vendeu}, ${comparado} de ${dia} (${reais(normal.valor)}, a mediana das últimas ${normal.semanas} semanas).`,
      link: { href: "/admin/vendas?periodo=ontem", rotulo: "Ver as vendas de ontem" },
      tom: Math.abs(d) < PERTO_DO_NORMAL ? "neutro" : d > 0 ? "bom" : "atencao",
    };
  }

  // 2. O que saiu do trilho.
  const fora = desvios(e);
  const primeiro = fora[0];
  let f2: FraseDoResumo;
  if (!primeiro) {
    f2 = { texto: "Nada saiu do trilho ontem: cartão, canais e gasto de anúncio dentro do normal.", link: null, tom: "bom" };
  } else if (primeiro.tipo === "cartao") {
    f2 = {
      texto: `${primeiro.naoPagos} de ${primeiro.criados} pedidos no cartão não foram pagos ontem (${pct(primeiro.ontem)}), contra ${pct(primeiro.normal)} no normal.`,
      link: { href: "/admin/recuperacao", rotulo: "Abrir a recuperação" },
      tom: "ruim",
    };
  } else if (primeiro.tipo === "canal") {
    f2 = {
      texto: `${primeiro.canal} não vendeu ontem, e costuma vender ${primeiro.media.toLocaleString("pt-BR", { maximumFractionDigits: 1 })} por dia.`,
      link: primeiro.deAnuncio ? { href: "/admin/trafego/campanhas", rotulo: "Abrir as campanhas" } : { href: "/admin/trafego/origem", rotulo: "Ver a origem dos pedidos" },
      tom: "atencao",
    };
  } else {
    const nome = NOME_DA_PLATAFORMA[primeiro.plataforma] ?? primeiro.plataforma;
    f2 = {
      texto: primeiro.acima
        ? `O ${nome} gastou ${reais(primeiro.ontem)} ontem, ${(primeiro.ontem / primeiro.media).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} vezes o normal (${reais(primeiro.media)} por dia).`
        : `O ${nome} gastou só ${reais(primeiro.ontem)} ontem, contra ${reais(primeiro.media)} por dia no normal: alguma campanha pode ter parado.`,
      link: { href: "/admin/trafego/campanhas", rotulo: "Abrir as campanhas" },
      tom: "atencao",
    };
  }
  if (fora.length > 1 && primeiro) f2 = { ...f2, texto: `${f2.texto} Há mais ${um(fora.length - 1, "ponto fora do normal", "pontos fora do normal")} na tela.` };

  // 3. A decisão do dia.
  let f3: FraseDoResumo;
  if (e.travados.clientes > 0 && (primeiro?.tipo === "cartao" || e.travados.valor >= 1000)) {
    f3 = {
      texto: `Decisão do dia: chamar ${um(e.travados.clientes, "cliente que travou", "clientes que travaram")} no cartão ontem (${reais(e.travados.valor)}), oferecendo o Pix ou o link de pagamento.`,
      link: { href: "/admin/recuperacao", rotulo: "Abrir a recuperação" },
      tom: "atencao",
    };
  } else if (primeiro?.tipo === "canal" && primeiro.deAnuncio) {
    f3 = { texto: `Decisão do dia: conferir se as campanhas de ${primeiro.canal} estão no ar e se a compra está chegando à plataforma.`, link: { href: "/admin/saude", rotulo: "Ver a saúde das ligações" }, tom: "atencao" };
  } else if (primeiro?.tipo === "gasto") {
    const nome = NOME_DA_PLATAFORMA[primeiro.plataforma] ?? primeiro.plataforma;
    f3 = { texto: `Decisão do dia: conferir a verba das campanhas do ${nome} antes do meio-dia.`, link: { href: "/admin/trafego/campanhas", rotulo: "Abrir as campanhas" }, tom: "atencao" };
  } else if (e.listaDoDia) {
    f3 = { texto: `Decisão do dia: fazer a lista do dia, com ${um(e.listaDoDia, "nome esperando", "nomes esperando")} entre os vendedores.`, link: { href: "/admin/oportunidades", rotulo: "Abrir a lista do dia" }, tom: "neutro" };
  } else {
    f3 = { texto: "Decisão do dia: manter o plano. Nada pede mudança hoje.", link: null, tom: "bom" };
  }

  return { dia: e.dia, frases: [f1, f2, f3] };
}

/** O resumo num aviso de push: o título com a primeira frase curta, o corpo com as outras duas. */
export function avisoDoResumo(r: ResumoDaManha): { titulo: string; corpo: string; url: string } {
  return {
    titulo: "Resumo da manhã",
    corpo: r.frases.map((f) => f.texto).join(" ").slice(0, 380),
    url: "/admin",
  };
}
