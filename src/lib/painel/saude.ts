/**
 * Saúde das ligações: cada rotina agendada e cada destino dos contatos, com o
 * estado de agora e o que fazer quando não está bom.
 *
 * De onde veio: em novembro de 2026 o RD Station passou três dias recusando a
 * chave do portal sem ninguém ver. O dado estava no banco o tempo todo; faltava
 * uma conta que olhasse para ele e dissesse "isto parou".
 *
 * TRÊS REGRAS:
 *
 * 1. Rotina é julgada pela última rodada BOA, e não pela última rodada. Rota
 *    que responde erro de cinco em cinco minutos está rodando e está quebrada.
 * 2. Cada rotina tem a própria tolerância, perto de três vezes o intervalo
 *    dela. A da origem dos pedidos (a exportação, que roda no Mac) tolera um
 *    dia inteiro: desde 16/11/2026 quem traz o pedido é a API, e a exportação
 *    parada só atrasa a origem.
 * 3. Destino sem chave não é erro, é ligação que nunca foi feita: aparece como
 *    "desligada", com quantos contatos estão esperando.
 * 4. Duas rotinas NÃO rodam por relógio: o reenvio de contatos e a publicação
 *    agendada só chamam a rota quando há o que fazer. Para elas, silêncio com
 *    a fila vazia é o normal. Só estão paradas quando há fila esperando e
 *    nenhuma rodada boa recente (0078). Julgar as duas pelo tempo daria
 *    alarme falso a cada madrugada quieta.
 *
 * Arquivo puro, para o teste rodar sem banco.
 */
import type { Sinal } from "./sinais.ts";

export type EstadoDaLigacao = "ok" | "atencao" | "ruim" | "desligada" | "sem_registro";

export type Ligacao = {
  chave: string;
  grupo: "rotina" | "destino";
  nome: string;
  /** O que ela faz, em uma linha, para quem não sabe o que é. */
  paraQue: string;
  estado: EstadoDaLigacao;
  /** O estado em palavras, com o número que o sustenta. */
  frase: string;
  /** O que fazer para resolver. Nulo quando está tudo certo. */
  oQueFazer: string | null;
};

export type SaudeCrua = {
  agora: string;
  rotinas: { rotina: string; ultima_em: string; ok: boolean; detalhe: string | null; ultima_boa_em: string | null }[];
  leituras: { fonte: string; ultima_em: string; ultima_boa_em: string | null; ultimo_status: string; ultimo_erro: string | null }[];
  destinos: {
    destino: string;
    ok: number;
    erro: number;
    sem_chave: number;
    ignorado: number;
    ultimo_ok_em: string | null;
    erro_desde: string | null;
    ultimo_erro: string | null;
    fora_da_fila: number;
  }[];
  contatos: number;
  /** Destinos de contato com a chave colada em Integrações (`kommo`, `meta`...). Sem a lista, o destino é julgado só pelos envios. */
  comChave?: string[];
  /** Destinos que a JK deixou de usar: não aparecem na Saúde. */
  desligados?: string[];
  /** O que espera por uma rotina que só roda quando há o que fazer. */
  pendencias?: { leads_esperando: number; agendados_vencidos: number; redes_vencidos?: number };
  /** Cartão 105: o coletor de origem. */
  coletor?: { chegadas_24h: number; ultima_chegada_em: string | null; pagos_7d: number; pagos_ligados_7d: number } | null;
  /** Cartão 105: gasto e compras informadas por plataforma nos dois últimos dias fechados. */
  anuncios?: { plataforma: string; gasto: number; compras: number }[];
};

type Rotina = {
  chave: string;
  /** `pulso`: a rota grava em `rotinas_pulso`. `leitura`: a rotina já registrava em `sync_logs`. */
  origem: "pulso" | "leitura";
  id: string;
  nome: string;
  paraQue: string;
  /** Minutos sem rodada boa a partir dos quais a rotina é dada como parada. */
  tolerancia: number;
  seParar: string;
  /** Rotina que só roda quando há fila: diz qual fila olhar e como chamar o que espera. */
  sobDemanda?: { fila: "leads_esperando" | "agendados_vencidos" | "redes_vencidos"; um: string; varios: string };
};

const HORA = 60;
const DIA = 24 * HORA;
const AVISAR = "Avise quem cuida do painel.";

export const ROTINAS: Rotina[] = [
  { chave: "catalogo", origem: "leitura", id: "tray", nome: "Catálogo da loja", paraQue: "Traz preço e disponibilidade dos produtos da Tray, de 15 em 15 minutos.", tolerancia: 90, seParar: AVISAR },
  {
    chave: "pedidos", origem: "pulso", id: "pedidos-api", nome: "Pedidos da loja",
    paraQue: "Lê pela API da Tray os pedidos novos e os que mudaram de situação, de 10 em 10 minutos.",
    tolerancia: 60, seParar: "Abra o cartão da Tray em Integrações. Se a loja aparecer como não autorizada, o aplicativo foi tirado da loja e precisa ser autorizado de novo.",
  },
  {
    chave: "pedidos-origem", origem: "leitura", id: "tray_pedidos", nome: "Origem dos pedidos",
    paraQue: "Traz de onde veio cada pedido, que a API da Tray não informa, pela exportação do painel da loja. Roda no Mac do Filipe.",
    tolerancia: 26 * HORA, seParar: "Os pedidos continuam entrando pela API, só a origem fica para trás. Confira se o Mac está ligado, o Chrome aberto e a Tray logada.",
  },
  {
    chave: "catalogo-detalhes", origem: "pulso", id: "catalogo-detalhes", nome: "Detalhes do catálogo",
    paraQue: "Lê pela API da Tray as fotos, a descrição, o peso e as medidas dos produtos, que o arquivo do catálogo do Meta e do Google usa. De 10 em 10 minutos, poucos produtos por vez.",
    tolerancia: 2 * HORA, seParar: "Abra o cartão da Tray em Integrações. Se a loja aparecer como não autorizada, o aplicativo precisa ser autorizado de novo. Enquanto isso, o arquivo do catálogo sai com os detalhes da última leitura.",
  },
  { chave: "gasto-meta", origem: "leitura", id: "anuncios_meta", nome: "Gasto do Meta", paraQue: "Lê quanto foi gasto em anúncio no Meta, de hora em hora.", tolerancia: 4 * HORA, seParar: "Confira o token do Meta em Integrações." },
  { chave: "gasto-google", origem: "leitura", id: "anuncios_google", nome: "Gasto do Google Ads", paraQue: "Lê quanto foi gasto em anúncio no Google, de hora em hora.", tolerancia: 4 * HORA, seParar: AVISAR },
  // Cartão 105: os itens de campanha (campanha, conjunto e anúncio) já gravavam em `sync_logs` e ninguém olhava.
  {
    chave: "itens-meta", origem: "leitura", id: "anuncios_itens_meta", nome: "Campanhas do Meta",
    paraQue: "Lê gasto, cliques e compras de cada campanha, conjunto e anúncio do Meta, de hora em hora. É o que alimenta Campanhas e o veredito de cada anúncio.",
    tolerancia: 4 * HORA, seParar: "Confira o token do Meta em Integrações. Com aviso de leitura incompleta, a tela de Campanhas pode estar com anúncios faltando.",
  },
  {
    chave: "itens-google", origem: "leitura", id: "anuncios_itens_google", nome: "Campanhas do Google Ads",
    paraQue: "Lê gasto, cliques e conversões de cada campanha, grupo e anúncio do Google, de hora em hora, e relê 35 dias toda segunda.",
    tolerancia: 4 * HORA, seParar: AVISAR,
  },
  {
    chave: "meta-loja", origem: "pulso", id: "meta-loja", nome: "Compras para o Meta",
    paraQue: "Manda ao Meta, pelo servidor, a compra da loja e a compra paga, de 10 em 10 minutos. Desligada até ligar em Integrações.",
    tolerancia: HORA, seParar: "Abra o cartão do Meta em Integrações: o token ou o código de teste pode estar faltando.",
  },
  {
    chave: "leads", origem: "pulso", id: "leads", nome: "Reenvio de contatos", paraQue: "Tenta de novo, a cada 10 minutos, o contato que não chegou ao destino.", tolerancia: HORA, seParar: AVISAR,
    sobDemanda: { fila: "leads_esperando", um: "contato espera reenvio", varios: "contatos esperam reenvio" },
  },
  {
    chave: "publicar", origem: "pulso", id: "publicar", nome: "Publicação agendada", paraQue: "Publica o conteúdo agendado, olhando a cada 5 minutos.", tolerancia: 45, seParar: AVISAR,
    sobDemanda: { fila: "agendados_vencidos", um: "conteúdo agendado já passou da hora", varios: "conteúdos agendados já passaram da hora" },
  },
  {
    chave: "kommo", origem: "pulso", id: "kommo", nome: "Espelho da Kommo",
    paraQue: "Lê da Kommo os negócios, contatos e eventos que mudaram, de 10 em 10 minutos, e completa o que o webhook perdeu.",
    tolerancia: HORA, seParar: "Abra o cartão da Kommo em Integrações: a chave pode ter sido recusada ou o webhook desligado.",
  },
  {
    chave: "kommo-avisos", origem: "pulso", id: "kommo-avisos", nome: "Avisos para a Kommo",
    paraQue: "Cria e move negócios e tarefas na Kommo pelas automações que a diretoria ligou, de 10 em 10 minutos, depois da leitura.",
    tolerancia: HORA, seParar: "Abra Sistema, Automações da Kommo: o registro mostra o que a Kommo recusou. Desligar a automação para tudo na hora.",
  },
  {
    chave: "push", origem: "pulso", id: "push", nome: "Avisos no celular e no navegador",
    paraQue: "Manda o aviso por push do chat, do suporte e da Kommo para os aparelhos ligados, na hora e de minuto em minuto.",
    tolerancia: HORA, seParar: "Sem pulso, ninguém recebe aviso com o painel fechado. Confira as chaves do push e o relógio avisar-por-push, passo a passo em docs/avisos.md.",
  },
  { chave: "avaliacoes", origem: "pulso", id: "avaliacoes", nome: "Avaliações do Google", paraQue: "Relê as avaliações das lojas uma vez por dia.", tolerancia: 36 * HORA, seParar: "Confira a ligação com o Google em Integrações." },
  { chave: "search-console", origem: "pulso", id: "search-console", nome: "Search Console", paraQue: "Importa as buscas do Google toda segunda de manhã.", tolerancia: 8 * DIA + 12 * HORA, seParar: AVISAR },
  {
    chave: "redes", origem: "pulso", id: "redes", nome: "Leitura das redes sociais",
    paraQue: "Lê seguidores, alcance e posts das redes ligadas, de meia em meia hora.",
    tolerancia: 2 * HORA, seParar: "Confira as contas em Redes, Contas ligadas: uma conta com o acesso vencido precisa ser ligada de novo.",
  },
  {
    chave: "redes-fila", origem: "pulso", id: "redes-fila", nome: "Publicação nas redes sociais",
    paraQue: "Publica nas redes o que foi agendado, olhando de minuto em minuto.", tolerancia: 30, seParar: AVISAR,
    sobDemanda: { fila: "redes_vencidos", um: "post agendado para as redes já passou da hora", varios: "posts agendados para as redes já passaram da hora" },
  },
  {
    chave: "google-conversoes", origem: "pulso", id: "google-conversoes", nome: "Compras no Google Ads",
    paraQue: "Retira do Google Ads o pedido cancelado e manda a compra paga de quem veio por anúncio do Google, de 15 em 15 minutos.",
    tolerancia: 90, seParar: "Abra docs/google-compra-paga.md: o último erro diz se falta acesso de edição da conta de serviço ou o número da ação.",
  },
  {
    chave: "appmax", origem: "pulso", id: "appmax", nome: "Taxa real da Appmax",
    paraQue: "Lê na Appmax o que foi descontado de cada venda paga (taxa, gateway e líquido), de 10 em 10 minutos. Sem a chave em Integrações, só deixa o pulso.",
    tolerancia: 60, seParar: "Abra o cartão da Appmax em Integrações: o último erro diz se a Appmax recusou o Client ID e o Client Secret.",
  },
];

const DESTINOS: Record<string, { nome: string; paraQue: string }> = {
  rd: { nome: "RD Station", paraQue: "Recebe o cadastro, para a sequência de e-mails." },
  kommo: { nome: "Kommo", paraQue: "Entrega o contato ao vendedor, no CRM." },
  meta: { nome: "Meta, API de Conversões", paraQue: "Avisa o Meta de cada cadastro, para o anúncio aprender." },
  webhook: { nome: "Ferramenta do grupo", paraQue: "Avisa a ferramenta do grupo de WhatsApp." },
};

/** "há 12 minutos", "há 3 horas", "há 2 dias". */
export function haQuantoTempo(minutos: number): string {
  const m = Math.max(0, Math.round(minutos));
  if (m < 2) return "agora há pouco";
  if (m < 90) return `há ${m} minutos`;
  const h = Math.round(m / 60);
  if (h < 36) return `há ${h} horas`;
  return `há ${Math.round(m / DIA)} dias`;
}

/** "11/11 às 12h26", no relógio de São Paulo. */
export function diaEHora(quando: string): string {
  const p = new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false }).formatToParts(new Date(quando));
  const v = (t: string) => p.find((x) => x.type === t)?.value ?? "";
  return `${v("day")}/${v("month")} às ${v("hour")}h${v("minute")}`;
}

/**
 * O erro como a pessoa consegue ler: sem o corpo técnico da resposta, e com a
 * tradução dos dois casos mais comuns.
 */
export function resumoDoErro(erro: string | null): string | null {
  if (!erro) return null;
  const curto = erro.split(/[{[]/)[0].replace(/[:\s]+$/, "").trim().slice(0, 90);
  if (/\b401\b|\b403\b|unauthorized/i.test(erro)) return `${curto || "Acesso recusado"} (a chave foi recusada)`;
  if (/\b429\b/.test(erro)) return `${curto} (pedidos demais em pouco tempo)`;
  return curto || erro.slice(0, 90);
}

const minutosEntre = (de: string | null, ate: number) => (de ? (ate - Date.parse(de)) / 60_000 : Infinity);

function avaliarRotina(r: Rotina, cru: SaudeCrua, agora: number): Ligacao {
  const base = { chave: r.chave, grupo: "rotina" as const, nome: r.nome, paraQue: r.paraQue };
  let ultima: string | null = null;
  let ultimaBoa: string | null = null;
  let ultimaFalhou = false;
  let erro: string | null = null;

  if (r.origem === "pulso") {
    const p = cru.rotinas.find((x) => x.rotina === r.id);
    if (p) {
      ultima = p.ultima_em;
      ultimaBoa = p.ultima_boa_em;
      ultimaFalhou = !p.ok;
      erro = p.ok ? null : p.detalhe;
    }
  } else {
    const l = cru.leituras.find((x) => x.fonte === r.id);
    if (l) {
      ultima = l.ultima_em;
      ultimaBoa = l.ultima_boa_em;
      ultimaFalhou = l.ultimo_status !== "success";
      erro = ultimaFalhou ? l.ultimo_erro : null;
    }
  }

  const semBoa = minutosEntre(ultimaBoa, agora);
  const motivo = resumoDoErro(erro);

  // Rotina que só roda quando há fila: silêncio com a fila vazia é o normal.
  if (r.sobDemanda) {
    const esperando = Number(cru.pendencias?.[r.sobDemanda.fila] ?? 0);
    if (esperando === 0) {
      return { ...base, estado: "ok", frase: `Nada na fila. Esta rotina só roda quando há o que fazer${ultimaBoa ? `; a última rodada foi ${haQuantoTempo(semBoa)}` : ""}.`, oQueFazer: null };
    }
    if (semBoa > r.tolerancia) {
      const fila = `${esperando} ${esperando === 1 ? r.sobDemanda.um : r.sobDemanda.varios}`;
      return { ...base, estado: "ruim", frase: `${fila} e a rotina ${ultimaBoa ? `não roda bem ${haQuantoTempo(semBoa)}` : "nunca rodou bem"}.${motivo ? ` Último erro: ${motivo}.` : ""}`, oQueFazer: r.seParar };
    }
  }

  if (!ultima) return { ...base, estado: "sem_registro", frase: "Ainda sem registro. Aparece depois da primeira rodada.", oQueFazer: null };

  if (semBoa > r.tolerancia) {
    const desde = ultimaBoa ? `Parada ${haQuantoTempo(semBoa)}.` : "Nunca rodou bem.";
    return { ...base, estado: "ruim", frase: `${desde}${motivo ? ` Último erro: ${motivo}.` : ""}`, oQueFazer: r.seParar };
  }
  if (ultimaFalhou) {
    return { ...base, estado: "atencao", frase: `A última rodada falhou${motivo ? ` (${motivo})` : ""}, mas a anterior funcionou ${haQuantoTempo(semBoa)}.`, oQueFazer: "Costuma se recuperar sozinha. Se continuar, a linha fica vermelha." };
  }
  return { ...base, estado: "ok", frase: `Funcionando. Última rodada ${haQuantoTempo(semBoa)}.`, oQueFazer: null };
}

const contatos = (n: number) => (n === 1 ? "1 contato" : `${n} contatos`);

function avaliarDestino(d: SaudeCrua["destinos"][number], temChave: boolean): Ligacao {
  const info = DESTINOS[d.destino] ?? { nome: d.destino, paraQue: "Destino de contatos." };
  const base = { chave: `destino-${d.destino}`, grupo: "destino" as const, nome: info.nome, paraQue: info.paraQue };

  if (d.erro > 0) {
    const motivo = resumoDoErro(d.ultimo_erro);
    return {
      ...base,
      estado: "ruim",
      frase: `Recusando desde ${d.erro_desde ? diaEHora(d.erro_desde) : "data desconhecida"}: ${contatos(d.erro)} ${d.erro === 1 ? "não entrou" : "não entraram"}.${motivo ? ` Último erro: ${motivo}.` : ""}`,
      oQueFazer:
        "Cole a chave nova em Integrações e clique em Enviar os guardados." +
        (d.fora_da_fila > 0 ? ` ${d.fora_da_fila === 1 ? "1 contato já saiu" : `${d.fora_da_fila} contatos já saíram`} da fila de reenvio e só ${d.fora_da_fila === 1 ? "volta" : "voltam"} por esse botão.` : ""),
    };
  }
  if (d.ok === 0 && d.sem_chave > 0 && temChave) {
    // A chave entrou depois: os contatos de antes ficaram marcados "sem chave" e
    // só seguem pelo botão. Não é ligação desligada.
    return {
      ...base,
      estado: "atencao",
      frase: `Chave colada. ${contatos(d.sem_chave)} de antes da chave ${d.sem_chave === 1 ? "espera" : "esperam"} o envio; os novos já seguem sozinhos.`,
      oQueFazer: "Em Integrações, no cartão deste destino, clique em Enviar os guardados quando quiser mandar os de antes.",
    };
  }
  if (d.ok === 0 && d.sem_chave > 0) {
    return {
      ...base,
      estado: "desligada",
      frase: `Sem chave. ${contatos(d.sem_chave)} ${d.sem_chave === 1 ? "guardado" : "guardados"} no portal, esperando.`,
      oQueFazer: "Cole a chave em Integrações. Os contatos guardados seguem pelo botão Enviar os guardados.",
    };
  }
  const fora = d.ignorado > 0 ? ` ${contatos(d.ignorado)} sem e-mail ${d.ignorado === 1 ? "ficou" : "ficaram"} de fora, porque este destino exige e-mail.` : "";
  return { ...base, estado: "ok", frase: `Funcionando. ${contatos(d.ok)} ${d.ok === 1 ? "entregue" : "entregues"}.${fora}`, oQueFazer: null };
}

/**
 * Cartão 105: o coletor de origem. Sem chegada nenhuma em 24 horas, o script
 * da loja parou (etiqueta do GTM, tema ou rota). Com chegadas, mas menos da
 * metade dos pedidos pagos de 7 dias ligados a uma chegada, o elo da sessão ou
 * da página de confirmação quebrou. PREMISSAS.
 */
export const PEDIDOS_PARA_JULGAR_O_COLETOR = 10;
export const PARTE_LIGADA_MINIMA = 0.5;

function avaliarColetor(c: NonNullable<SaudeCrua["coletor"]>, agora: number): Ligacao {
  const base = {
    chave: "coletor", grupo: "rotina" as const, nome: "Coletor de origem",
    paraQue: "Anota de onde veio cada visita da loja e liga ao pedido. É o que diz qual anúncio vendeu.",
  };
  if (c.chegadas_24h === 0) {
    return {
      ...base,
      estado: "ruim",
      frase: `Nenhuma chegada anotada em 24 horas${c.ultima_chegada_em ? `; a última foi ${haQuantoTempo(minutosEntre(c.ultima_chegada_em, agora))}` : ""}.`,
      oQueFazer: "Confira a etiqueta do coletor no GTM da loja e a linha do o.js no tema (passo a passo em docs/origem-do-pedido.md).",
    };
  }
  const parte = c.pagos_7d > 0 ? c.pagos_ligados_7d / c.pagos_7d : null;
  const pct = parte === null ? "" : `${Math.round(parte * 100)}%`;
  if (parte !== null && c.pagos_7d >= PEDIDOS_PARA_JULGAR_O_COLETOR && parte < PARTE_LIGADA_MINIMA) {
    return {
      ...base,
      estado: "atencao",
      frase: `${c.chegadas_24h.toLocaleString("pt-BR")} chegadas em 24 horas, mas só ${pct} dos ${c.pagos_7d} pedidos pagos de 7 dias estão ligados a uma chegada.`,
      oQueFazer: "O elo entre a visita e o pedido quebrou: confira se a loja ainda expõe a sessão e se a leitura de pedidos pela API traz a sessão.",
    };
  }
  return {
    ...base,
    estado: "ok",
    frase: `Funcionando. ${c.chegadas_24h.toLocaleString("pt-BR")} chegadas em 24 horas${parte !== null ? `; ${pct} dos pedidos pagos de 7 dias ligados a uma chegada` : ""}.`,
    oQueFazer: null,
  };
}

/**
 * Cartão 105: gasto alto com zero compra informada pela plataforma, nos dois
 * últimos dias fechados, é pixel, API de conversões ou etiqueta parada: a
 * campanha passa a aprender no escuro. PREMISSA: R$ 300 em dois dias.
 */
export const GASTO_PARA_ALERTA_DE_COMPRA = 300;
const NOME_DA_PLATAFORMA: Record<string, string> = { meta: "Meta", google: "Google Ads" };

function avaliarCompras(a: { plataforma: string; gasto: number; compras: number }): Ligacao {
  const nome = NOME_DA_PLATAFORMA[a.plataforma] ?? a.plataforma;
  const base = {
    chave: `compras-${a.plataforma}`, grupo: "rotina" as const, nome: `Compras informadas pelo ${nome}`,
    paraQue: `Confere se o ${nome} está recebendo as compras da loja: sem isso, a campanha otimiza sem saber o que vendeu.`,
  };
  const gasto = a.gasto.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
  const compras = Math.round(a.compras * 10) / 10;
  if (a.gasto >= GASTO_PARA_ALERTA_DE_COMPRA && a.compras <= 0) {
    return {
      ...base,
      estado: "ruim",
      frase: `Gastou ${gasto} nos dois últimos dias e o ${nome} não informou nenhuma compra.`,
      oQueFazer:
        a.plataforma === "meta"
          ? "Confira no Gerenciador de Eventos se o pixel e a API de conversões estão recebendo a compra (a integração da Tray e o envio pelo servidor, em Integrações)."
          : "Confira no Google Ads se a ação de compra está recebendo conversão (a etiqueta de compra do GTM e a compra paga pelo servidor).",
    };
  }
  return {
    ...base,
    estado: "ok",
    frase: a.gasto > 0 ? `${compras.toLocaleString("pt-BR")} ${compras === 1 ? "compra informada" : "compras informadas"} com ${gasto} de gasto nos dois últimos dias.` : "Sem gasto nos dois últimos dias.",
    oQueFazer: null,
  };
}

const ORDEM: Record<EstadoDaLigacao, number> = { ruim: 0, desligada: 1, atencao: 2, sem_registro: 3, ok: 4 };

/** Todas as ligações, das que pedem ação para as que estão bem. */
export function avaliarSaude(cru: SaudeCrua): Ligacao[] {
  const agora = Date.parse(cru.agora);
  const desligados = new Set(cru.desligados ?? []);
  const comChave = new Set(cru.comChave ?? []);
  const destinos = cru.destinos.filter((d) => !desligados.has(d.destino)).map((d) => avaliarDestino(d, comChave.has(d.destino)));
  const dados = [
    ...(cru.coletor ? [avaliarColetor(cru.coletor, agora)] : []),
    ...(cru.anuncios ?? []).map(avaliarCompras),
  ];
  const lista = [...ROTINAS.map((r) => avaliarRotina(r, cru, agora)), ...dados, ...destinos];
  return lista.sort((a, b) => ORDEM[a.estado] - ORDEM[b.estado]);
}

const juntar = (nomes: string[]) => (nomes.length <= 1 ? nomes.join("") : `${nomes.slice(0, -1).join(", ")} e ${nomes[nomes.length - 1]}`);

/**
 * Os avisos da Visão geral. Cada ligação quebrada vira um aviso; as desligadas
 * viram um só, porque três avisos de "falta chave" seguidos são ruído.
 */
export function sinaisDaSaude(ligacoes: Ligacao[]): Sinal[] {
  const link = { href: "/admin/saude", rotulo: "Ver a saúde das ligações" };
  const sinais: Sinal[] = ligacoes
    .filter((l) => l.estado === "ruim")
    .map((l) => ({
      chave: `saude-${l.chave}`,
      gravidade: "problema" as const,
      // Acima de qualquer sinal em reais: ligação quebrada contamina os números de todos os outros.
      peso: 5e11,
      titulo: l.grupo === "destino" ? `${l.nome} está recusando os contatos` : `${l.nome}: a rotina parou`,
      texto: `${l.frase}${l.oQueFazer ? ` ${l.oQueFazer}` : ""}`,
      link,
    }));

  const desligadas = ligacoes.filter((l) => l.estado === "desligada");
  if (desligadas.length > 0) {
    sinais.push({
      chave: "saude-sem-chave",
      gravidade: "atencao",
      peso: 4e11,
      titulo: `${desligadas.length === 1 ? "Um destino de contato está" : `${desligadas.length} destinos de contato estão`} sem chave: ${juntar(desligadas.map((l) => l.nome))}`,
      texto: "O contato captado fica guardado no portal e não chega a esses lugares. Colando a chave em Integrações, os guardados seguem pelo botão Enviar os guardados.",
      link: { href: "/admin/integracoes", rotulo: "Abrir Integrações" },
    });
  }
  return sinais;
}
