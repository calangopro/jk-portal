/**
 * Os posts turbinados pelo Business Suite, acompanhados no Social Media
 * (cartão 144). Arquivo puro: recebe as linhas que a leitura de anúncios já
 * grava em `anuncios_itens` (nível campanha) e devolve a tela pronta, sem banco
 * e sem rede, para o teste rodar sozinho.
 *
 * O que foi MEDIDO no Meta em 09/12/2026, e sustenta a conta: o turbinado com
 * objetivo "visitas ao perfil" vira uma campanha de objetivo LINK_CLICKS com o
 * conjunto otimizando para VISIT_INSTAGRAM_PROFILE (destino INSTAGRAM_PROFILE),
 * e a visita ao perfil chega como `link_click`, que é o mesmo número que a
 * leitura grava em `cliques` (inline_link_clicks). O nome da campanha é o que o
 * Business Suite dá: "Post do Instagram: <começo da legenda>...".
 *
 * As réguas daqui são PREMISSA, e a tela diz isso: o teto do mês é a decisão do
 * Filipe de 09/12/2026 (R$ 1.500 por mês COM o imposto da fatura do Meta), e a
 * sugestão de pausar é a conta combinada com ele (depois de 7 dias, custo por
 * visita bem acima da média dos outros). Nada aqui pausa nada: é sugestão.
 */

/** Teto do mês para os turbinados, COM o imposto da fatura do Meta. Premissa. */
export const TETO_DO_MES = 1500;
/** Só julga depois de tantos dias no ar: antes disso o Meta ainda está aprendendo. */
export const DIAS_PARA_JULGAR = 7;
/** Custo por visita acima de 1,5 vez a média dos outros turbinados vira "Pausar?". */
export const CUSTO_ACIMA = 1.5;
/** Abaixo deste gasto (com imposto) não há número para julgar. */
export const GASTO_MINIMO_PARA_JULGAR = 20;
/** Com menos dias que isso desde o primeiro turbinado, o ganho de seguidores por dia ainda não compara com a semana antes. */
export const DIAS_PARA_COMPARAR_SEGUIDORES = 3;
/** Quantos dias fechados entram no ritmo da projeção. */
const DIAS_DO_RITMO = 3;

/** O nome que o Business Suite dá à campanha de um post turbinado. */
const NOME_DO_TURBINADO = /^(post|reel|story|mídia|midia|v[ií]deo) do (instagram|facebook)\b\s*:?\s*/i;

export function ehTurbinado(nome: string | null | undefined): boolean {
  return NOME_DO_TURBINADO.test((nome ?? "").trim());
}

/** O começo da legenda que o nome traz, sem o prefixo e sem as reticências do corte. */
export function textoDoTurbinado(nome: string): string {
  return nome.trim().replace(NOME_DO_TURBINADO, "").replace(/(\.\.\.|…)\s*$/, "").trim();
}

/** De onde o turbinado saiu, pelo prefixo do nome. */
export function redeDoTurbinado(nome: string): "instagram" | "facebook" {
  return /do facebook/i.test(nome) ? "facebook" : "instagram";
}

/** Letras e números, sem acento, sem emoji e sem espaço repetido: é o que dá para comparar entre o nome e a legenda. */
export function normalizar(texto: string): string {
  return texto
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

export type LinhaDoTurbinado = {
  dia: string;
  item_id: string;
  nome: string;
  ativo: boolean | null;
  gasto: number;
  impressoes: number;
  cliques: number;
};

export type PostDoTurbinado = {
  id: string;
  rede: string;
  legenda: string | null;
  link: string | null;
  miniatura_url: string | null;
  publicado_em: string | null;
};

export type SeguidoresDoDia = { dia: string; seguidores: number | null };

export type Turbinado = {
  id: string;
  nome: string;
  texto: string;
  rede: "instagram" | "facebook";
  post: PostDoTurbinado | null;
  ativo: boolean | null;
  inicio: string;
  ultimoDia: string;
  /** Dias desde o primeiro gasto, contando hoje. */
  dias: number;
  gasto: number;
  gastoComImposto: number;
  impressoes: number;
  visitas: number;
  /** Custo de cada visita ao perfil, com o imposto. Nulo sem visita. */
  custoPorVisita: number | null;
  /** Gasto com imposto, dia a dia, para a linhazinha. */
  porDia: number[];
  sugestao: "pausar" | null;
  motivo: string | null;
};

export type ResumoDosTurbinados = {
  turbinados: Turbinado[];
  mes: {
    /** AAAA-MM */
    mes: string;
    gastoComImposto: number;
    teto: number;
    /** Ritmo por dia (com imposto), pela média dos últimos dias fechados. Nulo sem dia fechado. */
    ritmoPorDia: number | null;
    /** Onde o mês fecha se nada mudar. Nulo sem ritmo. */
    projecao: number | null;
    diasRestantes: number;
  };
  /** Custo médio de cada visita ao perfil, de todos os turbinados com gasto. */
  custoMedioPorVisita: number | null;
  seguidores: {
    /** Primeiro dia com turbinado ligado. */
    desde: string | null;
    /** Seguidores ganhos por dia nos 7 dias antes. Nulo sem leitura. */
    antesPorDia: number | null;
    /** Seguidores ganhos por dia desde que os turbinados começaram. Nulo sem leitura ou com menos de 3 dias. */
    desdePorDia: number | null;
    ganhoDesde: number | null;
  };
};

const centavos = (n: number) => Math.round(n * 100) / 100;

function somarDias(dia: string, n: number): string {
  const d = new Date(`${dia}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

function diasEntre(de: string, ate: string): number {
  return Math.round((Date.parse(`${ate}T12:00:00Z`) - Date.parse(`${de}T12:00:00Z`)) / 86_400_000);
}

function diasDoMes(mes: string): number {
  const [a, m] = mes.split("-").map(Number);
  return new Date(Date.UTC(a, m, 0)).getUTCDate();
}

/**
 * O post de onde o turbinado saiu: a publicação da mesma rede cuja legenda
 * começa com o texto do nome. Com mais de uma, vale a mais recente publicada
 * até o começo do turbinado (é o post que existia quando alguém turbinou).
 */
export function acharPost(texto: string, rede: string, inicio: string, posts: PostDoTurbinado[]): PostDoTurbinado | null {
  const alvo = normalizar(texto);
  if (alvo.length < 8) return null;
  const candidatos = posts
    .filter((p) => p.rede === rede && normalizar(p.legenda ?? "").startsWith(alvo))
    .sort((a, b) => (b.publicado_em ?? "").localeCompare(a.publicado_em ?? ""));
  return candidatos.find((p) => !p.publicado_em || p.publicado_em.slice(0, 10) <= inicio) ?? candidatos[0] ?? null;
}

/** Seguidores ganhos por dia entre dois dias com leitura. Nulo sem as duas pontas. */
function ganhoPorDia(serie: Map<string, number>, de: string, ate: string): { ganho: number; porDia: number } | null {
  const a = serie.get(de);
  const b = serie.get(ate);
  const dias = diasEntre(de, ate);
  if (a === undefined || b === undefined || dias <= 0) return null;
  return { ganho: b - a, porDia: (b - a) / dias };
}

/** O último dia com leitura de seguidores até `ate`. */
function ultimoComLeitura(serie: Map<string, number>, ate: string): string | null {
  const dias = [...serie.keys()].filter((d) => d <= ate).sort();
  return dias.at(-1) ?? null;
}

export function montarTurbinados(entrada: {
  linhas: LinhaDoTurbinado[];
  posts: PostDoTurbinado[];
  seguidores: SeguidoresDoDia[];
  hoje: string;
  imposto: number;
  teto?: number;
}): ResumoDosTurbinados {
  const { hoje, imposto } = entrada;
  const teto = entrada.teto ?? TETO_DO_MES;
  const comImposto = (g: number) => centavos(g * (1 + imposto));
  const linhas = entrada.linhas.filter((l) => ehTurbinado(l.nome));

  // Um turbinado por campanha; o nome e a situação valem os do dia mais recente.
  const porItem = new Map<string, LinhaDoTurbinado[]>();
  for (const l of linhas) {
    const lista = porItem.get(l.item_id) ?? [];
    lista.push(l);
    porItem.set(l.item_id, lista);
  }

  const turbinados: Turbinado[] = [];
  for (const [id, dias] of porItem) {
    dias.sort((a, b) => a.dia.localeCompare(b.dia));
    const ultima = dias[dias.length - 1];
    const inicio = dias[0].dia;
    const gasto = centavos(dias.reduce((s, d) => s + Number(d.gasto || 0), 0));
    const visitas = dias.reduce((s, d) => s + Number(d.cliques || 0), 0);
    const gastoComImposto = comImposto(gasto);
    const texto = textoDoTurbinado(ultima.nome);
    const rede = redeDoTurbinado(ultima.nome);
    const serie: number[] = [];
    for (let d = inicio; d <= ultima.dia; d = somarDias(d, 1)) {
      const doDia = dias.filter((x) => x.dia === d).reduce((s, x) => s + Number(x.gasto || 0), 0);
      serie.push(comImposto(doDia));
    }
    turbinados.push({
      id,
      nome: ultima.nome,
      texto,
      rede,
      post: acharPost(texto, rede, inicio, entrada.posts),
      ativo: ultima.ativo,
      inicio,
      ultimoDia: ultima.dia,
      dias: diasEntre(inicio, hoje) + 1,
      gasto,
      gastoComImposto,
      impressoes: dias.reduce((s, d) => s + Number(d.impressoes || 0), 0),
      visitas,
      custoPorVisita: visitas > 0 ? centavos(gastoComImposto / visitas) : null,
      porDia: serie,
      sugestao: null,
      motivo: null,
    });
  }

  // A sugestão: cada um contra a média dos OUTROS, para o pior não puxar a média dele mesmo.
  for (const t of turbinados) {
    if (t.ativo === false || t.dias < DIAS_PARA_JULGAR || t.gastoComImposto < GASTO_MINIMO_PARA_JULGAR) continue;
    const outros = turbinados.filter((o) => o.id !== t.id && o.visitas > 0);
    const gastoDosOutros = outros.reduce((s, o) => s + o.gastoComImposto, 0);
    const visitasDosOutros = outros.reduce((s, o) => s + o.visitas, 0);
    const media = visitasDosOutros > 0 ? gastoDosOutros / visitasDosOutros : null;
    if (t.visitas === 0) {
      t.sugestao = "pausar";
      t.motivo = `Gastou ${dinheiro(t.gastoComImposto)} em ${t.dias} dias sem nenhuma visita ao perfil.`;
    } else if (media !== null && t.custoPorVisita !== null && t.custoPorVisita > media * CUSTO_ACIMA) {
      t.sugestao = "pausar";
      t.motivo = `Cada visita ao perfil sai por ${dinheiro(t.custoPorVisita)}, contra ${dinheiro(centavos(media))} na média dos outros turbinados.`;
    }
  }

  turbinados.sort((a, b) => Number(b.ativo === true) - Number(a.ativo === true) || b.gastoComImposto - a.gastoComImposto);

  // O mês: o gasto de cada dia do mês corrente e o ritmo dos últimos dias fechados.
  const mes = hoje.slice(0, 7);
  const porDiaDoMes = new Map<string, number>();
  for (const l of linhas) {
    if (!l.dia.startsWith(mes)) continue;
    porDiaDoMes.set(l.dia, (porDiaDoMes.get(l.dia) ?? 0) + Number(l.gasto || 0));
  }
  const gastoDoMes = comImposto([...porDiaDoMes.values()].reduce((s, g) => s + g, 0));
  const fechados = [...porDiaDoMes.keys()].filter((d) => d < hoje).sort().slice(-DIAS_DO_RITMO);
  // Sem dia fechado no mês, o ritmo sai dos dias fechados de antes (o mês acabou de virar).
  const todosOsDias = new Map<string, number>();
  for (const l of linhas) todosOsDias.set(l.dia, (todosOsDias.get(l.dia) ?? 0) + Number(l.gasto || 0));
  const doRitmo = fechados.length ? fechados : [...todosOsDias.keys()].filter((d) => d < hoje).sort().slice(-DIAS_DO_RITMO);
  const ritmoPorDia = doRitmo.length ? comImposto(doRitmo.reduce((s, d) => s + (todosOsDias.get(d) ?? 0), 0) / doRitmo.length) : null;
  const diasRestantes = diasDoMes(mes) - Number(hoje.slice(8, 10));
  // Hoje entra pelo que falta do dia: o gasto de hoje ainda não fechou, então conta o ritmo cheio no lugar dele.
  const gastoDeHoje = comImposto(porDiaDoMes.get(hoje) ?? 0);
  const projecao = ritmoPorDia === null ? null : centavos(gastoDoMes - gastoDeHoje + ritmoPorDia * (diasRestantes + 1));

  const custoGeral = (() => {
    const v = turbinados.reduce((s, t) => s + t.visitas, 0);
    return v > 0 ? centavos(turbinados.reduce((s, t) => s + t.gastoComImposto, 0) / v) : null;
  })();

  // Seguidores: o ganho por dia antes e depois do primeiro turbinado.
  const serie = new Map<string, number>();
  for (const s of entrada.seguidores) if (typeof s.seguidores === "number" && s.seguidores > 0) serie.set(s.dia, s.seguidores);
  const desde = turbinados.length ? turbinados.map((t) => t.inicio).sort()[0] : null;
  let antesPorDia: number | null = null;
  let desdePorDia: number | null = null;
  let ganhoDesde: number | null = null;
  if (desde) {
    const vespera = somarDias(desde, -1);
    const antes = ganhoPorDia(serie, somarDias(vespera, -7), vespera);
    antesPorDia = antes ? Math.round(antes.porDia * 10) / 10 : null;
    const fim = ultimoComLeitura(serie, hoje);
    const depois = fim && fim > vespera ? ganhoPorDia(serie, vespera, fim) : null;
    desdePorDia = depois && fim && diasEntre(vespera, fim) >= DIAS_PARA_COMPARAR_SEGUIDORES ? Math.round(depois.porDia * 10) / 10 : null;
    ganhoDesde = depois ? depois.ganho : null;
  }

  return {
    turbinados,
    mes: { mes, gastoComImposto: gastoDoMes, teto, ritmoPorDia, projecao, diasRestantes },
    custoMedioPorVisita: custoGeral,
    seguidores: { desde, antesPorDia, desdePorDia, ganhoDesde },
  };
}

export function dinheiro(n: number): string {
  return n.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}
