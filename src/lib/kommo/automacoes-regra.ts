/**
 * A conta pura das automações que escrevem na Kommo (cartão 49, 0173): o que
 * cada evento do painel vira na Kommo, e o corpo de cada pedido. Sem rede, sem
 * banco, com teste em `scripts/teste-kommo-automacoes.mts`.
 *
 * Quem executa é `escrever.ts` (o único caminho de escrita) e quem junta os
 * eventos é `automacoes.ts` (a rodada). Aqui só se decide.
 */

// Módulo puro não importa função de irmão (o teste roda com `.ts` no caminho e o
// `tsc` recusa): as duas constantes e o telefone são cópias de `conta.ts`, e o
// teste confere que as cópias dizem o mesmo que o original.
export const ETAPA_GANHO = 142;
export const ETAPA_PERDIDO = 143;

/** Cópia de `telefoneDoPainel` (`conta.ts`): `55` + DDD + número, ou null. */
export function telefoneDoPainel(bruto: string | null | undefined): string | null {
  if (!bruto) return null;
  let d = String(bruto).replace(/\D/g, "");
  if (!d) return null;
  d = d.replace(/^0+/, "");
  if ((d.length === 12 || d.length === 13) && d.startsWith("55")) d = d.slice(2);
  if (d.length !== 10 && d.length !== 11) return null;
  const ddd = Number(d.slice(0, 2));
  if (ddd < 11 || ddd > 99) return null;
  if (d.length === 11 && d.charAt(2) !== "9") return null;
  return `55${d}`;
}

export type IdDaAutomacao = "recuperacao" | "pos_venda" | "sac" | "tarefas";
export type Marco = "pago" | "enviado" | "entregue";
export const MARCOS: Marco[] = ["pago", "enviado", "entregue"];
export const NOME_DO_MARCO: Record<Marco, string> = { pago: "Pedido pago", enviado: "Pedido enviado", entregue: "Pedido entregue" };

/**
 * Os tipos da recuperação (cartão 151), lidos do pedido da Tray. Medido em
 * 18/12/2026, 120 dias de pedidos: a Tray quase não deixa pedido esperando
 * pagamento (4), passa quase tudo para `CANCELADO AUT` (que no cartão é a
 * recusa e no Pix ou boleto é o vencimento) e NÃO tem status de reembolso: o
 * pedido pago e cancelado depois aparece como `CANCELADO` com a data de
 * pagamento preenchida (7 em 120 dias).
 */
export type TipoDeRecuperacao = "pendente" | "cartao" | "vencido" | "pago_cancelado";
export const TIPOS_DE_RECUPERACAO: TipoDeRecuperacao[] = ["pendente", "cartao", "vencido", "pago_cancelado"];
export const NOME_DO_TIPO: Record<TipoDeRecuperacao, string> = {
  pendente: "Esperando pagamento",
  cartao: "Cartão recusado",
  vencido: "Pix ou boleto vencido",
  pago_cancelado: "Pago e cancelado",
};
/** A tag que o negócio leva na Kommo, para filtrar e montar relatório lá. */
export const TAG_DO_TIPO: Record<TipoDeRecuperacao, string> = {
  pendente: "Pagamento pendente",
  cartao: "Cartão recusado",
  vencido: "Pagamento vencido",
  pago_cancelado: "Pago e cancelado",
};

/**
 * A recuperação só escreve na Kommo das 9h às 20h de São Paulo (premissa do
 * cartão 151): criar o negócio pode disparar o robô da etapa, e mensagem de
 * madrugada para quem não pagou é o que o N8N fazia. O que acontece fora do
 * horário espera a primeira rodada das 9h.
 */
export const HORARIO_DA_RECUPERACAO = { de: 9, ate: 20 };

const horaEmSaoPaulo = new Intl.DateTimeFormat("en-US", { timeZone: "America/Sao_Paulo", hour: "numeric", hourCycle: "h23" });

export function dentroDoHorario(agora: Date, h: { de: number; ate: number } = HORARIO_DA_RECUPERACAO): boolean {
  const hora = Number(horaEmSaoPaulo.format(agora));
  return hora >= h.de && hora < h.ate;
}

// ---- a fila dos vendedores da recuperação (cartão 151, 19/12/2026)

/**
 * Pedido do Erick em 19/12/2026: a recuperação deixa de ir toda para o Thiago e
 * entra na fila dos vendedores, copiando o robô "Fila de vendedores |
 * E-commerce" da Kommo (lido em 30/11/2026, `docs/kommo.md`): contato interno
 * fica de fora; cliente com negócio aberto no funil dono (o ECOMM | WHATS) vai
 * para o vendedor desse negócio; contato com o campo "Vendedor" preenchido vai
 * para esse vendedor; o resto vai pela vez, no horário do robô. Quem está na
 * fila, quem não trabalha no sábado e quem pega o fora do horário vêm da tela,
 * nunca do código.
 */
export type MembroDaFila = { id: number; nome: string; sabado: boolean };
export type FilaDeVendedores = { membros: MembroDaFila[]; foraDoHorario: number | null; funilDono: number | null };
/** O que a tela guarda em `kommo_automacoes.fila` (0263). */
export type FilaGuardada = { membros: { id: number; sabado: boolean }[]; fora_do_horario: number | null; funil_dono: number | null };

/**
 * Qual regra do robô vale agora, no relógio de São Paulo: seg a qui 0h às 18h
 * e sex 0h às 17h (o horário comercial e a madrugada) e dom 0h às 8h são a
 * fila; sáb 0h às 17h é a fila de sábado; o resto é fora do horário.
 */
export type VezDaFila = "fila" | "sabado" | "fora";
const diaEHoraEmSaoPaulo = new Intl.DateTimeFormat("en-US", { timeZone: "America/Sao_Paulo", weekday: "short", hour: "numeric", hourCycle: "h23" });
export function vezDaFila(agora: Date): VezDaFila {
  const partes = diaEHoraEmSaoPaulo.formatToParts(agora);
  const dia = partes.find((p) => p.type === "weekday")?.value ?? "";
  const hora = Number(partes.find((p) => p.type === "hour")?.value ?? 0);
  if (dia === "Sat") return hora < 17 ? "sabado" : "fora";
  if (dia === "Sun") return hora < 8 ? "fila" : "fora";
  if (dia === "Fri") return hora < 17 ? "fila" : "fora";
  return hora < 18 ? "fila" : "fora";
}

const semAcento = (t: string | null | undefined) => String(t ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").trim().toLowerCase();

export type ContextoDaFila = {
  /** O contato tem "Contato interno" = Sim. */
  interno: boolean;
  /** Os responsáveis dos negócios ABERTOS do cliente no funil dono, lidos agora na Kommo. */
  donosNoFunil: number[];
  /** A opção do campo "Vendedor" do contato. */
  campoVendedor: string | null;
  /** Quem recebeu o último negócio pela vez da fila. */
  ultimo: number | null;
  agora: Date;
};
export type VendedorDaFila =
  | { desistir: string }
  | { id: number | null; por: "whats" | "campo" | "fila" | "fora" | "ninguem" };

export function escolherVendedor(fila: FilaDeVendedores, ctx: ContextoDaFila): VendedorDaFila {
  if (ctx.interno) return { desistir: "Contato interno da loja: a recuperação não abre negócio." };
  const membros = fila.membros;
  const dono = ctx.donosNoFunil.find((id) => membros.some((m) => m.id === id));
  if (dono !== undefined) return { id: dono, por: "whats" };
  const doCampo = ctx.campoVendedor ? membros.find((m) => semAcento(m.nome) === semAcento(ctx.campoVendedor)) : undefined;
  if (doCampo) return { id: doCampo.id, por: "campo" };
  const vez = vezDaFila(ctx.agora);
  if (vez === "fora" && fila.foraDoHorario !== null) return { id: fila.foraDoHorario, por: "fora" };
  const podem = (m: MembroDaFila) => vez !== "sabado" || m.sabado;
  if (!membros.some(podem)) return fila.foraDoHorario !== null ? { id: fila.foraDoHorario, por: "fora" } : { id: null, por: "ninguem" };
  // A vez anda na ordem da lista, a partir de quem pegou o último; quem não pode agora (o sábado) é pulado.
  const desde = ctx.ultimo === null ? -1 : membros.findIndex((m) => m.id === ctx.ultimo);
  for (let i = 1; i <= membros.length; i++) {
    const m = membros[(desde + i + membros.length) % membros.length];
    if (podem(m)) return { id: m.id, por: "fila" };
  }
  return { id: null, por: "ninguem" };
}

/** O contato como a busca (`GET /contacts?query=`) devolve: o "Vendedor" e o "Contato interno". */
export function vendedorDoContato(contato: { custom_fields_values?: { field_name?: string; values?: { value?: unknown }[] }[] | null } | null | undefined): { campoVendedor: string | null; interno: boolean } {
  const campos = contato?.custom_fields_values ?? [];
  const valor = (nome: string) => {
    const v = campos.find((f) => semAcento(f.field_name) === nome)?.values?.[0]?.value;
    return v === undefined || v === null || v === "" ? null : String(v);
  };
  return { campoVendedor: valor("vendedor"), interno: semAcento(valor("contato interno")) === "sim" };
}

/** O que a tela guardou, com o nome de cada vendedor (de `kommo_usuarios`) e só quem está ativo na Kommo. */
export function lerFila(guardada: unknown, usuarios: { id: number; nome: string; ativo: boolean }[]): FilaDeVendedores | null {
  const g = guardada as Partial<FilaGuardada> | null;
  if (!g || !Array.isArray(g.membros)) return null;
  const ativo = (id: unknown) => usuarios.find((u) => u.ativo && u.id === Number(id));
  const membros: MembroDaFila[] = [];
  for (const m of g.membros) {
    const u = ativo(m?.id);
    if (u && !membros.some((x) => x.id === u.id)) membros.push({ id: u.id, nome: u.nome, sabado: m.sabado !== false });
  }
  const fora = ativo(g.fora_do_horario);
  if (!membros.length && !fora) return null;
  const dono = Number(g.funil_dono);
  return { membros, foraDoHorario: fora ? fora.id : null, funilDono: Number.isSafeInteger(dono) && dono > 0 ? dono : null };
}

/** A tarefa que avisa o vendedor na Kommo: prazo curto, porque o cliente acabou de travar. */
export const PRAZO_DA_TAREFA_MIN = 60;

/** Como a escolha aparece no registro. */
export function textoDaEscolha(nome: string | null, por: "whats" | "campo" | "fila" | "fora" | "ninguem"): string {
  const quem = nome ?? "o responsável que a Kommo escolher";
  return {
    whats: `Para ${quem}, que já atende o cliente no WhatsApp.`,
    campo: `Para ${quem}, o vendedor do contato.`,
    fila: `Para ${quem}, pela vez da fila.`,
    fora: `Para ${quem}, fora do horário da fila.`,
    ninguem: `Ninguém da fila pode agora: fica com ${quem}.`,
  }[por];
}

/**
 * O campo "Produto" que o e-commerce usa na Kommo. A conta tem DOIS campos
 * com esse nome (3173632 e 3176760), e o carrinho do N8N preenche o 3176760
 * (lido num negócio de 18/12/2026). Pelo nome, `camposParaKommo` pegaria o
 * primeiro; por isso este vai pelo número.
 */
export const CAMPO_PRODUTO_DO_ECOMMERCE = 3176760;

export type MeioDePagamento = "pix" | "boleto" | "cartao";

/** O meio pelo texto da Tray ("Pix - Appmax", "Cartão Visa", "Boleto - Appmax"...). */
export function meioDePagamento(pagamentoTipo: string | null | undefined): MeioDePagamento | null {
  const t = String(pagamentoTipo ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
  if (t.includes("pix")) return "pix";
  if (t.includes("boleto")) return "boleto";
  if (t.includes("cart") || t.includes("credito") || t.includes("debito")) return "cartao";
  return null;
}

/**
 * Fase 2 do cartão 151: o negócio de recuperação anda e fecha sozinho.
 * Sem pagar e sem conversa de ninguém, perde com "Sem retorno" depois destes
 * dias (premissa, decidida com o Erick em 18/12/2026).
 */
export const DIAS_PARA_PERDER = 7;
/**
 * Pagou sem ajuda de vendedor: o negócio fecha como ganho, com o pedido, e
 * não conta como venda de ninguém (decisão do Erick: "o Thiago só recebe venda
 * que ele realmente ajudou"). Quem impede a contagem é o banco
 * (`kommo_vendas_candidatos` ignora o negócio fechado com a chave
 * `recuperacao:ganho_vazio:`); a tag é para quem olha na Kommo.
 */
export const TAG_GANHO_VAZIO = "Ganho vazio";

/** O tipo da recuperação pelo pedido de referência. Pedido pago e não cancelado: null. */
export function tipoDaRecuperacao(situacao: string | null | undefined, pagamentoTipo: string | null | undefined, pago: boolean): TipoDeRecuperacao | null {
  if (situacao === "cancelado" && pago) return "pago_cancelado";
  if (pago || situacao === "pago") return null;
  if (situacao === "aguardando") return "pendente";
  if (situacao !== "cancelado") return null;
  // Cancelado sem pagamento: no cartão é recusa; no Pix, no boleto ou sem meio conhecido, o pagamento não veio.
  return meioDePagamento(pagamentoTipo) === "cartao" ? "cartao" : "vencido";
}

/** A etapa de cada tipo: a dele, ou a geral. Pago e cancelado só com etapa própria (nunca na etapa do robô de "termine o pagamento"). */
export function etapaDoTipo(tipo: TipoDeRecuperacao, cfg: Pick<Configuracao, "etapaId" | "etapas">): number | null {
  const propria = cfg.etapas[tipo];
  if (propria !== null && propria !== undefined) return propria;
  return tipo === "pago_cancelado" ? null : cfg.etapaId;
}

/** As quatro automações, com o efeito por extenso que a tela mostra antes de ligar. */
export const AUTOMACOES: { id: IdDaAutomacao; nome: string; quando: string; efeito: string; mandaMensagem: boolean }[] = [
  {
    id: "recuperacao",
    nome: "Recuperação de pedido",
    quando: "Um cliente cria pedido na loja e não paga (Pix ou boleto esperando, cartão recusado, pagamento vencido), pela mesma regra da fila de recuperação, e passa o tempo de espera sem pagar. Ou um pedido pago é cancelado depois.",
    efeito: "Cria um negócio novo na etapa do tipo do caso (ou na etapa geral), para o responsável escolhido ou pela fila dos vendedores (o vendedor que já atende o cliente no WhatsApp, o vendedor do contato, ou a vez, no horário do robô da Kommo), com uma tarefa para ele chamar o cliente em até 1 hora, com o contato do cliente (o que já existe na Kommo, ou um novo com nome, telefone e e-mail do pedido), o maior valor tentado, os campos Pedido Tray, Produto, Loja e Método de pagamento, a tag do tipo e uma nota com o motivo. Um por cliente a cada 30 dias. Pedido pago e cancelado só entra com etapa própria, um negócio por pedido. Não cria se o cliente já tem negócio aberto naquele funil. Depois, o negócio anda sozinho: no dia seguinte vai para a etapa de segundo contato (se escolhida); quando o cliente paga, fecha como ganho no nome de quem conversou com ele, ou como ganho vazio, que não conta como venda de ninguém; com 7 dias sem pagar e sem conversa, fecha como perdido, sem retorno. Negócio que uma pessoa levou para outra etapa não anda sozinho. Só escreve das 9h às 20h.",
    mandaMensagem: true,
  },
  {
    id: "pos_venda",
    nome: "Pós-venda do pedido",
    quando: "Um pedido da loja fica pago, enviado ou entregue (FINALIZADO na Tray).",
    efeito: "Move o negócio aberto do cliente, naquele funil, para a etapa escolhida de cada marco. Só para a frente, nunca para trás. Com a etapa de criar escolhida, cada pedido pago ganha o seu negócio (no contato que já existe, com o Pedido Tray, o valor, os produtos e a quantidade), e é esse negócio que anda; sem ela, não cria nada.",
    mandaMensagem: true,
  },
  {
    id: "sac",
    nome: "Caso do suporte",
    quando: "Um vendedor passa um caso para o suporte no painel (Suporte pós-venda).",
    efeito: "Cria um negócio na etapa escolhida do funil do SAC, com o contato do cliente. Não mexe em negócio de outro funil nem troca o responsável dele. Não cria se o cliente já tem negócio aberto no funil do SAC.",
    mandaMensagem: true,
  },
  {
    id: "tarefas",
    nome: "Oportunidade vira tarefa",
    quando: "Chega a semana de uma oportunidade da ficha do cliente (aniversário, um ano da compra, casamento chegando...).",
    efeito: "Cria uma tarefa no negócio aberto mais recente do cliente, para o responsável desse negócio, com o motivo e o que oferecer. Sem negócio aberto, não cria. A tarefa é interna: não vai mensagem ao cliente.",
    mandaMensagem: false,
  },
];

export const NOME_DA_AUTOMACAO = Object.fromEntries(AUTOMACOES.map((a) => [a.id, a.nome])) as Record<IdDaAutomacao, string>;

export function ehAutomacao(v: unknown): v is IdDaAutomacao {
  return typeof v === "string" && AUTOMACOES.some((a) => a.id === v);
}

/** Quantas escritas uma automação faz numa rodada de dez minutos, além do teto por hora. */
export const POR_RODADA = 5;

/** A janela das tarefas: oportunidade que vence nos próximos 7 dias ou venceu há até 1. */
export const TAREFA_ATE_DIAS = 7;
export const TAREFA_DESDE_DIAS = -1;

// ------------------------------------------------------------------ configuração

export type Configuracao = {
  id: IdDaAutomacao;
  funilId: number | null;
  etapaId: number | null;
  /**
   * pos_venda: a etapa de cada marco, e `criar_em` (o negócio do pedido pago
   * nasce ali quando ainda não existe). recuperacao: a etapa de cada tipo (sem
   * ela, vale `etapaId`) e `segundo` (para onde o negócio vai no dia seguinte).
   */
  etapas: Partial<Record<ChaveDeEtapa, number | null>>;
  responsavelId: number | null;
  esperaMin: number;
  limitePorHora: number;
  /** recuperacao: a fila dos vendedores (0263). Com ela, `responsavelId` não vale. */
  fila?: FilaDeVendedores | null;
};

/** As chaves de `kommo_automacoes.etapas`: as mesmas que `kommo_automacao_salvar` guarda (0262). */
export type ChaveDeEtapa = Marco | TipoDeRecuperacao | "segundo" | "criar_em";
export const CHAVES_DA_RECUPERACAO: ChaveDeEtapa[] = [...TIPOS_DE_RECUPERACAO, "segundo"];
export const CHAVES_DO_POS_VENDA: ChaveDeEtapa[] = [...MARCOS, "criar_em"];

export type FunilParaConferir = { id: number; etapas: { id: number; ordem: number; tipo: string }[] };

const aberta = (tipo: string) => tipo === "entrada" || tipo === "aberta";

/**
 * O mesmo que `kommo_automacao_problema` faz no banco (que é a trava), para a
 * tela dizer o problema em palavras antes de mandar. Devolve a frase, ou null.
 */
export function conferirConfig(c: Configuracao, funis: FunilParaConferir[]): string | null {
  if (!Number.isFinite(c.esperaMin) || c.esperaMin < 0 || c.esperaMin > 1440) return "A espera vai de 0 a 1.440 minutos (24 horas).";
  if (!Number.isFinite(c.limitePorHora) || c.limitePorHora < 1 || c.limitePorHora > 60) return "O teto vai de 1 a 60 escritas por hora.";
  const funil = c.funilId === null ? null : funis.find((f) => f.id === c.funilId) ?? null;
  if (c.id === "tarefas") return c.funilId !== null && !funil ? "Esse funil não está mais na Kommo." : null;
  if (!funil) return "Escolha o funil.";
  if (c.id === "recuperacao" || c.id === "sac") {
    const etapa = funil.etapas.find((e) => e.id === c.etapaId);
    if (!etapa) return "Escolha a etapa onde o negócio nasce.";
    if (!aberta(etapa.tipo)) return "O negócio não pode nascer numa etapa de ganho ou de perda.";
    if (c.id === "recuperacao") {
      if (c.fila && !c.fila.membros.length) return "Escolha pelo menos um vendedor para a fila.";
      for (const t of CHAVES_DA_RECUPERACAO) {
        const id = c.etapas[t];
        if (id === null || id === undefined) continue;
        const e = funil.etapas.find((x) => x.id === id);
        if (!e || !aberta(e.tipo)) return `Escolha uma etapa aberta do funil para "${t === "segundo" ? "Segundo contato" : NOME_DO_TIPO[t as TipoDeRecuperacao]}".`;
      }
    }
    return null;
  }
  const criarEm = c.etapas.criar_em;
  if (criarEm !== null && criarEm !== undefined) {
    const e = funil.etapas.find((x) => x.id === criarEm);
    if (!e || !aberta(e.tipo)) return 'Escolha uma etapa aberta do funil para "Criar o negócio do pedido pago".';
  }
  let ultima = -1;
  let algum = false;
  for (const m of MARCOS) {
    const id = c.etapas[m];
    if (id === null || id === undefined) continue;
    const etapa = funil.etapas.find((e) => e.id === id);
    if (!etapa || !aberta(etapa.tipo)) return `Escolha uma etapa aberta do funil para "${NOME_DO_MARCO[m]}".`;
    if (etapa.ordem <= ultima) return "As etapas precisam seguir a ordem do funil: pago, depois enviado, depois entregue.";
    ultima = etapa.ordem;
    algum = true;
  }
  return algum ? null : "Escolha a etapa de pelo menos um marco.";
}

// ------------------------------------------------------------------ eventos

/** O marco do pedido pela situação e pelo status da Tray. Pedido não pago: null. */
export function marcoDoPedido(situacao: string | null, status: string | null): Marco | null {
  if (situacao !== "pago") return null;
  const s = (status ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toUpperCase().trim();
  if (s === "FINALIZADO" || s === "ENTREGUE") return "entregue";
  if (s === "ENVIADO" || s.startsWith("PROBLEMAS NA ENTREGA")) return "enviado";
  return "pago";
}

export type ContatoNovo = { nome: string; telefone: string | null; email: string | null };

export type Acao =
  | {
      tipo: "criar_negocio";
      automacao: "recuperacao" | "sac" | "pos_venda";
      chave: string;
      cliente: string | null;
      referencia: string;
      rotulo: string;
      negocio: {
        nome: string;
        preco: number | null;
        funilId: number;
        etapaId: number;
        responsavelId: number | null;
        /** Sem tags: só "Painel JK". */
        tags?: string[];
        /** Pelo nome do campo, ou `#<id>` quando a Kommo tem dois campos com o mesmo nome. */
        campos?: Record<string, string | number>;
      };
      contato: ContatoNovo;
      /** Nota comum no negócio criado. A que falha não desfaz o negócio. */
      nota?: string;
      /** Cria mesmo com outro negócio aberto do cliente no funil (o pago e cancelado: é outro assunto). */
      mesmoComAberto?: boolean;
      /** O responsável sai da fila dos vendedores, escolhido na hora de escrever (lendo a Kommo). */
      fila?: FilaDeVendedores | null;
      /** A tarefa que avisa o responsável, criada logo depois do negócio. */
      tarefa?: { texto: string; prazoMin: number };
    }
  | {
      tipo: "mover_negocio";
      automacao: "pos_venda";
      chave: string;
      cliente: string | null;
      referencia: string;
      rotulo: string;
      negocioId: number;
      funilId: number;
      /** A etapa em que o espelho viu o negócio, e a ordem dela. */
      deEtapaId: number;
      paraEtapaId: number;
      /** A ordem de cada etapa do funil, para quem escreve conferir na Kommo que ainda é para a frente. */
      ordem: Record<number, number>;
    }
  | {
      /**
       * O negócio de recuperação anda (segundo contato) ou fecha (ganho, ganho
       * vazio, perdido): fase 2 do cartão 151. No registro é `mover_negocio`.
       */
      tipo: "seguir_negocio";
      automacao: "recuperacao";
      chave: string;
      cliente: string | null;
      referencia: string;
      rotulo: string;
      negocioId: number;
      funilId: number;
      /** As etapas em que o negócio precisa estar, lido AGORA na Kommo. null: qualquer etapa aberta. */
      deEtapas: number[] | null;
      paraEtapaId: number;
      preco?: number | null;
      motivoPerdaId?: number | null;
      /** Troca o responsável (o ganho de quem ajudou). */
      responsavelId?: number | null;
      tags?: string[];
      campos?: Record<string, string | number>;
      nota?: string;
      /** A tarefa para o responsável de agora, depois de mover (o segundo contato). */
      tarefa?: { texto: string; prazoMin: number };
    }
  | {
      tipo: "criar_tarefa";
      automacao: "tarefas";
      chave: string;
      cliente: string | null;
      referencia: string;
      rotulo: string;
      negocioId: number;
      texto: string;
      /** Prazo da tarefa, em segundos desde 1970. */
      prazo: number;
      responsavelId: number | null;
    }
  | {
      /**
       * O balcão da loja física (cartão 72, 0201): pedido ou lead do balcão vira
       * negócio no funil escolhido para a loja, com os campos que a loja
       * preenchia à mão (pelo NOME do campo; quem acha o id é a escrita, lendo a
       * Kommo), as tags e uma nota com o resumo. O pedido sempre cria (cada
       * compra é um negócio do pós-venda); o lead desiste se o cliente já tem
       * negócio aberto naquele funil.
       */
      tipo: "criar_negocio_balcao";
      automacao: "balcao_pedido" | "balcao_lead";
      chave: string;
      cliente: string | null;
      referencia: string;
      rotulo: string;
      negocio: {
        nome: string;
        preco: number | null;
        funilId: number;
        etapaId: number;
        responsavelId: number;
        tags: string[];
        /** Nome do campo da Kommo e o valor: texto, número, data em segundos, ou o nome da opção nos campos de lista. */
        campos: Record<string, string | number>;
      };
      contato: ContatoNovo;
      nota: string;
      desistirSeAberto: boolean;
    };

const limpo = (t: string | null | undefined, max: number) =>
  String(t ?? "").replace(/[—–]/g, ",").replace(/\s+/g, " ").trim().slice(0, max);

const primeiroNome = (t: string | null | undefined) => limpo(t, 80).split(" ")[0] || "";

// ---- recuperação

export type CandidatoDeRecuperacao = {
  cliente: string;
  pedido: number;
  tentativas: number;
  valor: number | null;
  nome: string | null;
  telefone: string | null;
  email: string | null;
  aguardando: boolean;
  itens: string | null;
  /** Do pedido de referência (0261). Sem eles, vale o jeito antigo: esperando é pendente, o resto é vencido. */
  situacao?: string | null;
  status?: string | null;
  pagamento_tipo?: string | null;
  /** O pedido teve pagamento (data de pagamento na Tray). */
  pago?: boolean;
};

/** Valor em reais por extenso, para a nota ("R$ 1.399,90"). */
export function reais(v: number): string {
  const [inteiro, centavos] = Math.abs(v).toFixed(2).split(".");
  return `${v < 0 ? "-" : ""}R$ ${inteiro.replace(/\B(?=(\d{3})+(?!\d))/g, ".")},${centavos}`;
}

/** O campo "Método de pagamento" da Kommo tem Pix e "Pagamento com cartão"; boleto fica de fora (não há opção certa). */
const METODO_NA_KOMMO: Partial<Record<MeioDePagamento, string>> = { pix: "Pix", cartao: "Pagamento com cartão" };

const ORIENTACAO: Record<TipoDeRecuperacao, string> = {
  pendente: "O pagamento ainda pode entrar. Confira na Tray antes de chamar.",
  cartao: "O cartão não passou. Ofereça Pix ou o link de pagamento, sem prometer condição.",
  vencido: "O Pix ou o boleto venceu sem pagamento. Ofereça gerar de novo ou outro meio.",
  pago_cancelado: "O cliente PAGOU e o pedido foi cancelado depois. Confira na Tray e na Appmax se houve estorno antes de chamar. Este negócio não passa pelo robô.",
};

export function decidirRecuperacao(c: CandidatoDeRecuperacao, cfg: Configuracao): Acao | null {
  if (cfg.id !== "recuperacao" || cfg.funilId === null || cfg.etapaId === null) return null;
  const tipo =
    c.situacao === undefined && c.pago === undefined
      ? c.aguardando ? "pendente" : "vencido"
      : tipoDaRecuperacao(c.situacao ?? (c.aguardando ? "aguardando" : "cancelado"), c.pagamento_tipo, c.pago === true);
  if (!tipo) return null;
  const etapaId = etapaDoTipo(tipo, cfg);
  if (etapaId === null) return null;
  const telefone = telefoneDoPainel(c.telefone);
  const email = c.email && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(c.email) ? c.email.trim().toLowerCase() : null;
  // Sem telefone nem e-mail não há como achar nem criar o contato: o negócio ficaria sem cliente.
  if (!telefone && !email) return null;
  const nome = limpo(c.nome, 120) || "Cliente da loja";
  const valor = c.valor !== null && Number.isFinite(Number(c.valor)) && Number(c.valor) > 0 ? Number(c.valor) : null;
  const meio = meioDePagamento(c.pagamento_tipo);
  const itens = limpo(c.itens, 250);
  const campos: Record<string, string | number> = { "Pedido Tray": String(c.pedido), Loja: "E-commerce" };
  if (itens) campos[`#${CAMPO_PRODUTO_DO_ECOMMERCE}`] = itens;
  if (meio && METODO_NA_KOMMO[meio]) campos["Método de pagamento"] = METODO_NA_KOMMO[meio]!;
  const nota = [
    `Recuperação aberta pelo painel JK: ${NOME_DO_TIPO[tipo].toLowerCase()}.`,
    `Pedido ${c.pedido}${c.status ? `, status ${limpo(c.status, 40)} na Tray` : ""}.`,
    c.pagamento_tipo ? `Pagamento escolhido: ${limpo(c.pagamento_tipo, 80)}.` : null,
    valor !== null ? `Valor: ${reais(valor)}.` : null,
    itens ? `Itens: ${itens}.` : null,
    c.tentativas > 1 ? `Tentativas nos últimos 14 dias: ${c.tentativas}.` : null,
    ORIENTACAO[tipo],
  ].filter(Boolean).join("\n");
  return {
    tipo: "criar_negocio",
    automacao: "recuperacao",
    // Pago e cancelado é um negócio por pedido; o resto, um por cliente (a trava dos 30 dias mora no banco).
    chave: tipo === "pago_cancelado" ? `recuperacao:pago_cancelado:${c.pedido}` : `recuperacao:pedido:${c.pedido}`,
    cliente: c.cliente,
    referencia: `pedido ${c.pedido}`,
    rotulo: `${nome}, pedido ${c.pedido}: ${NOME_DO_TIPO[tipo].toLowerCase()}${c.tentativas > 1 ? ` (${c.tentativas} tentativas)` : ""}`,
    negocio: {
      nome: limpo(`${NOME_DO_TIPO[tipo]}: pedido ${c.pedido}${itens ? `, ${itens}` : ""}`, 250),
      preco: valor !== null ? Math.round(valor) : null,
      funilId: cfg.funilId,
      etapaId,
      responsavelId: cfg.responsavelId,
      tags: ["Painel JK", "Recuperação", TAG_DO_TIPO[tipo]],
      campos,
    },
    contato: { nome, telefone, email },
    nota: nota.replace(/[—–]/g, ",").slice(0, 3000),
    ...(tipo === "pago_cancelado" ? { mesmoComAberto: true } : {}),
    ...(cfg.fila ? { fila: cfg.fila } : {}),
    tarefa: { texto: limpo(`Chamar ${primeiroNome(nome) || "o cliente"}: ${NOME_DO_TIPO[tipo].toLowerCase()}, pedido ${c.pedido}. O que aconteceu está na nota do negócio.`, 250), prazoMin: PRAZO_DA_TAREFA_MIN },
  };
}

// ---- seguimento da recuperação (fase 2 do cartão 151)

/**
 * Um negócio que a recuperação criou e que ainda está aberto no funil dela,
 * como o banco entrega (`recuperacao_seguimento` em `kommo_avisos_candidatos`).
 */
export type CandidatoDeSeguimento = {
  negocio_id: number;
  etapa_id: number;
  /** Quando o painel criou o negócio. */
  criado_em: string;
  cliente: string | null;
  pedido_ref: number;
  nome: string | null;
  /** O cliente pagou um pedido desde a tentativa: qual, quanto e quando. */
  pago: { pedido: number; total: number | null; quando: string } | null;
  /**
   * Quem deu a última assistência ao cliente DEPOIS de o negócio nascer
   * (`prospeccao_contato_antes`: mensagem de uma pessoa na Kommo ou conversa da
   * lista do dia), até o pagamento ou até agora.
   */
  ajudou: { usuario_id: number | null; nome: string | null; em: string; por: string } | null;
};

/** O dia em São Paulo, `AAAA-MM-DD`. */
const diaEmSaoPaulo = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(d);

/**
 * O que fazer com o negócio de recuperação aberto. Ganho quando o cliente pagou
 * (no nome de quem ajudou, ou ganho vazio); perdido "Sem retorno" depois de
 * `DIAS_PARA_PERDER` sem pagar e sem conversa; e, no dia seguinte ao nascer,
 * para a etapa de segundo contato, com uma tarefa para o responsável chamar de
 * novo (sem robô desde 19/12/2026: quem manda a mensagem é o vendedor).
 * Perdido e segundo contato só mexem no negócio que continua nas etapas do
 * painel: o que uma pessoa levou para outra etapa (Em contato) é dela.
 */
export function decidirSeguimento(c: CandidatoDeSeguimento, cfg: Configuracao, agora: Date, motivoSemRetorno: number | null): Acao | null {
  if (cfg.id !== "recuperacao" || cfg.funilId === null || cfg.etapaId === null) return null;
  if (c.etapa_id === ETAPA_GANHO || c.etapa_id === ETAPA_PERDIDO) return null;
  const nome = limpo(c.nome, 120) || "Cliente da loja";
  const base = { tipo: "seguir_negocio" as const, automacao: "recuperacao" as const, cliente: c.cliente, negocioId: c.negocio_id, funilId: cfg.funilId };

  if (c.pago) {
    const valor = c.pago.total !== null && Number.isFinite(Number(c.pago.total)) && Number(c.pago.total) > 0 ? Number(c.pago.total) : null;
    const campos = { "Pedido Tray": String(c.pago.pedido) };
    const pagou = `Pagou o pedido ${c.pago.pedido}${valor !== null ? `, ${reais(valor)}` : ""}.`;
    if (c.ajudou && c.ajudou.usuario_id !== null) {
      const quem = limpo(c.ajudou.nome, 80) || "o vendedor";
      return {
        ...base,
        chave: `recuperacao:ganho:${c.negocio_id}`,
        referencia: `pedido ${c.pago.pedido}`,
        rotulo: `${nome}, pedido ${c.pago.pedido}: ganho, com ${quem}`,
        deEtapas: null,
        paraEtapaId: ETAPA_GANHO,
        preco: valor !== null ? Math.round(valor) : null,
        responsavelId: c.ajudou.usuario_id,
        tags: ["Recuperado"],
        campos,
        nota: `${pagou} Recuperado com a ajuda de ${quem} (${c.ajudou.por === "kommo" ? "mensagem na Kommo" : "contato pela lista do dia"}). O negócio passa para o nome de quem ajudou, e a venda conta para essa pessoa.`,
      };
    }
    return {
      ...base,
      chave: `recuperacao:ganho_vazio:${c.negocio_id}`,
      referencia: `pedido ${c.pago.pedido}`,
      rotulo: `${nome}, pedido ${c.pago.pedido}: ganho vazio`,
      deEtapas: null,
      paraEtapaId: ETAPA_GANHO,
      preco: valor !== null ? Math.round(valor) : null,
      tags: [TAG_GANHO_VAZIO],
      campos,
      nota: `${pagou} Ninguém conversou com o cliente depois que a recuperação abriu: ganho vazio, não conta como venda de ninguém. Se alguém ajudou por fora da Kommo, marque a venda em Pedidos do site.`,
    };
  }

  // Uma pessoa já conversou: o negócio é dela, o painel não mexe.
  if (c.ajudou) return null;
  const nascer = [cfg.etapaId, cfg.etapas.pendente, cfg.etapas.cartao, cfg.etapas.vencido].filter((x): x is number => x !== null && x !== undefined);
  const segundo = cfg.etapas.segundo ?? null;
  const doPainel = segundo !== null ? [...nascer, segundo] : nascer;
  const criado = new Date(c.criado_em);
  const dias = (agora.getTime() - criado.getTime()) / 86_400_000;
  if (dias >= DIAS_PARA_PERDER && doPainel.includes(c.etapa_id)) {
    return {
      ...base,
      chave: `recuperacao:perdido:${c.negocio_id}`,
      referencia: `pedido ${c.pedido_ref}`,
      rotulo: `${nome}, pedido ${c.pedido_ref}: perdido, sem retorno`,
      deEtapas: doPainel,
      paraEtapaId: ETAPA_PERDIDO,
      motivoPerdaId: motivoSemRetorno,
      nota: `${DIAS_PARA_PERDER} dias sem pagar e sem conversa com vendedor: o painel fechou como perdido, sem retorno.`,
    };
  }
  if (segundo !== null && nascer.includes(c.etapa_id) && diaEmSaoPaulo(criado) < diaEmSaoPaulo(agora)) {
    return {
      ...base,
      chave: `recuperacao:segundo:${c.negocio_id}`,
      referencia: `pedido ${c.pedido_ref}`,
      rotulo: `${nome}, pedido ${c.pedido_ref}: segundo contato`,
      deEtapas: nascer,
      paraEtapaId: segundo,
      tarefa: { texto: limpo(`Segundo contato: chamar ${primeiroNome(c.nome) || "o cliente"} de novo, pedido ${c.pedido_ref}.`, 250), prazoMin: PRAZO_DA_TAREFA_MIN },
    };
  }
  return null;
}

/** `PATCH /api/v4/leads/{id}` do seguimento: etapa, e o que fecha junto (valor, motivo, responsável, campos e tags). */
export function corpoDoSeguimento(a: Extract<Acao, { tipo: "seguir_negocio" }>, campos: unknown[] = []): unknown {
  return {
    pipeline_id: a.funilId,
    status_id: a.paraEtapaId,
    ...(a.preco !== null && a.preco !== undefined ? { price: a.preco } : {}),
    ...(a.motivoPerdaId ? { loss_reason_id: a.motivoPerdaId } : {}),
    ...(a.responsavelId ? { responsible_user_id: a.responsavelId } : {}),
    ...(campos.length ? { custom_fields_values: campos } : {}),
    ...(a.tags?.length ? { tags_to_add: a.tags.map((name) => ({ name })) } : {}),
  };
}

/** O seguimento ainda vale com o negócio lido AGORA na Kommo? Devolve o motivo para desistir, ou null. */
export function motivoParaNaoSeguir(a: Extract<Acao, { tipo: "seguir_negocio" }>, lido: NegocioLido | null): string | null {
  if (!lido || lido.apagado) return "O negócio não existe mais na Kommo.";
  if (lido.fechado) return "O negócio já foi fechado na Kommo.";
  if (lido.funilId !== a.funilId) return "O negócio mudou de funil na Kommo.";
  if (a.deEtapas && !a.deEtapas.includes(lido.etapaId)) return "Uma pessoa já levou o negócio para outra etapa.";
  return null;
}

// ---- pós-venda

export type NegocioDoEspelho = { id: number; funil_id: number; etapa_id: number; responsavel_id: number | null; ordem: number | null };

export type CandidatoDePosVenda = {
  pedido: number;
  cliente: string | null;
  nome: string | null;
  situacao: string | null;
  status: string | null;
  negocio: NegocioDoEspelho | null;
  /** O negócio do funil que tem este pedido no "Pedido Tray" (0262). Com ele, é esse que anda. */
  do_pedido?: NegocioDoEspelho | null;
  telefone?: string | null;
  email?: string | null;
  total?: number | null;
  itens?: string | null;
  quantidade?: number | null;
};

/** A etapa do marco mais adiantado que o pedido já alcançou e que tem etapa escolhida. */
export function etapaDoMarco(marco: Marco, etapas: Configuracao["etapas"]): { marco: Marco; etapaId: number } | null {
  for (let i = MARCOS.indexOf(marco); i >= 0; i--) {
    const id = etapas[MARCOS[i]];
    if (id !== null && id !== undefined) return { marco: MARCOS[i], etapaId: id };
  }
  return null;
}

export function decidirPosVenda(p: CandidatoDePosVenda, cfg: Configuracao, ordem: Record<number, number>): Acao | null {
  if (cfg.id !== "pos_venda" || cfg.funilId === null) return null;
  const marco = marcoDoPedido(p.situacao, p.status);
  if (!marco) return null;
  const criarEm = cfg.etapas.criar_em ?? null;
  // Criar o negócio do pedido (o que o N8N fazia, 0262): um por pedido pago, no
  // contato que já existe, com o Pedido Tray. Achado depois pelo Pedido Tray.
  if (criarEm !== null && !p.do_pedido) {
    const telefone = telefoneDoPainel(p.telefone ?? null);
    const email = p.email && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(p.email) ? p.email.trim().toLowerCase() : null;
    if (!telefone && !email) return null;
    const nome = limpo(p.nome, 120) || "Cliente da loja";
    const valor = p.total !== null && p.total !== undefined && Number.isFinite(Number(p.total)) && Number(p.total) > 0 ? Number(p.total) : null;
    const itens = limpo(p.itens ?? null, 250);
    const campos: Record<string, string | number> = { "Pedido Tray": String(p.pedido), Loja: "E-commerce" };
    if (itens) campos[`#${CAMPO_PRODUTO_DO_ECOMMERCE}`] = itens;
    if (p.quantidade && p.quantidade > 0) campos["Quantidade de produtos"] = String(p.quantidade);
    return {
      tipo: "criar_negocio",
      automacao: "pos_venda",
      chave: `pos_venda:criar:${p.pedido}`,
      cliente: p.cliente,
      referencia: `pedido ${p.pedido}`,
      rotulo: `${nome}, pedido ${p.pedido}: negócio do pós-venda`,
      negocio: {
        nome: limpo(nome, 250),
        preco: valor !== null ? Math.round(valor) : null,
        funilId: cfg.funilId,
        etapaId: criarEm,
        responsavelId: null,
        tags: ["Painel JK", "Pós-venda"],
        campos,
      },
      contato: { nome, telefone, email },
      // Um negócio por pedido, como o N8N fazia: o cliente que volta a comprar ganha outro.
      mesmoComAberto: true,
    };
  }
  const alvo = etapaDoMarco(marco, cfg.etapas);
  if (!alvo) return null;
  const n = criarEm !== null ? p.do_pedido ?? null : p.negocio;
  // Sem negócio do cliente no funil, não cria. Negócio fechado ou de outro funil, não mexe.
  if (!n || n.funil_id !== cfg.funilId || n.etapa_id === ETAPA_GANHO || n.etapa_id === ETAPA_PERDIDO) return null;
  const atual = ordem[n.etapa_id] ?? n.ordem;
  const destino = ordem[alvo.etapaId];
  if (atual === null || atual === undefined || destino === undefined) return null;
  // Só para a frente: negócio que já está na etapa, ou adiante dela, fica.
  if (destino <= atual) return null;
  return {
    tipo: "mover_negocio",
    automacao: "pos_venda",
    chave: `pos_venda:${p.pedido}:${alvo.marco}`,
    cliente: p.cliente,
    referencia: `pedido ${p.pedido}`,
    rotulo: `${limpo(p.nome, 120) || "Cliente da loja"}, pedido ${p.pedido}: ${NOME_DO_MARCO[alvo.marco].toLowerCase()}`,
    negocioId: n.id,
    funilId: cfg.funilId,
    deEtapaId: n.etapa_id,
    paraEtapaId: alvo.etapaId,
    ordem,
  };
}

// ---- SAC

export const ASSUNTO_DO_CASO: Record<string, string> = {
  pedra: "Pedra",
  ajuste: "Ajuste",
  troca: "Troca",
  defeito: "Defeito ou garantia",
  atraso: "Atraso ou rastreio",
  gravacao: "Gravação",
  cancelamento: "Cancelamento",
  outro: "Outro assunto",
};

export type CandidatoDeSac = {
  caso: number;
  assunto: string | null;
  urgente: boolean;
  pedido: number | null;
  nome: string | null;
  telefone: string | null;
  email: string | null;
  no_sac: NegocioDoEspelho | null;
};

export function decidirSac(c: CandidatoDeSac, cfg: Configuracao): Acao | null {
  if (cfg.id !== "sac" || cfg.funilId === null || cfg.etapaId === null) return null;
  // O cliente já tem negócio aberto no SAC: o caso novo não abre outro.
  if (c.no_sac) return null;
  const telefone = telefoneDoPainel(c.telefone);
  const email = c.email && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(c.email) ? c.email.trim().toLowerCase() : null;
  if (!telefone && !email) return null;
  const nome = limpo(c.nome, 120) || "Cliente";
  const assunto = ASSUNTO_DO_CASO[c.assunto ?? ""] ?? "Suporte";
  return {
    tipo: "criar_negocio",
    automacao: "sac",
    chave: `sac:caso:${c.caso}`,
    cliente: telefone ?? email,
    referencia: `caso ${c.caso}`,
    rotulo: `${nome}, caso ${c.caso}: ${assunto.toLowerCase()}`,
    negocio: {
      nome: limpo(`SAC: ${assunto}${c.pedido ? `, pedido ${c.pedido}` : ""}${c.urgente ? " (cliente esperando)" : ""}`, 250),
      preco: null,
      funilId: cfg.funilId,
      etapaId: cfg.etapaId,
      responsavelId: cfg.responsavelId,
    },
    contato: { nome, telefone, email },
  };
}

// ---- tarefas

export type OportunidadeParaTarefa = {
  ref: string;
  tipo: string;
  ocorrencia: string;
  emDias: number;
  motivo: string;
  oferecer: string;
  cliente: string | null;
  telefone: string | null;
};

/** Meio-dia de São Paulo (15h UTC) do dia, em segundos. */
export function meioDiaEmSaoPaulo(dia: string): number {
  return Math.floor(Date.parse(`${dia}T15:00:00Z`) / 1000);
}

export function decidirTarefa(o: OportunidadeParaTarefa, negocio: NegocioDoEspelho | null, cfg: Configuracao, hoje: string): Acao | null {
  if (cfg.id !== "tarefas") return null;
  if (o.emDias < TAREFA_DESDE_DIAS || o.emDias > TAREFA_ATE_DIAS) return null;
  if (!negocio || negocio.etapa_id === ETAPA_GANHO || negocio.etapa_id === ETAPA_PERDIDO) return null;
  if (cfg.funilId !== null && negocio.funil_id !== cfg.funilId) return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(o.ocorrencia) || !/^\d{4}-\d{2}-\d{2}$/.test(hoje)) return null;
  // Prazo: o dia da oportunidade; se já passou, amanhã.
  const dia = o.ocorrencia > hoje ? o.ocorrencia : new Date(Date.parse(`${hoje}T12:00:00Z`) + 86_400_000).toISOString().slice(0, 10);
  const nome = primeiroNome(o.cliente);
  return {
    tipo: "criar_tarefa",
    automacao: "tarefas",
    chave: `tarefa:${o.ref}:${o.tipo}:${o.ocorrencia}`,
    cliente: telefoneDoPainel(o.telefone),
    referencia: `cliente ${o.ref}`,
    rotulo: `${nome || "Cliente"}: ${limpo(o.motivo, 160)}`,
    negocioId: negocio.id,
    texto: limpo(`Oportunidade do painel${nome ? ` com ${nome}` : ""}: ${o.motivo}. ${o.oferecer}`, 900),
    prazo: meioDiaEmSaoPaulo(dia),
    responsavelId: negocio.responsavel_id,
  };
}

// ------------------------------------------------------------------ corpos dos pedidos

/** O telefone como a Kommo guarda: +55 com DDD. */
export function telefoneParaKommo(t: string): string {
  return `+${t}`;
}

/** `POST /api/v4/leads/complex`: o negócio, com o contato que já existe (id) ou um novo. */
export function corpoDoNegocio(a: Extract<Acao, { tipo: "criar_negocio" }>, contatoId: number | null, campos: unknown[] = []): unknown[] {
  const contato = contatoId
    ? { id: contatoId }
    : {
        first_name: a.contato.nome,
        custom_fields_values: [
          ...(a.contato.telefone ? [{ field_code: "PHONE", values: [{ value: telefoneParaKommo(a.contato.telefone), enum_code: "MOB" }] }] : []),
          ...(a.contato.email ? [{ field_code: "EMAIL", values: [{ value: a.contato.email, enum_code: "WORK" }] }] : []),
        ],
      };
  return [
    {
      name: a.negocio.nome,
      ...(a.negocio.preco !== null ? { price: a.negocio.preco } : {}),
      pipeline_id: a.negocio.funilId,
      status_id: a.negocio.etapaId,
      ...(a.negocio.responsavelId !== null ? { responsible_user_id: a.negocio.responsavelId } : {}),
      ...(campos.length ? { custom_fields_values: campos } : {}),
      _embedded: { contacts: [contato], tags: (a.negocio.tags?.length ? a.negocio.tags : ["Painel JK"]).map((name) => ({ name })) },
    },
  ];
}

/** Um campo personalizado de negócio como a Kommo descreve (`GET /api/v4/leads/custom_fields`). */
export type DefinicaoDeCampo = { id: number; nome: string; tipo: string; opcoes: { id: number; valor: string }[] };

export function lerDefinicoes(cru: unknown): DefinicaoDeCampo[] {
  const lista = ((cru as { _embedded?: { custom_fields?: unknown[] } } | null)?._embedded?.custom_fields ?? []) as {
    id?: unknown; name?: unknown; type?: unknown; enums?: { id?: unknown; value?: unknown }[] | null;
  }[];
  return lista
    .filter((c) => Number.isSafeInteger(Number(c.id)) && typeof c.name === "string")
    .map((c) => ({
      id: Number(c.id),
      nome: String(c.name),
      tipo: String(c.type ?? ""),
      opcoes: (c.enums ?? []).filter((e) => Number.isSafeInteger(Number(e.id))).map((e) => ({ id: Number(e.id), valor: String(e.value ?? "") })),
    }));
}

const igual = (a: string, b: string) => a.normalize("NFD").replace(/[̀-ͯ]/g, "").trim().toLowerCase() === b.normalize("NFD").replace(/[̀-ͯ]/g, "").trim().toLowerCase();

/**
 * Os campos pelo nome viram `custom_fields_values` pelo id. Campo de lista vai
 * pela opção (enum_id) com o mesmo nome. Campo ou opção que a Kommo não tem
 * fica de fora e volta em `faltaram`, para o registro dizer o que não foi.
 * Dois campos com o mesmo nome (a Kommo tem dois "Produto"): vale o primeiro,
 * a não ser que a chave seja `#<id>`, que vai direto ao campo daquele número.
 */
export function camposParaKommo(campos: Record<string, string | number>, defs: DefinicaoDeCampo[]): { valores: unknown[]; faltaram: string[] } {
  const valores: unknown[] = [];
  const faltaram: string[] = [];
  for (const [nome, valor] of Object.entries(campos)) {
    if (valor === "" || valor === null || valor === undefined) continue;
    const porNumero = /^#(\d+)$/.exec(nome);
    const def = porNumero ? defs.find((d) => d.id === Number(porNumero[1])) : defs.find((d) => igual(d.nome, nome));
    if (!def) {
      faltaram.push(nome);
      continue;
    }
    if (def.tipo === "select" || def.tipo === "radiobutton" || def.tipo === "multiselect") {
      const opcao = def.opcoes.find((o) => igual(o.valor, String(valor)));
      if (!opcao) {
        faltaram.push(`${nome}: ${valor}`);
        continue;
      }
      valores.push({ field_id: def.id, values: [{ enum_id: opcao.id }] });
    } else if (def.tipo === "numeric") {
      const n = Number(valor);
      if (!Number.isFinite(n)) {
        faltaram.push(nome);
        continue;
      }
      valores.push({ field_id: def.id, values: [{ value: String(n) }] });
    } else if (def.tipo === "date" || def.tipo === "date_time" || def.tipo === "birthday") {
      const n = Number(valor);
      if (!Number.isSafeInteger(n)) {
        faltaram.push(nome);
        continue;
      }
      valores.push({ field_id: def.id, values: [{ value: n }] });
    } else {
      valores.push({ field_id: def.id, values: [{ value: String(valor).slice(0, 255) }] });
    }
  }
  return { valores, faltaram };
}

/** `POST /api/v4/leads/complex` do balcão: o negócio com campos e tags, e o contato que já existe (id) ou um novo. */
export function corpoDoNegocioDoBalcao(a: Extract<Acao, { tipo: "criar_negocio_balcao" }>, contatoId: number | null, campos: unknown[]): unknown[] {
  const contato = contatoId
    ? { id: contatoId }
    : {
        first_name: a.contato.nome,
        custom_fields_values: [
          ...(a.contato.telefone ? [{ field_code: "PHONE", values: [{ value: telefoneParaKommo(a.contato.telefone), enum_code: "MOB" }] }] : []),
          ...(a.contato.email ? [{ field_code: "EMAIL", values: [{ value: a.contato.email, enum_code: "WORK" }] }] : []),
        ],
      };
  return [
    {
      name: a.negocio.nome,
      ...(a.negocio.preco !== null ? { price: Math.round(a.negocio.preco) } : {}),
      pipeline_id: a.negocio.funilId,
      status_id: a.negocio.etapaId,
      responsible_user_id: a.negocio.responsavelId,
      ...(campos.length ? { custom_fields_values: campos } : {}),
      _embedded: { contacts: [contato], tags: a.negocio.tags.map((name) => ({ name })) },
    },
  ];
}

/** `POST /api/v4/leads/notes`: a nota comum no negócio. */
export function corpoDaNota(negocioId: number, texto: string): unknown[] {
  return [{ entity_id: negocioId, note_type: "common", params: { text: texto.slice(0, 4000) } }];
}

/** `PATCH /api/v4/leads/{id}`: só funil e etapa. */
export function corpoDoMovimento(a: Extract<Acao, { tipo: "mover_negocio" }>): unknown {
  return { pipeline_id: a.funilId, status_id: a.paraEtapaId };
}

/** `POST /api/v4/tasks`: tarefa de contato (tipo 1) no negócio. */
export function corpoDaTarefa(a: Pick<Extract<Acao, { tipo: "criar_tarefa" }>, "texto" | "prazo" | "negocioId" | "responsavelId">): unknown[] {
  return [
    {
      task_type_id: 1,
      text: a.texto,
      complete_till: a.prazo,
      entity_id: a.negocioId,
      entity_type: "leads",
      ...(a.responsavelId !== null ? { responsible_user_id: a.responsavelId } : {}),
    },
  ];
}

// ------------------------------------------------------------------ leitura da Kommo

export type NegocioLido = { id: number; funilId: number; etapaId: number; responsavelId: number | null; fechado: boolean; apagado: boolean };

/** Um negócio como a API v4 devolve (`GET /leads/{id}`), no que importa para conferir. */
export function lerNegocio(cru: unknown): NegocioLido | null {
  const n = cru as { id?: unknown; pipeline_id?: unknown; status_id?: unknown; responsible_user_id?: unknown; closed_at?: unknown; is_deleted?: unknown } | null;
  if (!n || !Number.isSafeInteger(Number(n.id)) || !Number.isSafeInteger(Number(n.pipeline_id)) || !Number.isSafeInteger(Number(n.status_id))) return null;
  const etapa = Number(n.status_id);
  return {
    id: Number(n.id),
    funilId: Number(n.pipeline_id),
    etapaId: etapa,
    responsavelId: Number.isSafeInteger(Number(n.responsible_user_id)) && Number(n.responsible_user_id) > 0 ? Number(n.responsible_user_id) : null,
    fechado: etapa === ETAPA_GANHO || etapa === ETAPA_PERDIDO,
    apagado: n.is_deleted === true,
  };
}

/**
 * O movimento ainda vale com o negócio lido AGORA na Kommo? Devolve o motivo
 * para desistir, ou null. A Kommo é a verdade: o espelho pode ter dez minutos
 * de atraso, e uma pessoa pode ter mexido no negócio nesse meio tempo.
 */
export function motivoParaNaoMover(a: Extract<Acao, { tipo: "mover_negocio" }>, lido: NegocioLido | null): string | null {
  if (!lido || lido.apagado) return "O negócio não existe mais na Kommo.";
  if (lido.fechado) return "O negócio já foi fechado na Kommo.";
  if (lido.funilId !== a.funilId) return "O negócio mudou de funil na Kommo.";
  const atual = a.ordem[lido.etapaId];
  const destino = a.ordem[a.paraEtapaId];
  if (atual === undefined || destino === undefined) return "A etapa do negócio não está no funil que o painel conhece.";
  if (destino <= atual) return "O negócio já está nessa etapa, ou adiante dela.";
  return null;
}

/** Os contatos da busca (`GET /contacts?query=`) que são mesmo deste cliente, pelo telefone ou pelo e-mail. */
export function contatosDoCliente(cru: unknown, contato: ContatoNovo): ({ id: number; negocios: number[] } & ReturnType<typeof vendedorDoContato>)[] {
  const lista = ((cru as { _embedded?: { contacts?: unknown[] } } | null)?._embedded?.contacts ?? []) as {
    id?: unknown;
    custom_fields_values?: { field_code?: string; field_name?: string; values?: { value?: unknown }[] }[] | null;
    _embedded?: { leads?: { id?: unknown }[] };
  }[];
  const achados: ({ id: number; negocios: number[] } & ReturnType<typeof vendedorDoContato>)[] = [];
  for (const c of lista) {
    if (!Number.isSafeInteger(Number(c.id))) continue;
    const campos = c.custom_fields_values ?? [];
    const valores = (codigo: string) => campos.filter((f) => f.field_code === codigo).flatMap((f) => (f.values ?? []).map((v) => String(v.value ?? "")));
    const casaTelefone = Boolean(contato.telefone) && valores("PHONE").some((v) => telefoneDoPainel(v) === contato.telefone);
    const casaEmail = Boolean(contato.email) && valores("EMAIL").some((v) => v.trim().toLowerCase() === contato.email);
    if (!casaTelefone && !casaEmail) continue;
    achados.push({ id: Number(c.id), negocios: (c._embedded?.leads ?? []).map((l) => Number(l.id)).filter((n) => Number.isSafeInteger(n)), ...vendedorDoContato(c) });
  }
  return achados;
}

/** O que a busca de contato usa: o número sem o 55, ou o e-mail. */
export function buscaDoContato(contato: ContatoNovo): string | null {
  if (contato.telefone) return contato.telefone.slice(2);
  return contato.email;
}

/** O id do negócio criado, da resposta do `POST /leads/complex` (`[{ id, contact_id }]`). */
export function idDoNegocioCriado(cru: unknown): number | null {
  const primeiro = Array.isArray(cru) ? (cru[0] as { id?: unknown } | undefined) : null;
  const id = Number(primeiro?.id);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}

/** O id da tarefa criada (`{ _embedded: { tasks: [{ id }] } }`). */
export function idDaTarefaCriada(cru: unknown): number | null {
  const id = Number((cru as { _embedded?: { tasks?: { id?: unknown }[] } } | null)?._embedded?.tasks?.[0]?.id);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}

/** Texto curto do erro da Kommo para o registro (sem o corpo inteiro). */
export function erroCurto(e: unknown): { http: number | null; texto: string } {
  const status = typeof (e as { status?: unknown })?.status === "number" ? ((e as { status: number }).status as number) : null;
  const texto = e instanceof Error ? e.message : String(e);
  return { http: status, texto: texto.slice(0, 600) };
}

/** Recusa (a Kommo disse não, 4xx) ou erro (rede, 5xx, sem resposta). */
export function estadoDoErro(http: number | null): "recusada" | "erro" {
  return http !== null && http >= 400 && http < 500 && http !== 429 ? "recusada" : "erro";
}
