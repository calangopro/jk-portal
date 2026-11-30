/**
 * O que a fábrica precisa de uma venda por fora: as peças, com numeração e
 * gravação, e a entrega.
 *
 * O formulário do vendedor manda um objeto; este arquivo confere e devolve no
 * formato que o banco guarda (0075). As peças saem no MESMO formato dos itens
 * de um pedido da Tray: o campo `info` é um texto só, com uma informação por
 * linha separada por `<br />` ("Numeração - Aro 01: 17"). É o formato que
 * `lerEspecificacoes` (`lib/fabrica/etapas.ts`) já abre, então o cartão da
 * fábrica é o mesmo para as duas origens.
 *
 * O TEXTO DA GRAVAÇÃO VAI COMO O CLIENTE ESCREVEU. Os sinais `<`, `>` e `&`
 * são trocados pela forma escrita por extenso só para atravessar o campo, e
 * voltam iguais na tela da fábrica: "Te amo <3" chega como "Te amo <3".
 *
 * Arquivo puro, para o teste rodar sem banco.
 */

/**
 * `a_combinar` e `a_confirmar` existem para a venda que vem da Kommo (cartão 51,
 * `lib/kommo/fabrica.ts`): a Kommo não diz como a peça chega nem se a gravação
 * é a laser ou manual, e o painel não palpita. A fábrica lê a frase por
 * extenso e pergunta a quem vendeu. O formulário só mostra essas opções quando
 * a venda já chega com elas.
 */
export type ModoDeEntrega = "retirada" | "correios" | "moto" | "a_combinar";
export type TipoDeGravacao = "sem" | "laser" | "manual" | "a_confirmar";

/** O que a fábrica lê quando a entrega não foi dita. */
export const ENTREGA_A_COMBINAR = "Entrega a combinar com o vendedor";

/**
 * O que a loja física detalha da peça (cartão 131). Tudo opcional: a venda por
 * fora e a OS aberta à mão continuam mandando só nome, numeração e gravação, e
 * o pedido antigo do balcão reabre igual.
 */
export type TipoDePecaDaLoja = "par" | "alianca" | "solitario" | "par_solitario" | "meia" | "anel" | "outro";
/** Onde vai o texto: dentro da aliança, na lateral ou em cima (a face de fora). */
export type LocalDeGravacao = "interna" | "lateral" | "externa";
export type OndeVaiAPedra = "aro1" | "aro2" | "anel" | "todas";
export type PedraDaPeca = { pedra: string; tamanho: string; quantidade: number; onde: OndeVaiAPedra; cor?: string };
/** O texto de um local de gravação, um por aro. */
export type GravacaoNoLocal = { local: LocalDeGravacao; aro1: string; aro2: string };

export const NOME_DO_TIPO_DE_PECA: Record<TipoDePecaDaLoja, string> = {
  par: "Par de alianças",
  alianca: "Uma aliança",
  solitario: "Anel solitário",
  par_solitario: "Par de alianças + solitário",
  meia: "Meia aliança",
  anel: "Anel",
  outro: "Outra peça",
};

export const NOME_DO_LOCAL: Record<LocalDeGravacao, string> = { interna: "dentro", lateral: "na lateral", externa: "em cima" };
const NOME_DO_ONDE: Record<OndeVaiAPedra, string> = { aro1: "aro 01", aro2: "aro 02", anel: "anel", todas: "todas as peças" };

export type PecaDoFormulario = {
  nome: string;
  /** Código do produto na Tray, quando a peça foi escolhida do catálogo. */
  codigo: string | null;
  quantidade: number;
  aro1: string;
  aro2: string;
  anel: string;
  gravacao: TipoDeGravacao;
  gravar1: string;
  gravar2: string;
  detalhes: string;
  tipo?: TipoDePecaDaLoja | "";
  /** O código do modelo (JK3501, o que estiver no papel). */
  modelo?: string;
  material?: string;
  /** Largura em milímetros, como a loja escreve ("3", "2,5"). */
  largura?: string;
  acabamento?: "lisa" | "com_pedra" | "";
  conforto?: "reta" | "anatomica" | "";
  pedras?: PedraDaPeca[];
  /** A gravação por local (dentro, lateral, em cima). Quando vem, substitui `gravar1` e `gravar2`. */
  locais?: GravacaoNoLocal[];
  /** Peça feita sob medida para o cliente: `detalhes` diz como. */
  personalizado?: boolean;
};

export type ProducaoDoFormulario = {
  pecas: PecaDoFormulario[];
  entrega: ModoDeEntrega;
  /** Nome da loja de retirada, como aparece na lista de lojas. */
  loja: string;
  endereco: string;
  cidade: string;
  uf: string;
};

export type ProducaoParaOBanco = {
  pecas: { nome: string; quantidade: number; info: string | null; produto_tray_id: string | null }[];
  entrega: string;
  endereco: string | null;
  cidade: string | null;
  uf: string | null;
  /** As peças em uma linha, para o campo "o que vendeu" quando ele veio vazio. */
  resumo: string;
};

export const PECA_VAZIA: PecaDoFormulario = { nome: "", codigo: null, quantidade: 1, aro1: "", aro2: "", anel: "", gravacao: "sem", gravar1: "", gravar2: "", detalhes: "" };
export const PRODUCAO_VAZIA: ProducaoDoFormulario = { pecas: [PECA_VAZIA], entrega: "retirada", loja: "", endereco: "", cidade: "", uf: "" };

export const TETO_DE_PECAS = 8;

const NOME_DA_GRAVACAO: Record<Exclude<TipoDeGravacao, "sem">, string> = {
  laser: "Gravação Laser",
  manual: "Gravação Manual",
  a_confirmar: "Laser ou manual, a confirmar com o vendedor",
};

const limpo = (v: unknown, max: number) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, max);
/** A gravação mantém os espaços do meio como foram digitados: só tira as pontas e as quebras de linha. */
const comoFoiEscrito = (v: unknown, max: number) => String(v ?? "").replace(/[\r\n]+/g, " ").trim().slice(0, max);
const escapar = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** O texto de uma peça no formato da loja. `null` quando a peça não tem nada a dizer além do nome. */
export function montarInfo(p: PecaDoFormulario): string | null {
  const linhas: string[] = [];
  if (p.personalizado) linhas.push("Peça personalizada: sim");
  if (p.tipo && p.tipo in NOME_DO_TIPO_DE_PECA) linhas.push(`Tipo: ${NOME_DO_TIPO_DE_PECA[p.tipo as TipoDePecaDaLoja]}`);
  const modelo = limpo(p.modelo, 40);
  if (modelo) linhas.push(`Modelo: ${escapar(modelo)}`);
  const material = limpo(p.material, 60);
  if (material) linhas.push(`Material: ${escapar(material)}`);
  const largura = limpo(p.largura, 10).replace(/\s*mm$/i, "");
  if (largura) linhas.push(`Largura: ${escapar(largura)} mm`);
  if (p.acabamento === "lisa") linhas.push("Acabamento: Lisa");
  else if (p.acabamento === "com_pedra") linhas.push("Acabamento: Com pedra");
  if (p.conforto === "reta") linhas.push("Conforto: Reta");
  else if (p.conforto === "anatomica") linhas.push("Conforto: Anatômica");
  const aro1 = limpo(p.aro1, 10);
  const aro2 = limpo(p.aro2, 10);
  const anel = limpo(p.anel, 10);
  if (aro1) linhas.push(`Numeração - Aro 01: ${escapar(aro1)}`);
  if (aro2) linhas.push(`Numeração - Aro 02: ${escapar(aro2)}`);
  if (anel) linhas.push(`Numeração Anel Solitário: ${escapar(anel)}`);
  for (const pd of p.pedras ?? []) {
    const pedra = limpo(pd.pedra, 40);
    if (!pedra) continue;
    const tamanho = limpo(pd.tamanho, 10).replace(/\s*mm$/i, "");
    const cor = limpo(pd.cor, 30);
    const onde = NOME_DO_ONDE[pd.onde] ?? "";
    const desc = [`${Math.max(1, Math.round(Number(pd.quantidade) || 1))}x ${pedra}`, tamanho ? `${tamanho} mm` : "", cor].filter(Boolean).join(" ");
    linhas.push(`Pedra${onde ? ` - ${onde}` : ""}: ${escapar(desc)}`);
  }
  const locais = (p.locais ?? []).filter((l) => l && l.local in NOME_DO_LOCAL);
  if (p.gravacao !== "sem" && locais.length) {
    linhas.push(`Modelo de Gravação: ${NOME_DA_GRAVACAO[p.gravacao]}`);
    linhas.push(`Local da gravação: ${locais.map((l) => NOME_DO_LOCAL[l.local]).join(", ")}`);
    for (const l of locais) {
      const g1 = comoFoiEscrito(l.aro1, 120);
      const g2 = comoFoiEscrito(l.aro2, 120);
      if (g1) linhas.push(`Gravação - Aro 01, ${NOME_DO_LOCAL[l.local]}: ${escapar(g1)}`);
      if (g2) linhas.push(`Gravação - Aro 02, ${NOME_DO_LOCAL[l.local]}: ${escapar(g2)}`);
    }
  } else if (p.gravacao !== "sem") {
    linhas.push(`Modelo de Gravação: ${NOME_DA_GRAVACAO[p.gravacao]}`);
    const g1 = comoFoiEscrito(p.gravar1, 120);
    const g2 = comoFoiEscrito(p.gravar2, 120);
    if (p.gravacao === "a_confirmar" && g1 && !g2) {
      // Veio um texto só, sem dizer de qual aro: não vira "Aro 01" por palpite.
      linhas.push(`Gravação, aro a confirmar: ${escapar(g1)}`);
    } else {
      if (g1) linhas.push(`Gravação - Aro 01: ${escapar(g1)}`);
      if (g2) linhas.push(`Gravação - Aro 02: ${escapar(g2)}`);
    }
  }
  const detalhes = limpo(p.detalhes, 300);
  if (detalhes) linhas.push(`Detalhes: ${escapar(detalhes)}`);
  return linhas.length ? `${linhas.join("<br />")}<br />` : null;
}

const PEDRA_ONDE = new Set<OndeVaiAPedra>(["aro1", "aro2", "anel", "todas"]);

/** As pedras que vieram do formulário: até 6 por peça, quantidade de 1 a 200. */
export function lerPedras(v: unknown): PedraDaPeca[] {
  if (!Array.isArray(v)) return [];
  return v
    .slice(0, 6)
    .map((x) => (x ?? {}) as Partial<PedraDaPeca>)
    .map((x) => ({
      pedra: limpo(x.pedra, 40),
      tamanho: limpo(x.tamanho, 10),
      quantidade: Math.min(200, Math.max(1, Math.round(Number(x.quantidade) || 1))),
      onde: PEDRA_ONDE.has(x.onde as OndeVaiAPedra) ? (x.onde as OndeVaiAPedra) : "todas",
      cor: limpo(x.cor, 30),
    }))
    .filter((x) => x.pedra);
}

/** Os locais de gravação, sem repetir local. */
export function lerLocais(v: unknown): GravacaoNoLocal[] {
  if (!Array.isArray(v)) return [];
  const vistos = new Set<string>();
  const lista: GravacaoNoLocal[] = [];
  for (const x of v.slice(0, 3)) {
    const l = (x ?? {}) as Partial<GravacaoNoLocal>;
    if (!l.local || !(l.local in NOME_DO_LOCAL) || vistos.has(l.local)) continue;
    vistos.add(l.local);
    lista.push({ local: l.local, aro1: String(l.aro1 ?? ""), aro2: String(l.aro2 ?? "") });
  }
  return lista;
}

type Lida = { ok: true; producao: ProducaoParaOBanco } | { ok: false; erro: string };

/**
 * Confere o que veio do formulário. Toda recusa volta com a frase que a pessoa
 * precisa ler para consertar, dizendo qual peça.
 */
export function lerProducao(v: unknown): Lida {
  if (!v || typeof v !== "object") return { ok: false, erro: "Não deu para ler as peças da venda." };
  const o = v as Partial<ProducaoDoFormulario>;
  const cruas = Array.isArray(o.pecas) ? o.pecas : [];
  if (cruas.length === 0) return { ok: false, erro: "Diga pelo menos uma peça para a fábrica." };
  if (cruas.length > TETO_DE_PECAS) return { ok: false, erro: `Cabem até ${TETO_DE_PECAS} peças por venda.` };

  const pecas: ProducaoParaOBanco["pecas"] = [];
  for (let i = 0; i < cruas.length; i++) {
    const c = (cruas[i] ?? {}) as Partial<PecaDoFormulario>;
    const n = cruas.length > 1 ? ` da peça ${i + 1}` : "";
    const nome = limpo(c.nome, 200);
    if (!nome) return { ok: false, erro: `Falta dizer qual é o produto${n}.` };
    const quantidade = Math.round(Number(c.quantidade));
    if (!Number.isFinite(quantidade) || quantidade < 1 || quantidade > 20) return { ok: false, erro: `A quantidade${n} precisa ficar entre 1 e 20.` };
    const gravacao: TipoDeGravacao = c.gravacao === "laser" || c.gravacao === "manual" || c.gravacao === "a_confirmar" ? c.gravacao : "sem";
    const locais = lerLocais(c.locais);
    const temTexto = Boolean(comoFoiEscrito(c.gravar1, 120) || comoFoiEscrito(c.gravar2, 120) || locais.some((l) => comoFoiEscrito(l.aro1, 120) || comoFoiEscrito(l.aro2, 120)));
    if (gravacao !== "sem" && Array.isArray(c.locais) && c.locais.length && !locais.length) return { ok: false, erro: `Escolha onde vai a gravação${n}: dentro, na lateral ou em cima.` };
    const semTextoNoLocal = locais.find((l) => !comoFoiEscrito(l.aro1, 120) && !comoFoiEscrito(l.aro2, 120));
    if (gravacao !== "sem" && semTextoNoLocal) return { ok: false, erro: `Escreva o que gravar ${NOME_DO_LOCAL[semTextoNoLocal.local]}${n}, ou tire esse local.` };
    if (gravacao === "sem" && temTexto) return { ok: false, erro: `Há texto para gravar${n}, mas falta escolher se a gravação é a laser ou manual.` };
    if (gravacao !== "sem" && !temTexto) return { ok: false, erro: `Você escolheu gravação${n}, mas não escreveu o que gravar.` };
    const peca: PecaDoFormulario = {
      nome, codigo: /^[0-9A-Za-z-]{1,20}$/.test(String(c.codigo ?? "")) ? String(c.codigo) : null, quantidade,
      aro1: String(c.aro1 ?? ""), aro2: String(c.aro2 ?? ""), anel: String(c.anel ?? ""), gravacao,
      gravar1: String(c.gravar1 ?? ""), gravar2: String(c.gravar2 ?? ""), detalhes: String(c.detalhes ?? ""),
      tipo: typeof c.tipo === "string" && c.tipo in NOME_DO_TIPO_DE_PECA ? (c.tipo as TipoDePecaDaLoja) : "",
      modelo: String(c.modelo ?? ""), material: String(c.material ?? ""), largura: String(c.largura ?? ""),
      acabamento: c.acabamento === "lisa" || c.acabamento === "com_pedra" ? c.acabamento : "",
      conforto: c.conforto === "reta" || c.conforto === "anatomica" ? c.conforto : "",
      pedras: lerPedras(c.pedras),
      locais: gravacao === "sem" ? [] : locais,
      personalizado: c.personalizado === true,
    };
    if (peca.personalizado && !limpo(peca.detalhes, 300)) return { ok: false, erro: `Peça personalizada${n}: diga como ela é nos detalhes.` };
    pecas.push({ nome, quantidade, info: montarInfo(peca), produto_tray_id: peca.codigo });
  }

  const resumo = pecas.map((p) => `${p.quantidade}× ${p.nome}`).join(", ").slice(0, 300);
  const endereco = limpo(o.endereco, 300);
  const cidade = limpo(o.cidade, 80);
  const uf = limpo(o.uf, 2).toUpperCase();

  if (o.entrega === "retirada") {
    const loja = limpo(o.loja, 90);
    if (!loja) return { ok: false, erro: "Escolha em qual loja o cliente vai retirar." };
    return { ok: true, producao: { pecas, entrega: `Retire na loja do ${loja}`, endereco: null, cidade: null, uf: null, resumo } };
  }
  if (o.entrega === "correios" || o.entrega === "moto") {
    if (endereco.length < 10) return { ok: false, erro: "Escreva o endereço de entrega completo, com número e CEP." };
    if (o.entrega === "correios") {
      if (!cidade || !/^[A-Z]{2}$/.test(uf)) return { ok: false, erro: "Para os Correios, diga a cidade e o estado com duas letras, por exemplo SP." };
      return { ok: true, producao: { pecas, entrega: "Correios", endereco, cidade, uf, resumo } };
    }
    return { ok: true, producao: { pecas, entrega: "Entrega por Motoboy", endereco, cidade: cidade || null, uf: /^[A-Z]{2}$/.test(uf) ? uf : null, resumo } };
  }
  if (o.entrega === "a_combinar") {
    return { ok: true, producao: { pecas, entrega: ENTREGA_A_COMBINAR, endereco: endereco || null, cidade: cidade || null, uf: /^[A-Z]{2}$/.test(uf) ? uf : null, resumo } };
  }
  return { ok: false, erro: "Escolha como a peça vai chegar ao cliente." };
}
