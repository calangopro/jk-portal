/**
 * Prospecção ativa: a lista do dia de cada vendedor (cartão 106).
 *
 * É CONTA, não tabela, como as oportunidades. O banco entrega as bases
 * (`base_da_prospeccao`, 0215) e as oportunidades com data já calculadas, e
 * este arquivo decide: quem entra hoje, em que ordem, com qual vendedor, o que
 * dizer e o que oferecer.
 *
 * As bases, da mais urgente para a menos:
 *  - as oportunidades com data (aniversário, casamento chegando, um ano da compra);
 *  - quem deixou o contato no pop-up, na bio ou no grupo e não comprou;
 *  - a escada do casal: comprou aliança de namoro e não comprou de noivado nem de casamento;
 *  - as conversas do e-commerce na Kommo que fecharam sem retorno;
 *  - quem comprou em prata e nunca em ouro.
 *
 * O TEXTO É REGRA ESCRITA, sem modelo de linguagem, e não promete o que a JK
 * não decidiu: nada de desconto, prazo, brinde ou serviço grátis. Onde a
 * oferta depende de uma condição da casa (o upgrade de prata para ouro), o
 * texto manda combinar antes.
 *
 * Os prazos e tamanhos daqui são PREMISSA nossa, ditos na tela, e não regra
 * da JK. `ESPERA` e `JANELAS` vão como parâmetro para o banco, para o prazo
 * morar num lugar só.
 *
 * Arquivo puro e sozinho, para o teste rodar sem banco: não importa função de
 * arquivo irmão (só tipo).
 */
import type { TipoDeOportunidade } from "./oportunidades.ts";

// ------------------------------------------------------------- premissas

export type Fonte = "oportunidade" | "escada" | "prata_para_ouro" | "contato_sem_compra" | "kommo_perdido";
export type Resultado = "falei" | "sem_resposta" | "vendeu" | "nao_quer" | "numero_errado";

export const FONTES: Fonte[] = ["oportunidade", "contato_sem_compra", "escada", "kommo_perdido", "prata_para_ouro"];
export const RESULTADOS: Resultado[] = ["falei", "sem_resposta", "vendeu", "nao_quer", "numero_errado"];

export const NOME_DA_FONTE: Record<Fonte, string> = {
  oportunidade: "Data do cliente",
  contato_sem_compra: "Contato sem compra",
  escada: "Escada do casal",
  kommo_perdido: "Conversa sem retorno",
  prata_para_ouro: "Prata para ouro",
};

export const NOME_DO_RESULTADO: Record<Resultado, string> = {
  falei: "Falei",
  sem_resposta: "Sem resposta",
  vendeu: "Vendeu",
  nao_quer: "Não quer contato",
  numero_errado: "Número errado",
};

/**
 * Depois de um contato, quantos dias até o nome voltar a alguma lista.
 * Sem resposta volta logo, mas três sem resposta seguidas (dentro do prazo
 * longo) põem o nome para descansar. "Não quer" e "número errado" não voltam.
 */
export const ESPERA = { falei: 45, vendeu: 90, sem_resposta: 3, sem_resposta_seguidas: 3, sem_resposta_longa: 60 };

/**
 * Quem entra em cada base, em dias desde a compra, o contato ou a conversa.
 * Namoro com menos de seis meses ainda está no começo; contato de hoje é do
 * grupo e do pop-up, e só entra no dia seguinte.
 */
export const JANELAS = {
  // Cartão 108: o contato sem compra é chamado em três toques, no dia 1, no dia 7 e no dia 21.
  toque_2: 7,
  toque_3: 21,
  escada_de: 180,
  escada_ate: 540,
  prata_de: 180,
  prata_ate: 365,
  contato_de: 1,
  contato_ate: 90,
  kommo_de: 20,
  kommo_ate: 150,
};

/** Só as conversas fechadas por falta de resposta ou por pesquisa. Duplicado, SAC e cadastro de grupo ficam de fora. */
export const KOMMO_MOTIVOS = ["Sem retorno", "Só pesquisando", "Comprado do concorrente"];

/** Quantos nomes por dia na lista de cada vendedor, e quanto "puxar mais" acrescenta. PREMISSA: a JK diz quanto cada um faz bem. */
export const POR_DIA = 15;
export const MAIS = 5;

/** Teto de nomes da mesma base na lista do dia, para a lista não virar só uma coisa. As datas não entram no teto. */
export const TETO_POR_FONTE = 6;

/** Quantos candidatos de cada base o banco manda. */
export const LIMITE_DA_BASE = 80;

// ------------------------------------------------------------- entradas

/** Quem já cuida do cliente, na ordem de quem manda: a ficha, o último pedido marcado, a última venda por fora, a Kommo. */
export type Donos = { ficha?: string | null; pedido?: string | null; por_fora?: string | null; kommo?: string | null };

export type Peca = { pedido: number | null; dia: string; nome: string; info: string | null };

type Comum = {
  /** A chave do cliente (telefone, quase sempre). */
  chave: string;
  ref: string;
  /** Nome arrumado ("Maria da Silva"). */
  cliente: string | null;
  telefone: string | null;
  cidade?: string | null;
  uf?: string | null;
  donos?: Donos;
};

export type Candidato =
  | (Comum & {
      fonte: "oportunidade";
      tipo: TipoDeOportunidade;
      ocorrencia: string;
      emDias: number;
      titulo: string;
      motivo: string;
      oferecer: string;
      parNome?: string | null;
    })
  | (Comum & { fonte: "escada"; dia: string; pecas: Peca[] })
  | (Comum & { fonte: "prata_para_ouro"; dia: string; pecas: Peca[] })
  | (Comum & {
      fonte: "contato_sem_compra";
      criadoEm: string;
      momento: string | null;
      origem: string | null;
      campanha: string | null;
      /** Cartão 108: qual dos três toques é este (1, 2 ou 3). */
      toque?: number;
      /** Cartão 108: as páginas de produto em que a pessoa chegou, pelo visitante do coletor. */
      olhou?: { nome: string; visitas: number }[];
    })
  | (Comum & { fonte: "kommo_perdido"; criadoEm: string; motivoCompra: string | null; perda: string | null });

export type ContatoDeHoje = {
  id: number;
  chave: string;
  fonte: Fonte;
  tipo: string | null;
  ref: string;
  ocorrencia: string | null;
  resultado: Resultado;
  cliente: string | null;
  motivo: string | null;
  vendedor: string;
  em: string;
};

export type Vendedor = { id: string; nome: string };

// ------------------------------------------------------------- as contas

const dois = (n: number) => String(n).padStart(2, "0");
const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];

/** Dias corridos de `de` (AAAA-MM-DD ou instante) até `hoje`. */
export function diasDesde(de: string, hoje: string): number {
  return Math.round((Date.parse(`${hoje}T00:00:00Z`) - Date.parse(`${de.slice(0, 10)}T00:00:00Z`)) / 86_400_000);
}

/** Meses inteiros entre o dia e hoje, como se conta de cabeça. */
export function mesesDesde(dia: string, hoje: string): number {
  const m = (Number(hoje.slice(0, 4)) - Number(dia.slice(0, 4))) * 12 + Number(hoje.slice(5, 7)) - Number(dia.slice(5, 7));
  return Number(hoje.slice(8, 10)) < Number(dia.slice(8, 10)) ? m - 1 : m;
}

export function mesPorExtenso(dia: string): string {
  return `${MESES[Number(dia.slice(5, 7)) - 1]} de ${dia.slice(0, 4)}`;
}

function quando(dias: number): string {
  if (dias <= 0) return "hoje";
  if (dias === 1) return "ontem";
  return `há ${dias} dias`;
}

/** As numerações escritas no pedido: "Numeração - Aro 01: 17<br />Numeração - Aro 02: 22" vira [17, 22]. O solitário fica de fora. */
export function arosDoPedido(info: string | null | undefined): string[] {
  const aros: string[] = [];
  for (const m of (info ?? "").matchAll(/Numera[çc][ãa]o\s*-\s*Aro\s*\d+\s*:\s*([0-9]{1,2}(?:[.,]5)?)/gi)) aros.push(m[1].replace(".", ","));
  return aros;
}

function emLista(itens: string[]): string {
  if (itens.length <= 1) return itens.join("");
  return `${itens.slice(0, -1).join(", ")} e ${itens[itens.length - 1]}`;
}

const semAcento = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

/** "Par de Alianças de Prata Eternal Love + Anel ... - 3mm (Disponibilidade...)" vira "o par de alianças Eternal Love". */
export function pecaCurta(nome: string): string {
  const base = nome.split(/\s+\+\s+|\s+-\s+|\s*\(/)[0].trim();
  const n = semAcento(base);
  // Item de pedido feito à mão ("PEDIDO PERSONALIZADO SITE") não tem modelo para citar.
  if (/pedido|personalizad/.test(n)) return "a peça personalizada";
  const modelo = base
    .replace(/^(par\s+de\s+)?(alian[çc]as?|an[ée]is|anel)\s+(de\s+)?/i, "")
    .replace(/\b(de\s+)?(prata|ouro)(\s+\d+k?)?(\s+com\s+\w+)?\b/gi, "")
    .replace(/\s+/g, " ")
    .trim();
  const tipo = /^par\b/.test(n) ? "o par de alianças" : /^(anel|aneis)/.test(n) ? "o anel" : /^alianca/.test(n) ? "a aliança" : "a peça";
  return modelo ? `${tipo} ${modelo}` : tipo;
}

/** A peça de namoro mais recente (para a escada) ou a de prata mais recente (para o upgrade). */
function pecaDaBase(c: { pecas: Peca[]; dia: string }, namoro: boolean): Peca | null {
  const daBase = c.pecas.filter((p) => (namoro ? /namoro|compromisso/.test(semAcento(p.nome)) : /\bprata\b/.test(semAcento(p.nome))));
  return daBase.filter((p) => p.dia === c.dia)[0] ?? daBase[daBase.length - 1] ?? null;
}

const MOMENTO: Record<string, { procura: string; oferecer: string }> = {
  namoro: { procura: "procurando alianças de namoro", oferecer: "Alianças de namoro." },
  noivado: { procura: "pensando no noivado", oferecer: "Anel de noivado e as alianças." },
  casamento: { procura: "procurando alianças de casamento", oferecer: "Alianças de casamento. Confirme o prazo de produção antes de combinar a entrega." },
  presente: { procura: "procurando um presente", oferecer: "Presente: anel, colar ou brinco." },
  "compra propria": { procura: "procurando uma peça", oferecer: "Perguntar o que procura e mostrar as peças." },
};

function momentoDe(v: string | null): (typeof MOMENTO)[string] | null {
  return v ? MOMENTO[semAcento(v).trim()] ?? null : null;
}

const ONDE: Record<string, string> = { loja: "no pop-up da loja", bio: "no link da bio", grupo: "para o grupo de ofertas" };

/** Cartão 108: o nome da campanha que trouxe o contato, como a pessoa conhece (a chave gravada no contato é curta). */
export const NOME_DA_CAMPANHA: Record<string, string> = {
  black: "Black Friday",
  bf: "Black Friday",
  esq: "Esquenta",
  esquenta: "Esquenta",
  aniversario: "Aniversário JK",
  natal: "Natal",
  ano_novo: "Ano novo",
  anonovo: "Ano novo",
};

/** O peso de cada toque da cadência: o primeiro vem antes de tudo que não tem data; os outros, logo atrás. PREMISSA. */
export const PESO_DO_TOQUE: Record<number, number> = { 1: 82, 2: 72, 3: 66 };

/** "Par de Alianças de Prata Eternal Love + Anel ... - 3mm" fica "Par de Alianças de Prata Eternal Love". */
function nomeDoQueOlhou(nome: string): string {
  return nome.split(/\s+\+\s+|\s+-\s+|\s*\(/)[0].trim();
}

/** Peso na fila: quanto maior, mais cedo na lista do dia. */
export function pesoDe(c: Candidato, hoje: string): number {
  switch (c.fonte) {
    case "oportunidade": {
      const longe = Math.abs(c.emDias);
      if (c.tipo === "casamento_chegando") return 100;
      if (c.tipo === "namoro_sem_noivado" || c.tipo === "um_ano_da_compra") return 70 - Math.min(longe, 30) / 3;
      return 92 - Math.min(longe, 12);
    }
    case "contato_sem_compra":
      return PESO_DO_TOQUE[c.toque ?? 1] ?? 66;
    case "escada":
      return 60 + Math.min(mesesDesde(c.dia, hoje), 18) / 2;
    case "kommo_perdido":
      return 50 - Math.min(diasDesde(c.criadoEm, hoje), 150) / 30;
    case "prata_para_ouro":
      return 40;
  }
}

/**
 * Quem já cuida do cliente, se for um vendedor ativo: a ficha, o último pedido
 * marcado, a última venda por fora, a Kommo. É SÓ INFORMAÇÃO (cartão 121): a
 * lista é uma só e qualquer vendedor atende qualquer cliente.
 */
export function quemCuida(donos: Donos | undefined, vendedores: string[]): string | null {
  return deOndeCuida(donos, vendedores)?.id ?? null;
}

export type PorOndeCuida = keyof Donos;

/** O mesmo que `quemCuida`, dizendo de onde veio (cartão 139: "já atendido" sozinho parecia "já chamou hoje"). */
export function deOndeCuida(donos: Donos | undefined, vendedores: string[]): { id: string; por: PorOndeCuida } | null {
  for (const por of ["ficha", "pedido", "por_fora", "kommo"] as const) {
    const id = donos?.[por];
    if (id && vendedores.includes(id)) return { id, por };
  }
  return null;
}

/** A frase de quem cuida, com o motivo. `nome` é o primeiro nome do vendedor. */
export function textoDeQuemCuida(nome: string, por: PorOndeCuida | null): string {
  const motivo: Record<PorOndeCuida, string> = {
    ficha: `${nome} cuida deste cliente (está na ficha)`,
    pedido: `${nome} vendeu o último pedido deste cliente`,
    por_fora: `${nome} lançou a última venda por fora deste cliente`,
    kommo: `${nome} é o responsável por este cliente na Kommo`,
  };
  return `${por ? motivo[por] : `${nome} já atendeu este cliente`}. Não quer dizer que chamou hoje: qualquer vendedor pode chamar.`;
}

export type ItemDaLista = {
  id: string;
  chave: string;
  ref: string;
  fonte: Fonte;
  tipo: TipoDeOportunidade | null;
  ocorrencia: string | null;
  /** Só nas oportunidades: dias até a data. */
  emDias: number | null;
  cliente: string | null;
  telefone: string | null;
  cidade: string | null;
  uf: string | null;
  /** A referência abre a ficha do cliente (pedido, venda ou contato). A da Kommo não abre. */
  abreFicha: boolean;
  titulo: string;
  motivo: string;
  oferecer: string;
  /** O começo da conversa, com o nome de quem abriu a tela (é quem vai mandar). O vendedor ajusta antes de enviar. */
  frase: string;
  /** Quem já cuida do cliente (informação; não reserva nada). */
  cuida: string | null;
  /** De onde vem quem cuida (cartão 139). */
  cuidaPor: PorOndeCuida | null;
  peso: number;
};

export const idDoItem = (i: { fonte: string; ref: string; tipo?: string | null; ocorrencia?: string | null }) =>
  [i.fonte, i.ref, i.tipo ?? "", i.ocorrencia ?? ""].join("|");

function primeiro(nome: string | null): string | null {
  return nome?.split(" ")[0] ?? null;
}

/** O que dizer e o que oferecer, para um candidato. `eu` é o primeiro nome de quem vai mandar a mensagem (quem abriu a tela). */
export function textos(c: Candidato, hoje: string, eu: string | null): { titulo: string; motivo: string; oferecer: string; frase: string } {
  const nome = primeiro(c.cliente);
  const oi = `Oi${nome ? `, ${nome}` : ""}! Aqui é ${eu ?? "a equipe"} da JK Alianças.`;
  switch (c.fonte) {
    case "oportunidade": {
      // O tempo da frase segue a data: a oportunidade fica na lista até 7 dias DEPOIS dela (as de compra, 45),
      // e "está chegando" para uma data que já passou soa perdido (cartão 121).
      const dia = c.ocorrencia ? `${c.ocorrencia.slice(8, 10)}/${c.ocorrencia.slice(5, 7)}` : null;
      const tempo = c.emDias > 0 ? "vem" : c.emDias === 0 ? "hoje" : "foi";
      const doPar = c.parNome ? `de ${primeiro(c.parNome)}` : "do seu amor";
      const frases: Record<TipoDeOportunidade, string> = {
        aniversario_cliente: {
          vem: `${oi} Vi que o seu aniversário está chegando. Se quiser se dar um presente, posso te mostrar algumas peças.`,
          hoje: `${oi} Passando para te desejar feliz aniversário! Como está a sua aliança?`,
          foi: `${oi} Passando para te desejar feliz aniversário, mesmo que atrasado! Como está a sua aliança?`,
        }[tempo],
        aniversario_par: {
          vem: `${oi} O aniversário ${doPar} está chegando. Quer ajuda com o presente?`,
          hoje: `${oi} Hoje é o aniversário ${doPar}! Se ainda quiser um presente, posso te ajudar.`,
          foi: `${oi} O aniversário ${doPar} foi${dia ? ` dia ${dia}` : " há pouco"}. Se ainda quiser comemorar com um presente, posso te ajudar.`,
        }[tempo],
        aniversario_namoro: {
          vem: `${oi} A data de vocês está chegando. Quer ajuda com um presente para comemorar?`,
          hoje: `${oi} Hoje é a data de vocês! Se quiser comemorar com um presente, posso te ajudar.`,
          foi: `${oi} A data de vocês foi${dia ? ` dia ${dia}` : " há pouco"}. Parabéns, mesmo que atrasado! Se ainda quiser comemorar com um presente, posso te ajudar.`,
        }[tempo],
        aniversario_casamento: {
          vem: `${oi} O aniversário de casamento de vocês está chegando. Quer ajuda com um presente para comemorar?`,
          hoje: `${oi} Hoje é o aniversário de casamento de vocês! Se quiser comemorar com um presente, posso te ajudar.`,
          foi: `${oi} O aniversário de casamento de vocês foi${dia ? ` dia ${dia}` : " há pouco"}. Parabéns, mesmo que atrasado! Se ainda quiser comemorar com um presente, posso te ajudar.`,
        }[tempo],
        casamento_chegando: {
          vem: `${oi} O casamento de vocês está chegando. Já escolheram as alianças? Posso te mostrar os modelos.`,
          hoje: `${oi} Hoje é o casamento de vocês! Parabéns! Se ainda precisarem das alianças, posso ajudar.`,
          foi: `${oi} Parabéns pelo casamento! Se ainda estiverem pensando nas alianças, posso te mostrar os modelos.`,
        }[tempo],
        namoro_sem_noivado: `${oi} Faz um tempo que vocês levaram as alianças de namoro com a gente. Como estão? Se já pensam em noivado ou casamento, posso mostrar os modelos.`,
        um_ano_da_compra: `${oi} Faz um ano que vocês levaram a aliança com a gente. Como ela está?`,
      };
      return { titulo: c.titulo, motivo: c.motivo, oferecer: c.oferecer, frase: frases[c.tipo] };
    }
    case "escada": {
      const meses = mesesDesde(c.dia, hoje);
      const peca = pecaDaBase(c, true);
      const aros = arosDoPedido(peca?.info);
      const comAros = aros.length > 0 ? ` (aros ${emLista(aros)})` : "";
      return {
        titulo: NOME_DA_FONTE.escada,
        motivo: `Comprou aliança de namoro há ${meses} meses e não comprou de noivado nem de casamento.${aros.length > 0 ? ` Aros ${emLista(aros)}.` : ""}`,
        oferecer: `Alianças de noivado e de casamento. A numeração já está no pedido${peca?.pedido ? ` ${peca.pedido}` : ""}${comAros}: confirme com o casal antes de fechar.`,
        frase: `${oi} Vocês levaram as alianças de namoro com a gente em ${mesPorExtenso(c.dia)}. Como estão? Se já pensam em noivado ou casamento, posso mostrar os modelos, e a numeração de vocês já está aqui com a gente.`,
      };
    }
    case "prata_para_ouro": {
      const meses = mesesDesde(c.dia, hoje);
      const peca = pecaDaBase(c, false);
      const curta = peca ? pecaCurta(peca.nome) : "a peça";
      return {
        titulo: NOME_DA_FONTE.prata_para_ouro,
        motivo: `Comprou ${curta} em prata há ${meses} meses e nunca comprou em ouro.`,
        oferecer: "A linha de ouro. A fábrica faz upgrade de peça: combine a condição com a gerência antes de oferecer.",
        frase: `${oi} Você levou ${curta} com a gente em ${mesPorExtenso(c.dia)}. Está gostando? Se um dia quiser ver as alianças em ouro, posso te mostrar os modelos.`,
      };
    }
    case "contato_sem_compra": {
      const m = momentoDe(c.momento);
      const onde = (c.origem && ONDE[c.origem]) || "no site";
      const nomeDaCampanha = c.campanha ? NOME_DA_CAMPANHA[c.campanha.toLowerCase()] ?? c.campanha : null;
      const campanha = nomeDaCampanha ? ` (campanha ${nomeDaCampanha})` : "";
      const toque = Math.min(Math.max(c.toque ?? 1, 1), 3);
      const olhou = (c.olhou ?? []).filter((o) => o.nome).slice(0, 2);
      const viu = olhou.length
        ? ` Olhou ${emLista(olhou.map((o) => `${nomeDoQueOlhou(o.nome)}${o.visitas > 1 ? ` (${o.visitas} vezes)` : ""}`))}.`
        : "";
      const peca = olhou[0] ? nomeDoQueOlhou(olhou[0].nome) : null;
      // Cartão 108: cada toque tem o seu texto. O segundo retoma; o terceiro oferece parar, para não virar incômodo.
      const frases: Record<number, string> = {
        1: `${oi} Vi que você deixou o seu contato no nosso site${nomeDaCampanha ? ` na ${nomeDaCampanha}` : ""}${m ? `${nomeDaCampanha ? "," : ""} ${m.procura}` : ""}.${peca ? ` Vi também que você olhou ${peca}.` : ""} Posso te ajudar a escolher?`,
        2: `${oi} Passando para saber se você já encontrou ${m?.procura.startsWith("procurando alianças") ? m.procura.replace("procurando ", "as ") : "o que procurava"}.${peca ? ` Se quiser, te mando mais detalhes de ${peca}.` : " Se quiser, te mando algumas opções."}`,
        3: `${oi} Ainda posso te ajudar com as alianças? Se não for o momento, é só me dizer que eu não te chamo mais por aqui.`,
      };
      return {
        titulo: `${NOME_DA_FONTE.contato_sem_compra}, toque ${toque} de 3`,
        motivo: `Deixou o contato ${onde} ${quando(diasDesde(c.criadoEm, hoje))}${m ? `, ${m.procura}` : ""}${campanha}. Não comprou.${viu}`,
        oferecer: m?.oferecer ?? "Perguntar o que procura e mostrar as peças.",
        frase: frases[toque],
      };
    }
    case "kommo_perdido": {
      const m = momentoDe(c.motivoCompra);
      const sobre = c.motivoCompra ? semAcento(c.motivoCompra) : null;
      const assunto = sobre === "presente" ? "um presente" : sobre === "compra propria" ? "uma peça para você" : sobre ? `alianças de ${sobre}` : "alianças";
      return {
        titulo: NOME_DA_FONTE.kommo_perdido,
        motivo: `Conversou com a loja no WhatsApp em ${mesPorExtenso(c.criadoEm)} sobre ${assunto}, e a conversa fechou como “${c.perda ?? "sem retorno"}”. Não comprou.`,
        oferecer: m?.oferecer ?? "Perguntar o que procura e mostrar as peças.",
        frase: `${oi} A gente conversou em ${MESES[Number(c.criadoEm.slice(5, 7)) - 1]} sobre ${assunto}. Ainda está procurando? Posso te mostrar as opções de agora.`,
      };
    }
  }
}

export function linkDoWhatsapp(telefone: string | null, frase: string): string | null {
  if (!telefone || !/^55\d{10,11}$/.test(telefone)) return null;
  return `https://wa.me/${telefone}?text=${encodeURIComponent(frase)}`;
}

// ------------------------------------------------------------- a lista

/**
 * O CHAMADO (cartão 139; até ali era a reserva de 30 minutos do cartão 121).
 * Quem toca em "Chamar no WhatsApp" segura o cliente até registrar como foi,
 * no máximo `PRAZO_DO_CHAMADO_DIAS` desde o último toque: quem já recebeu
 * mensagem está esperando a resposta, e outro vendedor chamando no meio é
 * contato em dobro. São os dias da espera do "sem resposta". O chamado fica na
 * aba "Chamei" de quem chamou por `CHAMADO_NA_ABA_DIAS`. Os dois números moram
 * também em `prospeccao_reservar` e `prospeccao_reservas_ativas` (0256).
 * PREMISSA.
 */
export const PRAZO_DO_CHAMADO_DIAS = ESPERA.sem_resposta;
export const CHAMADO_NA_ABA_DIAS = 14;
const DIA_MS = 86_400_000;

/** `dia` é o dia de São Paulo do primeiro toque: o chamado de hoje conta como feito na lista de hoje. */
export type Reserva = { chave: string; vendedor: string; em: string; dia?: string | null };

/** O que o chamado guarda do item, para a aba mostrar o cliente mesmo quando ele sai da conta da lista. */
export type FotoDoItem = {
  fonte: Fonte;
  tipo: string | null;
  ocorrencia: string | null;
  cliente: string | null;
  telefone: string | null;
  titulo: string | null;
  motivo: string | null;
  frase: string | null;
};

export const fotoDoItem = (i: ItemDaLista): FotoDoItem => ({
  fonte: i.fonte, tipo: i.tipo, ocorrencia: i.ocorrencia, cliente: i.cliente, telefone: i.telefone, titulo: i.titulo, motivo: i.motivo, frase: i.frase,
});

export type Chamado = {
  chave: string;
  ref: string;
  /** Último toque em "Chamar". */
  em: string;
  /** Primeiro toque. */
  primeiraEm: string;
  /** Nulo nos chamados de antes do cartão 139, que não guardavam o item. */
  item: FotoDoItem | null;
};

/** Até quando o chamado segura o cliente para o resto do time, e se ainda segura. */
export function situacaoDoChamado(c: Pick<Chamado, "em">, agora = Date.now()): { seguraAte: string; segura: boolean } {
  const ate = Date.parse(c.em) + PRAZO_DO_CHAMADO_DIAS * DIA_MS;
  return { seguraAte: new Date(ate).toISOString(), segura: Number.isFinite(ate) && ate > agora };
}

/** Os resultados que a tela oferece. "Sem interesse" é uma conversa (vale como "Falei"), anotada. */
export type OpcaoDeResultado = { chave: string; resultado: Resultado; nome: string; nota?: string };
export const SEM_INTERESSE = "Sem interesse";
export const OPCOES_DE_RESULTADO: OpcaoDeResultado[] = [
  { chave: "falei", resultado: "falei", nome: "Falei" },
  { chave: "sem_interesse", resultado: "falei", nome: SEM_INTERESSE, nota: SEM_INTERESSE },
  { chave: "sem_resposta", resultado: "sem_resposta", nome: "Sem resposta" },
  { chave: "vendeu", resultado: "vendeu", nome: "Vendeu" },
];

export type ListaDoDia = {
  /** A lista de hoje, a MESMA para todo o time (cartão 121): qualquer vendedor atende qualquer cliente. */
  pendentes: ItemDaLista[];
  /** Quem outro vendedor chamou e ainda espera o resultado (até `PRAZO_DO_CHAMADO_DIAS`). Sai da lista enquanto isso. */
  emAtendimento: { item: ItemDaLista; vendedor: string; em: string }[];
  /** Quantos clientes da lista a própria pessoa chamou e ainda não registrou (estão na aba "Chamei"). */
  meusChamados: number;
  /** O tamanho da lista de hoje: o padrão por vendedor vezes os vendedores, mais o que foi puxado a mais. */
  tamanho: number;
  /** O padrão de contatos por vendedor no dia (a meta de cada um). */
  porVendedor: number;
  /** Quantos contatos cada vendedor registrou hoje, por id. */
  feitosPor: Record<string, number>;
  /** Quantos candidatos sobraram fora da lista de hoje (para "puxar mais"). */
  sobra: number;
  /** Quantos de cada base entraram nas bases hoje. */
  porFonte: Record<Fonte, number>;
};

/**
 * A lista do dia, uma só para o time (cartão 121; até então era dividida por
 * vendedor). Um nome por cliente (vale a base de maior peso), nenhum que
 * esteja esperando (`fora`: chamado há pouco, não quer contato, número
 * errado) e nenhum que alguém já chamou hoje. O tamanho é o padrão por
 * vendedor vezes os vendedores ativos, e o que o time fez hoje conta nele: a
 * lista não se enche de novo sozinha a cada contato. Quem outro vendedor está
 * chamando agora sai da lista e aparece em "em atendimento".
 */
export function montarListaDoDia(e: {
  hoje: string;
  /** O primeiro nome de quem abriu a tela, para a frase. */
  eu: string | null;
  /** O id de quem abriu a tela: a reserva dele não tira o nome da lista dele. */
  euId?: string | null;
  vendedores: Vendedor[];
  candidatos: Candidato[];
  fora: string[];
  /** Cartão 108: quem não quer contato ou tem número errado. A cadência do contato sem compra olha só esta lista. */
  bloqueados?: string[];
  contatosDeHoje: ContatoDeHoje[];
  reservas?: Reserva[];
  porDia?: number;
  /** Quanto o time puxou a mais hoje. */
  extra?: number;
  /** Agora, em milissegundos (para o teste). */
  agora?: number;
}): ListaDoDia {
  const porDia = e.porDia ?? POR_DIA;
  const fora = new Set(e.fora);
  const bloqueados = new Set(e.bloqueados ?? []);
  const chamadosHoje = new Set(e.contatosDeHoje.map((c) => c.chave));
  const ids = e.vendedores.map((v) => v.id);
  const n = Math.max(1, e.vendedores.length);
  const agora = e.agora ?? Date.now();
  // Cartão 139: o chamado da própria pessoa está na aba "Chamei" e sai da lista dela; o dos outros segura o
  // cliente por PRAZO_DO_CHAMADO_DIAS. O chamado de hoje, de qualquer um, já conta como feito.
  const meus = new Set((e.reservas ?? []).filter((r) => r.vendedor === e.euId).map((r) => r.chave));
  const reservas = new Map(
    (e.reservas ?? [])
      .filter((r) => r.vendedor !== e.euId && Date.parse(r.em) > agora - PRAZO_DO_CHAMADO_DIAS * DIA_MS)
      .map((r) => [r.chave, r]),
  );
  const feitosHoje = new Set([...chamadosHoje, ...(e.reservas ?? []).filter((r) => r.dia === e.hoje).map((r) => r.chave)]);

  const melhores = new Map<string, { c: Candidato; peso: number }>();
  const porFonte = Object.fromEntries(FONTES.map((f) => [f, 0])) as Record<Fonte, number>;
  for (const c of e.candidatos) {
    const chave = c.chave || c.telefone || "";
    // O contato sem compra está em cadência (cartão 108): a espera dele é a do toque, que o banco já
    // conferiu, e não a espera geral. Só o "não quer contato" e o "número errado" o tiram.
    const espera = c.fonte === "contato_sem_compra" ? bloqueados : fora;
    if (!chave || espera.has(chave) || (c.telefone && espera.has(c.telefone)) || chamadosHoje.has(chave) || meus.has(chave)) continue;
    porFonte[c.fonte]++;
    const peso = pesoDe(c, e.hoje);
    const atual = melhores.get(chave);
    if (!atual || peso > atual.peso) melhores.set(chave, { c, peso });
  }

  const itens: ItemDaLista[] = [...melhores.values()]
    .map(({ c, peso }) => {
      const t = textos(c, e.hoje, e.eu);
      return {
        id: idDoItem({ fonte: c.fonte, ref: c.ref, tipo: c.fonte === "oportunidade" ? c.tipo : null, ocorrencia: c.fonte === "oportunidade" ? c.ocorrencia : null }),
        chave: c.chave,
        ref: c.ref,
        fonte: c.fonte,
        tipo: c.fonte === "oportunidade" ? c.tipo : null,
        ocorrencia: c.fonte === "oportunidade" ? c.ocorrencia : null,
        emDias: c.fonte === "oportunidade" ? c.emDias : null,
        cliente: c.cliente,
        telefone: c.telefone,
        cidade: c.cidade ?? null,
        uf: c.uf ?? null,
        abreFicha: /^[pvl]/.test(c.ref),
        ...t,
        cuida: quemCuida(c.donos, ids),
        cuidaPor: deOndeCuida(c.donos, ids)?.por ?? null,
        peso,
      };
    })
    .sort((a, b) => b.peso - a.peso || a.chave.localeCompare(b.chave));

  const tamanho = porDia * n + Math.max(0, e.extra ?? 0);
  const teto = TETO_POR_FONTE * n;
  const vagas = Math.max(tamanho - feitosHoje.size, 0);
  const daFonte: Record<string, number> = {};
  for (const c of e.contatosDeHoje) daFonte[c.fonte] = (daFonte[c.fonte] ?? 0) + 1;

  const pendentes: ItemDaLista[] = [];
  const emAtendimento: ListaDoDia["emAtendimento"] = [];
  const naFila: ItemDaLista[] = [];
  for (const i of itens) {
    const r = reservas.get(i.chave);
    if (r) emAtendimento.push({ item: i, vendedor: r.vendedor, em: r.em });
    else naFila.push(i);
  }
  for (const i of naFila) {
    if (pendentes.length >= vagas) break;
    const cheia = i.fonte !== "oportunidade" && (daFonte[i.fonte] ?? 0) >= teto;
    if (cheia) continue;
    pendentes.push(i);
    daFonte[i.fonte] = (daFonte[i.fonte] ?? 0) + 1;
  }
  // A base cheia não deixa a lista curta: sobrou vaga, entra o que ficou de fora pelo teto.
  for (const i of naFila) {
    if (pendentes.length >= vagas) break;
    if (!pendentes.includes(i)) pendentes.push(i);
  }
  pendentes.sort((a, b) => b.peso - a.peso || a.chave.localeCompare(b.chave));

  const feitosPor: Record<string, number> = {};
  for (const c of e.contatosDeHoje) feitosPor[c.vendedor] = (feitosPor[c.vendedor] ?? 0) + 1;

  return { pendentes, emAtendimento, meusChamados: meus.size, tamanho, porVendedor: porDia, feitosPor, sobra: naFila.length - pendentes.length, porFonte };
}

// ------------------------------------------- a venda de quem chamou (cartão 107)

/**
 * Contato da lista do dia seguido de compra paga no site em até tantos dias
 * SUGERE o vendedor no pedido (`prospeccao_contato_antes`, 0220). Mudou aqui,
 * muda lá. Ninguém é marcado sozinho: quem confirma é gente.
 */
export const PRAZO_DA_ATRIBUICAO = 30;

export type LinhaDoPlacar = {
  vendedorId: string;
  vendedor: string;
  contatos: number;
  /** Clientes diferentes chamados (o mesmo cliente pode ter "sem resposta" e depois "falei"). */
  clientes: number;
  falei: number;
  semResposta: number;
  vendeu: number;
  /** Não quer contato ou número errado. */
  sairam: number;
  /** Pedidos pagos no site de cliente que esta pessoa chamou nos 30 dias antes. */
  compras: number;
  comprasValor: number;
  /** Dessas compras, quantas já estão marcadas como venda desta pessoa. */
  comprasMarcadas: number;
  /** E quantas ainda estão sem vendedor. */
  comprasSemVendedor: number;
};

const n = (v: unknown) => {
  const x = typeof v === "number" ? v : Number(v);
  return Number.isFinite(x) ? x : 0;
};

/** Lê o que `placar_de_prospeccao` devolve. Nulo é sem acesso ou falha de leitura. */
export function lerPlacar(v: unknown): LinhaDoPlacar[] | null {
  if (!v || typeof v !== "object") return null;
  const linhas = (v as { por_vendedor?: unknown }).por_vendedor;
  if (!Array.isArray(linhas)) return null;
  return linhas.flatMap((l: Record<string, unknown>) =>
    typeof l?.vendedor_id === "string"
      ? [{
          vendedorId: l.vendedor_id,
          vendedor: typeof l.vendedor === "string" ? l.vendedor : "Sem nome",
          contatos: n(l.contatos),
          clientes: n(l.clientes),
          falei: n(l.falei),
          semResposta: n(l.sem_resposta),
          vendeu: n(l.vendeu),
          sairam: n(l.sairam),
          compras: n(l.compras),
          comprasValor: n(l.compras_valor),
          comprasMarcadas: n(l.compras_marcadas),
          comprasSemVendedor: n(l.compras_sem_vendedor),
        }]
      : [],
  );
}

/** Dos contatos feitos, quantos tiveram conversa (falei ou vendeu). Sem contato, nulo. */
export function taxaDeConversa(l: Pick<LinhaDoPlacar, "contatos" | "falei" | "vendeu">): number | null {
  return l.contatos > 0 ? (l.falei + l.vendeu) / l.contatos : null;
}
