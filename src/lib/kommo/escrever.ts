import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { PedirKommo } from "./cliente";
import {
  camposParaKommo,
  corpoDaNota,
  corpoDoNegocioDoBalcao,
  lerDefinicoes,
  type DefinicaoDeCampo,
  buscaDoContato,
  contatosDoCliente,
  corpoDaTarefa,
  corpoDoMovimento,
  corpoDoNegocio,
  corpoDoSeguimento,
  motivoParaNaoSeguir,
  erroCurto,
  escolherVendedor,
  estadoDoErro,
  textoDaEscolha,
  idDaTarefaCriada,
  idDoNegocioCriado,
  lerNegocio,
  motivoParaNaoMover,
  type Acao,
} from "./automacoes-regra";

/**
 * O ÚNICO caminho por onde o painel escreve na Kommo (cartão 49, 0173).
 *
 * Criar ou mover negócio pode disparar o Salesbot da etapa e mandar WhatsApp
 * para cliente de verdade. Por isso cada escrita segue os mesmos passos, nesta
 * ordem, no molde de `src/lib/loja/alterar.ts`:
 *
 *   1. RESERVA no banco (`kommo_escrita_reservar`): confere que a automação
 *      está ligada, que quem ligou continua diretoria ativa (é o AUTOR da
 *      escrita; sem autor, nada é gravado), o teto por hora e que este evento
 *      nunca foi escrito (a chave única). Daqui em diante a chave está gasta:
 *      o que falhar NÃO é tentado de novo sozinho;
 *   2. LÊ na Kommo AGORA (o espelho pode ter dez minutos de atraso): o negócio
 *      a mover, o negócio da tarefa, ou o contato do cliente e os negócios
 *      dele;
 *   3. CONFERE contra essa leitura e desiste quando não vale mais (negócio
 *      fechado, já adiante, cliente já com negócio aberto no funil);
 *   4. GRAVA só o que muda;
 *   5. LÊ DE NOVO e confere que ficou como pedido;
 *   6. TERMINA o registro com o antes, o pedido, o depois e a resposta, inclusive
 *      a recusa da Kommo.
 *
 * `pedir` é o cliente da Kommo (`clienteDaKommo`), ou um de mentira no teste.
 * Rotina nenhuma chama a Kommo com POST ou PATCH por outro arquivo: o teste
 * `verificar:kommo` confere.
 */

export type ResultadoDaEscrita =
  | { estado: "pulada"; motivo: "desligada" | "sem_autor" | "ja" | "teto" | "dados" | "banco" }
  | { estado: "ok" | "desistiu" | "recusada" | "erro"; id: number; negocioId: number | null; detalhe: string | null };

type Registro = { antes: unknown; pedido: unknown; depois: unknown; http: number | null; erro: string | null; negocioId: number | null };

async function terminar(db: SupabaseClient, id: number, estado: "ok" | "desistiu" | "recusada" | "erro", r: Registro): Promise<void> {
  const { error } = await db.rpc("kommo_escrita_terminar", {
    p_id: id,
    p_estado: estado,
    p_negocio: r.negocioId,
    p_antes: r.antes ?? null,
    p_pedido: r.pedido ?? null,
    p_depois: r.depois ?? null,
    p_http: r.http,
    p_erro: r.erro,
  });
  if (error) console.error("[kommo/escrever] escrita feita e não registrada:", id, error.message);
}

export async function escreverNaKommo(db: SupabaseClient, pedir: PedirKommo, a: Acao): Promise<ResultadoDaEscrita> {
  const { data: reserva, error: semReserva } = await db.rpc("kommo_escrita_reservar", {
    p_chave: a.chave,
    p_automacao: a.automacao,
    // O negócio do balcão (0201) é "criar_negocio" no registro: só a regra de montar muda.
    // O seguimento da recuperação (cartão 151) é "mover_negocio" no registro.
    p_acao: a.tipo === "criar_negocio_balcao" ? "criar_negocio" : a.tipo === "seguir_negocio" ? "mover_negocio" : a.tipo,
    p_cliente: a.cliente,
    p_referencia: a.referencia,
    p_rotulo: a.rotulo,
    p_negocio: a.tipo === "criar_negocio" || a.tipo === "criar_negocio_balcao" ? null : a.negocioId,
  });
  if (semReserva) {
    console.error("[kommo/escrever] reservar:", semReserva.message);
    return { estado: "pulada", motivo: "banco" };
  }
  const r = (reserva ?? {}) as { ok?: boolean; id?: number; motivo?: string; feita_por?: string };
  if (!r.ok || !r.id || !r.feita_por) {
    const motivo = (["desligada", "sem_autor", "ja", "teto", "dados"].includes(r.motivo ?? "") ? r.motivo : "dados") as "desligada";
    return { estado: "pulada", motivo };
  }
  const id = r.id;
  const fim = async (estado: "ok" | "desistiu" | "recusada" | "erro", reg: Registro): Promise<ResultadoDaEscrita> => {
    await terminar(db, id, estado, reg);
    return { estado, id, negocioId: reg.negocioId, detalhe: reg.erro };
  };

  // ---- seguimento da recuperação (fase 2 do cartão 151)
  if (a.tipo === "seguir_negocio") return seguirNegocio(pedir, a, fim);

  // ---- mover negócio
  if (a.tipo === "mover_negocio") {
    let antes;
    try {
      antes = lerNegocio(await pedir<unknown>(`/api/v4/leads/${a.negocioId}`));
    } catch (e) {
      const { http, texto } = erroCurto(e);
      return fim(http === 404 ? "desistiu" : "erro", { antes: null, pedido: null, depois: null, http, erro: http === 404 ? "O negócio não existe mais na Kommo." : texto, negocioId: a.negocioId });
    }
    const motivo = motivoParaNaoMover(a, antes);
    if (motivo) return fim("desistiu", { antes, pedido: null, depois: null, http: null, erro: motivo, negocioId: a.negocioId });
    const corpo = corpoDoMovimento(a);
    try {
      await pedir(`/api/v4/leads/${a.negocioId}`, { metodo: "PATCH", corpo });
    } catch (e) {
      const { http, texto } = erroCurto(e);
      return fim(estadoDoErro(http), { antes, pedido: corpo, depois: null, http, erro: texto, negocioId: a.negocioId });
    }
    let depois;
    try {
      depois = lerNegocio(await pedir<unknown>(`/api/v4/leads/${a.negocioId}`));
    } catch {
      depois = null;
    }
    if (!depois || depois.funilId !== a.funilId || depois.etapaId !== a.paraEtapaId) {
      return fim("erro", { antes, pedido: corpo, depois, http: 200, erro: "A Kommo aceitou, mas o negócio não ficou na etapa pedida.", negocioId: a.negocioId });
    }
    return fim("ok", { antes, pedido: corpo, depois, http: 200, erro: null, negocioId: a.negocioId });
  }

  // ---- tarefa
  if (a.tipo === "criar_tarefa") {
    let antes;
    try {
      antes = lerNegocio(await pedir<unknown>(`/api/v4/leads/${a.negocioId}`));
    } catch (e) {
      const { http, texto } = erroCurto(e);
      return fim(http === 404 ? "desistiu" : "erro", { antes: null, pedido: null, depois: null, http, erro: http === 404 ? "O negócio não existe mais na Kommo." : texto, negocioId: a.negocioId });
    }
    if (!antes || antes.apagado || antes.fechado) {
      return fim("desistiu", { antes, pedido: null, depois: null, http: null, erro: "O negócio já foi fechado na Kommo.", negocioId: a.negocioId });
    }
    // O responsável é o de AGORA, lido na Kommo; o do espelho pode ter mudado.
    const acao = { ...a, responsavelId: antes.responsavelId ?? a.responsavelId };
    const corpo = corpoDaTarefa(acao);
    let resposta;
    try {
      resposta = await pedir<unknown>("/api/v4/tasks", { metodo: "POST", corpo });
    } catch (e) {
      const { http, texto } = erroCurto(e);
      return fim(estadoDoErro(http), { antes, pedido: corpo, depois: null, http, erro: texto, negocioId: a.negocioId });
    }
    const tarefa = idDaTarefaCriada(resposta);
    let depois: unknown = null;
    if (tarefa) {
      try {
        depois = await pedir<unknown>(`/api/v4/tasks/${tarefa}`);
      } catch {
        depois = null;
      }
    }
    const confere = (depois as { entity_id?: unknown } | null)?.entity_id;
    if (!tarefa || Number(confere) !== a.negocioId) {
      return fim("erro", { antes, pedido: corpo, depois: depois ?? resposta, http: 200, erro: "A Kommo respondeu, mas a tarefa não apareceu no negócio.", negocioId: a.negocioId });
    }
    return fim("ok", { antes, pedido: corpo, depois: { tarefa, ...(depois as object) }, http: 200, erro: null, negocioId: a.negocioId });
  }

  // ---- criar negócio (o do balcão tem caminho próprio, logo abaixo)
  if (a.tipo === "criar_negocio_balcao") return criarDoBalcao(pedir, a, fim);
  const busca = buscaDoContato(a.contato);
  let contatos: ReturnType<typeof contatosDoCliente> = [];
  let abertos: NonNullable<ReturnType<typeof lerNegocio>>[] = [];
  let defs: DefinicaoDeCampo[] = [];
  const comCampos = Boolean(a.negocio.campos && Object.keys(a.negocio.campos).length);
  try {
    if (busca) {
      const achados = await pedir<unknown>("/api/v4/contacts", { busca: new URLSearchParams({ query: busca, with: "leads", limit: "50" }) });
      contatos = contatosDoCliente(achados, a.contato);
    }
    const ids = [...new Set(contatos.flatMap((c) => c.negocios))].slice(0, 50);
    if (ids.length) {
      const q = new URLSearchParams({ limit: "50" });
      ids.forEach((n, i) => q.append(`filter[id][${i}]`, String(n)));
      const lidos = await pedir<{ _embedded?: { leads?: unknown[] } }>("/api/v4/leads", { busca: q });
      abertos = (lidos?._embedded?.leads ?? [])
        .map(lerNegocio)
        .filter((n): n is NonNullable<typeof n> => Boolean(n && !n.apagado && !n.fechado));
    }
  } catch (e) {
    const { http, texto } = erroCurto(e);
    return fim("erro", { antes: null, pedido: null, depois: null, http, erro: `Não deu para ler o contato na Kommo antes de criar: ${texto}`, negocioId: null });
  }
  const funilDoNegocio = a.negocio.funilId;
  const abertosNoFunil = abertos.filter((n) => n.funilId === funilDoNegocio).map((n) => n.id);
  const antes: Record<string, unknown> = { contatos: contatos.map((c) => c.id), abertos_no_funil: abertosNoFunil };
  // O pago e cancelado (cartão 151) cria mesmo assim: é outro assunto, e desistir aqui gastaria o caso para sempre.
  if (abertosNoFunil.length && !a.mesmoComAberto) {
    return fim("desistiu", { antes, pedido: null, depois: null, http: null, erro: "O cliente já tem negócio aberto nesse funil.", negocioId: abertosNoFunil[0] });
  }

  // A fila dos vendedores (cartão 151): o responsável sai da leitura de AGORA (o contato e os negócios dele) e da vez guardada.
  let escolha: { id: number | null; por: "whats" | "campo" | "fila" | "fora" | "ninguem" } | null = null;
  let responsavel = a.negocio.responsavelId;
  const fila = a.fila;
  if (fila) {
    const { data: ultimo, error: semVez } = await db.rpc("kommo_fila_ultimo", { p_fila: a.automacao });
    if (semVez) {
      return fim("erro", { antes, pedido: null, depois: null, http: null, erro: `Não deu para ler a vez da fila: ${semVez.message}`, negocioId: null });
    }
    const vendedor = escolherVendedor(fila, {
      interno: contatos.some((c) => c.interno),
      donosNoFunil: fila.funilDono === null ? [] : abertos.filter((n) => n.funilId === fila.funilDono && n.responsavelId !== null).map((n) => n.responsavelId!),
      campoVendedor: contatos.find((c) => c.campoVendedor)?.campoVendedor ?? null,
      ultimo: ultimo === null || ultimo === undefined ? null : Number(ultimo),
      agora: new Date(),
    });
    if ("desistir" in vendedor) return fim("desistiu", { antes, pedido: null, depois: null, http: null, erro: vendedor.desistir, negocioId: null });
    escolha = vendedor;
    antes.vendedor = vendedor;
    responsavel = vendedor.id;
  }
  // Os campos vão pelo id: a lista da Kommo diz qual é o id de cada nome. Se a
  // lista não vier, o negócio sai sem campos (a nota leva tudo), em vez de o
  // caso se perder por uma falha passageira.
  let semCampos: string | null = null;
  if (comCampos) {
    try {
      defs = await lerCampos(pedir);
    } catch (e) {
      semCampos = `Os campos não foram preenchidos: a lista de campos da Kommo não veio (${erroCurto(e).texto}).`;
    }
  }
  const { valores, faltaram } = comCampos && !semCampos ? camposParaKommo(a.negocio.campos!, defs) : { valores: [], faltaram: [] as string[] };
  // Mais de um contato com o mesmo telefone: usa o primeiro, e o registro guarda todos.
  const corpo = corpoDoNegocio({ ...a, negocio: { ...a.negocio, responsavelId: responsavel } }, contatos[0]?.id ?? null, valores);
  let resposta;
  try {
    resposta = await pedir<unknown>("/api/v4/leads/complex", { metodo: "POST", corpo });
  } catch (e) {
    const { http, texto } = erroCurto(e);
    return fim(estadoDoErro(http), { antes, pedido: corpo, depois: null, http, erro: texto, negocioId: null });
  }
  const criado = idDoNegocioCriado(resposta);
  let depois = null;
  if (criado) {
    try {
      depois = lerNegocio(await pedir<unknown>(`/api/v4/leads/${criado}`));
    } catch {
      depois = null;
    }
  }
  if (!criado || !depois || depois.funilId !== a.negocio.funilId) {
    return fim("erro", { antes, pedido: corpo, depois: depois ?? resposta, http: 200, erro: "A Kommo respondeu, mas o negócio criado não pôde ser conferido.", negocioId: criado });
  }
  // A vez só anda quando o negócio foi criado pela vez (quem já atendia o cliente não gasta a vez).
  let vez: string | null = null;
  if (escolha?.por === "fila" && escolha.id !== null) {
    const { error } = await db.rpc("kommo_fila_marcar", { p_fila: a.automacao, p_usuario: escolha.id });
    if (error) vez = `A vez da fila não foi guardada (${error.message}): o próximo pode cair na mesma pessoa.`;
  }
  let nota: string | null = null;
  if (a.nota) {
    try {
      await pedir("/api/v4/leads/notes", { metodo: "POST", corpo: corpoDaNota(criado, a.nota) });
    } catch (e) {
      nota = `A nota com o motivo não entrou: ${erroCurto(e).texto}`;
    }
  }
  const tarefa = a.tarefa ? await criarTarefaDoAviso(pedir, criado, a.tarefa, depois.responsavelId ?? responsavel) : null;
  const escolhido = escolha?.id ?? null;
  const nomeDoVendedor = escolhido !== null ? fila?.membros.find((m) => m.id === escolhido)?.nome ?? `o usuário ${escolhido}` : null;
  const aviso =
    [
      escolha ? textoDaEscolha(nomeDoVendedor, escolha.por) : null,
      abertosNoFunil.length ? `O cliente já tinha negócio aberto nesse funil (${abertosNoFunil.join(", ")}); este foi criado à parte.` : null,
      semCampos,
      faltaram.length ? `Campos que a Kommo não tem: ${faltaram.join(", ")}.` : null,
      nota,
      tarefa,
      vez,
    ].filter(Boolean).join(" ") || null;
  return fim("ok", { antes, pedido: corpo, depois: comCampos ? { ...depois, campos_faltaram: faltaram } : depois, http: 200, erro: aviso, negocioId: criado });
}

type Fim = (estado: "ok" | "desistiu" | "recusada" | "erro", reg: Registro) => Promise<ResultadoDaEscrita>;

/** As definições dos campos de negócio, lidas uma vez a cada dez minutos (a lista quase nunca muda). */
let definicoes: { em: number; lista: DefinicaoDeCampo[] } | null = null;
async function lerCampos(pedir: PedirKommo): Promise<DefinicaoDeCampo[]> {
  if (definicoes && Date.now() - definicoes.em < 600_000) return definicoes.lista;
  const lista = lerDefinicoes(await pedir<unknown>("/api/v4/leads/custom_fields", { busca: new URLSearchParams({ limit: "250" }) }));
  definicoes = { em: Date.now(), lista };
  return lista;
}
/**
 * O negócio de recuperação anda ou fecha: lê na Kommo, confere que ninguém
 * mexeu (`motivoParaNaoSeguir`), grava etapa, valor, motivo, responsável,
 * campos e tags num PATCH só, lê de novo e deixa a nota. O ganho não fecha sem
 * o "Pedido Tray": sem ele, a venda do negócio ganho entraria no painel como
 * venda por fora e contaria o dinheiro duas vezes.
 */
async function seguirNegocio(pedir: PedirKommo, a: Extract<Acao, { tipo: "seguir_negocio" }>, fim: Fim): Promise<ResultadoDaEscrita> {
  let antes;
  try {
    antes = lerNegocio(await pedir<unknown>(`/api/v4/leads/${a.negocioId}`));
  } catch (e) {
    const { http, texto } = erroCurto(e);
    return fim(http === 404 ? "desistiu" : "erro", { antes: null, pedido: null, depois: null, http, erro: http === 404 ? "O negócio não existe mais na Kommo." : texto, negocioId: a.negocioId });
  }
  const motivo = motivoParaNaoSeguir(a, antes);
  if (motivo) return fim("desistiu", { antes, pedido: null, depois: null, http: null, erro: motivo, negocioId: a.negocioId });

  let valores: unknown[] = [];
  let faltaram: string[] = [];
  if (a.campos && Object.keys(a.campos).length) {
    try {
      ({ valores, faltaram } = camposParaKommo(a.campos, await lerCampos(pedir)));
    } catch (e) {
      faltaram = Object.keys(a.campos);
      if ("Pedido Tray" in a.campos) {
        return fim("erro", { antes, pedido: null, depois: null, http: null, erro: `Não fechou: a lista de campos da Kommo não veio, e o ganho precisa do Pedido Tray (${erroCurto(e).texto}).`, negocioId: a.negocioId });
      }
    }
    if (faltaram.includes("Pedido Tray")) {
      return fim("erro", { antes, pedido: null, depois: null, http: null, erro: "Não fechou: a Kommo não tem o campo Pedido Tray, e o ganho precisa dele.", negocioId: a.negocioId });
    }
  }
  const corpo = corpoDoSeguimento(a, valores);
  try {
    await pedir(`/api/v4/leads/${a.negocioId}`, { metodo: "PATCH", corpo });
  } catch (e) {
    const { http, texto } = erroCurto(e);
    return fim(estadoDoErro(http), { antes, pedido: corpo, depois: null, http, erro: texto, negocioId: a.negocioId });
  }
  let depois;
  try {
    depois = lerNegocio(await pedir<unknown>(`/api/v4/leads/${a.negocioId}`));
  } catch {
    depois = null;
  }
  if (!depois || depois.funilId !== a.funilId || depois.etapaId !== a.paraEtapaId) {
    return fim("erro", { antes, pedido: corpo, depois, http: 200, erro: "A Kommo respondeu, mas o negócio não ficou na etapa pedida.", negocioId: a.negocioId });
  }
  let nota: string | null = null;
  if (a.nota) {
    try {
      await pedir("/api/v4/leads/notes", { metodo: "POST", corpo: corpoDaNota(a.negocioId, a.nota) });
    } catch (e) {
      nota = `A nota não entrou: ${erroCurto(e).texto}`;
    }
  }
  const tarefa = a.tarefa ? await criarTarefaDoAviso(pedir, a.negocioId, a.tarefa, depois.responsavelId) : null;
  const aviso = [faltaram.length ? `Campos que ficaram de fora: ${faltaram.join(", ")}.` : null, nota, tarefa].filter(Boolean).join(" ") || null;
  return fim("ok", { antes, pedido: corpo, depois, http: 200, erro: aviso, negocioId: a.negocioId });
}

/**
 * A tarefa que avisa o vendedor (cartão 151): sem robô nas etapas, é ela que
 * diz que chegou cliente para chamar. Falhar não desfaz o negócio: devolve a
 * frase para o registro, ou null quando entrou.
 */
async function criarTarefaDoAviso(pedir: PedirKommo, negocioId: number, t: { texto: string; prazoMin: number }, responsavelId: number | null): Promise<string | null> {
  const prazo = Math.floor(Date.now() / 1000) + t.prazoMin * 60;
  try {
    await pedir("/api/v4/tasks", { metodo: "POST", corpo: corpoDaTarefa({ texto: t.texto, prazo, negocioId, responsavelId }) });
    return null;
  } catch (e) {
    return `A tarefa para o vendedor não entrou: ${erroCurto(e).texto}`;
  }
}

/** Para o teste: esquece a lista guardada, para a próxima escrita ler de novo. */
export function esquecerCamposDaKommo(): void {
  definicoes = null;
}

/**
 * O pedido ou o lead do balcão (cartão 72): acha o contato pelo telefone, lê
 * os campos da Kommo para trocar nome por id, cria o negócio com campos e
 * tags, confere lendo de novo e deixa a nota com o resumo. A nota que falha
 * não desfaz o negócio: fica escrito no registro.
 */
async function criarDoBalcao(pedir: PedirKommo, a: Extract<Acao, { tipo: "criar_negocio_balcao" }>, fim: Fim): Promise<ResultadoDaEscrita> {
  const busca = buscaDoContato(a.contato);
  let contatos: { id: number; negocios: number[] }[] = [];
  let abertosNoFunil: number[] = [];
  let defs: DefinicaoDeCampo[] = [];
  try {
    if (busca) {
      const achados = await pedir<unknown>("/api/v4/contacts", { busca: new URLSearchParams({ query: busca, with: "leads", limit: "50" }) });
      contatos = contatosDoCliente(achados, a.contato);
    }
    const ids = a.desistirSeAberto ? [...new Set(contatos.flatMap((c) => c.negocios))].slice(0, 50) : [];
    if (ids.length) {
      const q = new URLSearchParams({ limit: "50" });
      ids.forEach((n, i) => q.append(`filter[id][${i}]`, String(n)));
      const lidos = await pedir<{ _embedded?: { leads?: unknown[] } }>("/api/v4/leads", { busca: q });
      abertosNoFunil = (lidos?._embedded?.leads ?? [])
        .map(lerNegocio)
        .filter((n): n is NonNullable<typeof n> => Boolean(n && !n.apagado && !n.fechado && n.funilId === a.negocio.funilId))
        .map((n) => n.id);
    }
    defs = await lerCampos(pedir);
  } catch (e) {
    const { http, texto } = erroCurto(e);
    return fim("erro", { antes: null, pedido: null, depois: null, http, erro: `Não deu para ler a Kommo antes de criar: ${texto}`, negocioId: null });
  }
  const antes = { contatos: contatos.map((c) => c.id), abertos_no_funil: abertosNoFunil };
  if (abertosNoFunil.length) {
    return fim("desistiu", { antes, pedido: null, depois: null, http: null, erro: "O cliente já tem negócio aberto nesse funil.", negocioId: abertosNoFunil[0] });
  }
  const { valores, faltaram } = camposParaKommo(a.negocio.campos, defs);
  const corpo = corpoDoNegocioDoBalcao(a, contatos[0]?.id ?? null, valores);
  let resposta;
  try {
    resposta = await pedir<unknown>("/api/v4/leads/complex", { metodo: "POST", corpo });
  } catch (e) {
    const { http, texto } = erroCurto(e);
    return fim(estadoDoErro(http), { antes, pedido: corpo, depois: null, http, erro: texto, negocioId: null });
  }
  const criado = idDoNegocioCriado(resposta);
  let depois = null;
  if (criado) {
    try {
      depois = lerNegocio(await pedir<unknown>(`/api/v4/leads/${criado}`));
    } catch {
      depois = null;
    }
  }
  if (!criado || !depois || depois.funilId !== a.negocio.funilId) {
    return fim("erro", { antes, pedido: corpo, depois: depois ?? resposta, http: 200, erro: "A Kommo respondeu, mas o negócio criado não pôde ser conferido.", negocioId: criado });
  }
  let nota: string | null = null;
  try {
    await pedir("/api/v4/leads/notes", { metodo: "POST", corpo: corpoDaNota(criado, a.nota) });
  } catch (e) {
    nota = `A nota com o resumo não entrou: ${erroCurto(e).texto}`;
  }
  const aviso = [faltaram.length ? `Campos que a Kommo não tem: ${faltaram.join(", ")}.` : null, nota].filter(Boolean).join(" ") || null;
  return fim("ok", { antes, pedido: corpo, depois: { ...depois, campos_faltaram: faltaram }, http: 200, erro: aviso, negocioId: criado });
}
