import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { lerChaves } from "@/lib/leads/chaves";
import { lerLojasFisicas, lerOportunidades } from "@/lib/clientes/dados";
import { hojeEmSaoPaulo } from "@/lib/vendas/periodo";
import { clienteDaKommo, type PedirKommo } from "./cliente";
import { escreverNaKommo, type ResultadoDaEscrita } from "./escrever";
import {
  CHAVES_DA_RECUPERACAO,
  CHAVES_DO_POS_VENDA,
  POR_RODADA,
  TAREFA_ATE_DIAS,
  dentroDoHorario,
  decidirPosVenda,
  decidirRecuperacao,
  decidirSeguimento,
  decidirSac,
  decidirTarefa,
  ehAutomacao,
  lerFila,
  telefoneDoPainel,
  type Acao,
  type CandidatoDePosVenda,
  type CandidatoDeRecuperacao,
  type CandidatoDeSac,
  type CandidatoDeSeguimento,
  type Configuracao,
  type IdDaAutomacao,
  type NegocioDoEspelho,
} from "./automacoes-regra";

/**
 * O passo "o painel avisa a Kommo" (cartão 49, 0173): roda depois da leitura
 * do espelho, na rotina de dez em dez minutos. Junta os eventos das automações
 * LIGADAS (`kommo_avisos_candidatos`), decide pela conta pura
 * (`automacoes-regra.ts`) e manda cada escrita pelo caminho único
 * (`escrever.ts`).
 *
 * Rodar duas vezes não escreve duas vezes: a chave única de `kommo_escritas`
 * é a trava, e o que já tem escrita nem chega a ser tentado
 * (`kommo_escritas_feitas`). Não lança: erro aqui não derruba a leitura.
 *
 * `pedir` existe para o teste passar um cliente de mentira; sem ele, a rodada
 * usa a chave da Kommo.
 */

export type ResultadoDosAvisos = { ligadas: number; feitas: number; desistiu: number; falhas: number; detalhe: string };

type ConfigCrua = {
  id: string;
  funil_id: number | null;
  etapa_id: number | null;
  etapas: Configuracao["etapas"] | null;
  responsavel_id: number | null;
  espera_min: number;
  limite_por_hora: number;
};

type Candidatos = {
  automacoes?: ConfigCrua[];
  etapas?: { funil_id: number; id: number; ordem: number }[];
  recuperacao?: CandidatoDeRecuperacao[];
  /** Pedido pago e cancelado depois (0261): só vem quando a etapa dele está escolhida. */
  recuperacao_pago_cancelado?: CandidatoDeRecuperacao[];
  /** Os negócios que a recuperação criou e seguem abertos (0262): segundo contato, ganho, perdido. */
  recuperacao_seguimento?: CandidatoDeSeguimento[];
  /** O motivo de perda "Sem retorno" da conta, pelo nome. */
  motivo_sem_retorno?: number | null;
  pos_venda?: CandidatoDePosVenda[];
  sac?: CandidatoDeSac[];
};

const num = (v: unknown): number | null => (v === null || v === undefined || v === "" || !Number.isFinite(Number(v)) ? null : Number(v));

function lerConfig(c: ConfigCrua): Configuracao | null {
  if (!ehAutomacao(c.id)) return null;
  const etapas: Configuracao["etapas"] = {};
  for (const m of [...CHAVES_DO_POS_VENDA, ...CHAVES_DA_RECUPERACAO]) {
    const v = num(c.etapas?.[m]);
    if (v !== null) etapas[m] = v;
  }
  return {
    id: c.id,
    funilId: num(c.funil_id),
    etapaId: num(c.etapa_id),
    etapas,
    responsavelId: num(c.responsavel_id),
    esperaMin: Number(c.espera_min ?? 0),
    limitePorHora: Number(c.limite_por_hora ?? 10),
  };
}

function lerNegocioDoEspelho(n: unknown): NegocioDoEspelho | null {
  const x = n as Partial<Record<keyof NegocioDoEspelho, unknown>> | null;
  if (!x || num(x.id) === null || num(x.funil_id) === null || num(x.etapa_id) === null) return null;
  return { id: Number(x.id), funil_id: Number(x.funil_id), etapa_id: Number(x.etapa_id), responsavel_id: num(x.responsavel_id), ordem: num(x.ordem) };
}

function lerSeguimento(s: CandidatoDeSeguimento): CandidatoDeSeguimento {
  const pago = s.pago && num(s.pago.pedido) !== null ? { pedido: Number(s.pago.pedido), total: num(s.pago.total), quando: String(s.pago.quando) } : null;
  const ajudou = s.ajudou && s.ajudou.em ? { usuario_id: num(s.ajudou.usuario_id), nome: s.ajudou.nome ?? null, em: String(s.ajudou.em), por: String(s.ajudou.por ?? "") } : null;
  return { ...s, negocio_id: Number(s.negocio_id), etapa_id: Number(s.etapa_id), pedido_ref: Number(s.pedido_ref), criado_em: String(s.criado_em), pago, ajudou };
}

export async function rodarAvisosDaKommo(db: SupabaseClient, opcoes: { pedir?: PedirKommo; prazoMs?: number; agora?: Date } = {}): Promise<ResultadoDosAvisos> {
  const prazo = Date.now() + (opcoes.prazoMs ?? 12_000);
  const vazio = { ligadas: 0, feitas: 0, desistiu: 0, falhas: 0 };

  const { data, error } = await db.rpc("kommo_avisos_candidatos");
  if (error) {
    console.error("[kommo/avisos] candidatos:", error.message);
    return { ...vazio, falhas: 1, detalhe: `candidatos: ${error.message}` };
  }
  const cru = (data ?? {}) as Candidatos;
  const configs = new Map<IdDaAutomacao, Configuracao>();
  for (const c of cru.automacoes ?? []) {
    const lida = lerConfig(c);
    if (lida) configs.set(lida.id, lida);
  }
  if (configs.size === 0) return { ...vazio, detalhe: "nenhuma automação ligada" };

  let pedir = opcoes.pedir;
  if (!pedir) {
    const chave = (await lerChaves(db)).kommo;
    if (!chave) return { ...vazio, ligadas: configs.size, detalhe: "sem chave da Kommo" };
    pedir = clienteDaKommo(chave);
  }

  // A ordem de cada etapa, por funil (para o pós-venda andar só para a frente).
  const ordemPorFunil = new Map<number, Record<number, number>>();
  for (const e of cru.etapas ?? []) {
    const m = ordemPorFunil.get(Number(e.funil_id)) ?? {};
    m[Number(e.id)] = Number(e.ordem);
    ordemPorFunil.set(Number(e.funil_id), m);
  }

  const acoes: Acao[] = [];
  let rec = configs.get("recuperacao");
  if (rec) {
    // A fila dos vendedores (0263) mora fora dos candidatos: a configuração e o nome de cada vendedor.
    const [cfg, usuarios] = await Promise.all([
      db.from("kommo_automacoes").select("fila").eq("id", "recuperacao").maybeSingle(),
      db.from("kommo_usuarios").select("id, nome, ativo"),
    ]);
    if (cfg.error || usuarios.error) {
      // Sem saber a fila, o negócio cairia no responsável errado: a recuperação espera a próxima rodada.
      console.error("[kommo/avisos] fila da recuperação:", cfg.error?.message ?? usuarios.error?.message);
      rec = undefined;
    } else if (cfg.data?.fila) {
      rec = { ...rec, fila: lerFila(cfg.data.fila, (usuarios.data ?? []).map((u) => ({ id: Number(u.id), nome: String(u.nome ?? ""), ativo: u.ativo === true }))) ?? { membros: [], foraDoHorario: null, funilDono: null } };
    }
  }
  // Fora das 9h às 20h a recuperação não escreve: o caso continua candidato e sai na primeira rodada da manhã.
  // Ordem (as três dividem o teto da rodada e o da hora): o pago e cancelado, que é o caso mais sensível;
  // depois o seguimento dos negócios abertos (segundo contato no dia seguinte, ganho, perdido); por último os casos novos.
  const agora = opcoes.agora ?? new Date();
  if (rec && dentroDoHorario(agora)) {
    const doCaso = (c: CandidatoDeRecuperacao) =>
      decidirRecuperacao({ ...c, valor: num(c.valor), pedido: Number(c.pedido), tentativas: Number(c.tentativas ?? 1), pago: c.pago === true }, rec);
    for (const c of cru.recuperacao_pago_cancelado ?? []) {
      const a = doCaso(c);
      if (a) acoes.push(a);
    }
    for (const s of cru.recuperacao_seguimento ?? []) {
      const a = decidirSeguimento(lerSeguimento(s), rec, agora, num(cru.motivo_sem_retorno));
      if (a) acoes.push(a);
    }
    for (const c of cru.recuperacao ?? []) {
      const a = doCaso(c);
      if (a) acoes.push(a);
    }
  }
  const pos = configs.get("pos_venda");
  if (pos && pos.funilId !== null) {
    const ordem = ordemPorFunil.get(pos.funilId) ?? {};
    for (const p of cru.pos_venda ?? []) {
      const a = decidirPosVenda(
        { ...p, pedido: Number(p.pedido), negocio: lerNegocioDoEspelho(p.negocio), do_pedido: lerNegocioDoEspelho(p.do_pedido), total: num(p.total), quantidade: num(p.quantidade) },
        pos,
        ordem,
      );
      if (a) acoes.push(a);
    }
  }
  const sac = configs.get("sac");
  if (sac) for (const c of cru.sac ?? []) {
    const a = decidirSac({ ...c, caso: Number(c.caso), pedido: num(c.pedido), no_sac: lerNegocioDoEspelho(c.no_sac) }, sac);
    if (a) acoes.push(a);
  }
  const tarefas = configs.get("tarefas");
  if (tarefas) {
    try {
      acoes.push(...(await acoesDasTarefas(db, tarefas)));
    } catch (e) {
      console.error("[kommo/avisos] tarefas:", e);
    }
  }
  if (!acoes.length) return { ...vazio, ligadas: configs.size, detalhe: `${configs.size} ${configs.size === 1 ? "ligada" : "ligadas"}, nada novo` };

  // O que já tem escrita nem chega a ser tentado (a reserva também recusaria, mas custaria uma ida ao banco por evento).
  const { data: feitas } = await db.rpc("kommo_escritas_feitas", { p_chaves: acoes.map((a) => a.chave) });
  const jaFeitas = new Set((feitas ?? []) as string[]);
  const novas = acoes.filter((a, i) => !jaFeitas.has(a.chave) && acoes.findIndex((b) => b.chave === a.chave) === i);

  const porAutomacao: Record<string, number> = {};
  const contagem = { ...vazio, ligadas: configs.size };
  const paradas = new Set<string>();
  for (const a of novas) {
    if (Date.now() > prazo) break;
    if (paradas.has(a.automacao) || (porAutomacao[a.automacao] ?? 0) >= POR_RODADA) continue;
    porAutomacao[a.automacao] = (porAutomacao[a.automacao] ?? 0) + 1;
    let r: ResultadoDaEscrita;
    try {
      r = await escreverNaKommo(db, pedir, a);
    } catch (e) {
      console.error("[kommo/avisos] escrever", a.chave, e);
      contagem.falhas++;
      continue;
    }
    if (r.estado === "pulada") {
      // Desligada, sem autor ou no teto: o resto desta automação também não passa nesta rodada.
      if (r.motivo !== "ja") paradas.add(a.automacao);
      porAutomacao[a.automacao]--;
      continue;
    }
    if (r.estado === "ok") contagem.feitas++;
    else if (r.estado === "desistiu") contagem.desistiu++;
    else contagem.falhas++;
  }
  const partes = [
    contagem.feitas ? `${contagem.feitas} ${contagem.feitas === 1 ? "escrita" : "escritas"}` : null,
    contagem.desistiu ? `${contagem.desistiu} sem escrever (a Kommo mudou)` : null,
    contagem.falhas ? `${contagem.falhas} com erro` : null,
  ].filter(Boolean);
  return { ...contagem, detalhe: `${configs.size} ${configs.size === 1 ? "ligada" : "ligadas"}${partes.length ? `: ${partes.join(", ")}` : ", nada novo"}` };
}

async function acoesDasTarefas(db: SupabaseClient, cfg: Configuracao): Promise<Acao[]> {
  const hoje = hojeEmSaoPaulo();
  const dados = await lerOportunidades(db, hoje, TAREFA_ATE_DIAS, await lerLojasFisicas(), "kommo_avisos_base_de_oportunidades");
  if (!dados?.lista.length) return [];
  const telefones = [...new Set(dados.lista.map((o) => telefoneDoPainel(o.telefone)).filter((t): t is string => Boolean(t)))];
  if (!telefones.length) return [];
  const { data, error } = await db.rpc("kommo_avisos_negocios_por_telefone", { p_telefones: telefones, p_funil: cfg.funilId });
  if (error) {
    console.error("[kommo/avisos] negócios por telefone:", error.message);
    return [];
  }
  const porTelefone = (data ?? {}) as Record<string, unknown>;
  const acoes: Acao[] = [];
  for (const o of dados.lista) {
    const t = telefoneDoPainel(o.telefone);
    if (!t) continue;
    const a = decidirTarefa(o, lerNegocioDoEspelho(porTelefone[t]), cfg, hoje);
    if (a) acoes.push(a);
  }
  return acoes;
}
