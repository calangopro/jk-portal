import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { nomeArrumado } from "./identidade";
import { NOME_DO_TIPO } from "./oportunidades";
import type { OportunidadeDaLista } from "./dados";
import {
  ESPERA, FONTES, JANELAS, KOMMO_MOTIVOS, LIMITE_DA_BASE, RESULTADOS, montarListaDoDia,
  type Candidato, type Chamado, type ContatoDeHoje, type Donos, type Fonte, type FotoDoItem, type ListaDoDia, type Peca, type Reserva, type Resultado, type Vendedor,
} from "./prospeccao";

/**
 * Leitura e escrita da lista do dia (cartão 106, migration 0215).
 *
 * O banco entrega as bases com a sessão da pessoa (a função confere a área
 * `lancar_venda` por dentro) e a conta é `montarListaDoDia`, pura e com teste.
 * As oportunidades com data chegam já calculadas por `lerOportunidades`.
 */

const texto = (v: unknown): string | null => (typeof v === "string" && v.trim() ? v.trim() : null);
const lista = (v: unknown): Record<string, unknown>[] => (Array.isArray(v) ? (v as Record<string, unknown>[]) : []);

function lerDonos(v: unknown): Donos {
  const d = (v ?? {}) as Record<string, unknown>;
  return { ficha: texto(d.ficha), pedido: texto(d.pedido), por_fora: texto(d.por_fora), kommo: texto(d.kommo) };
}

function lerPecas(v: unknown): Peca[] {
  return lista(v).map((p) => ({ pedido: p.pedido == null ? null : Number(p.pedido), dia: String(p.dia ?? ""), nome: texto(p.nome) ?? "", info: texto(p.info) }));
}

export type DadosDaListaDoDia = {
  eu: string | null;
  euNome: string | null;
  /** Gerência e diretoria podem desfazer o contato de qualquer vendedor. */
  verTodos: boolean;
  vendedores: Vendedor[];
  contatosDeHoje: ContatoDeHoje[];
  lista: ListaDoDia;
};

/** As oportunidades com data viram candidatos da lista. Cliente sem telefone fica só na tela por data. */
function dasOportunidades(ops: OportunidadeDaLista[]): Candidato[] {
  return ops.flatMap((o) =>
    o.telefone
      ? [{
          fonte: "oportunidade" as const,
          chave: o.telefone,
          ref: o.ref,
          cliente: o.cliente,
          telefone: o.telefone,
          cidade: o.cidade,
          uf: o.uf,
          donos: { ficha: o.responsavelId },
          tipo: o.tipo,
          ocorrencia: o.ocorrencia,
          emDias: o.emDias,
          titulo: NOME_DO_TIPO[o.tipo],
          motivo: o.motivo,
          oferecer: o.oferecer,
        }]
      : [],
  );
}

/** O que o banco devolveu, já arrumado, antes de montar a lista. */
export type BaseDaListaDoDia = Omit<DadosDaListaDoDia, "lista"> & { hoje: string; candidatos: Candidato[]; fora: string[]; bloqueados: string[]; reservas: Reserva[] };

/**
 * As bases da lista do dia, com as oportunidades com data somadas e as
 * reservas de quem está chamando agora. Erro do banco vira `null`. Quem monta
 * a lista é `listaDoDia`, depois, com o "puxar mais".
 */
export async function lerBaseDaListaDoDia(db: SupabaseClient, hoje: string, oportunidades: OportunidadeDaLista[]): Promise<BaseDaListaDoDia | null> {
  const [{ data, error }, reservasLidas] = await Promise.all([
    db.rpc("base_da_prospeccao", {
      p_hoje: hoje,
      p_espera: ESPERA,
      p_janelas: JANELAS,
      p_kommo_motivos: KOMMO_MOTIVOS,
      p_limite: LIMITE_DA_BASE,
    }),
    // Cartão 121: quem está chamando quem agora. Falha não derruba a lista: ela sai sem as reservas.
    db.rpc("prospeccao_reservas_ativas"),
  ]);
  if (reservasLidas.error) console.error("[prospeccao] prospeccao_reservas_ativas:", reservasLidas.error.message);
  const reservas: Reserva[] = lista(reservasLidas.data).flatMap((r) =>
    texto(r.chave) && texto(r.vendedor) && texto(r.em)
      ? [{ chave: texto(r.chave) as string, vendedor: texto(r.vendedor) as string, em: texto(r.em) as string, dia: texto(r.dia) }]
      : [],
  );
  if (error || !data) {
    if (error) console.error("[prospeccao] base_da_prospeccao:", error.message);
    return null;
  }
  const b = data as Record<string, unknown>;

  const vendedores: Vendedor[] = lista(b.vendedores).flatMap((v) => (texto(v.id) ? [{ id: texto(v.id) as string, nome: texto(v.nome) ?? "Sem nome" }] : []));
  const contatosDeHoje: ContatoDeHoje[] = lista(b.hoje).flatMap((c) => {
    const fonte = c.fonte as Fonte;
    const resultado = c.resultado as Resultado;
    if (!FONTES.includes(fonte) || !RESULTADOS.includes(resultado) || !texto(c.vendedor)) return [];
    return [{
      id: Number(c.id),
      chave: String(c.chave ?? ""),
      fonte,
      tipo: texto(c.tipo),
      ref: String(c.ref ?? ""),
      ocorrencia: texto(c.ocorrencia),
      resultado,
      cliente: texto(c.cliente),
      motivo: texto(c.motivo),
      vendedor: texto(c.vendedor) as string,
      em: String(c.em ?? ""),
    }];
  });

  const daCompra = (fonte: "escada" | "prata_para_ouro") => (c: Record<string, unknown>): Candidato[] => {
    const chave = texto(c.chave);
    const ref = texto(c.ref);
    if (!chave || !ref || !texto(c.dia)) return [];
    return [{
      fonte,
      chave,
      ref,
      cliente: nomeArrumado(texto(c.nome)),
      telefone: texto(c.telefone),
      cidade: nomeArrumado(texto(c.cidade)),
      uf: texto(c.uf),
      donos: lerDonos(c.donos),
      dia: texto(c.dia) as string,
      pecas: lerPecas(c.pecas),
    }];
  };

  const candidatos: Candidato[] = [
    ...dasOportunidades(oportunidades),
    ...lista(b.escada).flatMap(daCompra("escada")),
    ...lista(b.prata).flatMap(daCompra("prata_para_ouro")),
    ...lista(b.contatos).flatMap((c): Candidato[] =>
      texto(c.chave) && texto(c.ref) && texto(c.criado_em)
        ? [{
            fonte: "contato_sem_compra",
            chave: texto(c.chave) as string,
            ref: texto(c.ref) as string,
            cliente: nomeArrumado(texto(c.nome)),
            telefone: texto(c.telefone),
            donos: lerDonos(c.donos),
            criadoEm: texto(c.criado_em) as string,
            momento: texto(c.momento),
            origem: texto(c.origem),
            campanha: texto(c.campanha),
            toque: Number(c.toque) || 1,
            olhou: lista(c.olhou).flatMap((o) => (texto(o.nome) ? [{ nome: texto(o.nome) as string, visitas: Number(o.visitas) || 1 }] : [])),
          }]
        : [],
    ),
    ...lista(b.kommo).flatMap((c): Candidato[] =>
      texto(c.chave) && texto(c.ref) && texto(c.criado_em)
        ? [{
            fonte: "kommo_perdido",
            chave: texto(c.chave) as string,
            ref: texto(c.ref) as string,
            cliente: nomeArrumado(texto(c.nome)),
            telefone: texto(c.telefone),
            donos: lerDonos(c.donos),
            criadoEm: texto(c.criado_em) as string,
            motivoCompra: texto(c.motivo_compra),
            perda: texto(c.perda),
          }]
        : [],
    ),
  ];

  return {
    hoje,
    eu: texto(b.eu),
    euNome: texto(b.eu_nome),
    verTodos: b.ver_todos === true,
    vendedores,
    contatosDeHoje,
    candidatos,
    fora: Array.isArray(b.fora) ? (b.fora as unknown[]).filter((x): x is string => typeof x === "string") : [],
    bloqueados: Array.isArray(b.bloqueados) ? (b.bloqueados as unknown[]).filter((x): x is string => typeof x === "string") : [],
    reservas,
  };
}

/** A lista do dia do time. `extra` é quanto foi puxado a mais hoje. */
export function listaDoDia(base: BaseDaListaDoDia, extra = 0): DadosDaListaDoDia {
  const { hoje, candidatos, fora, bloqueados, reservas, ...resto } = base;
  return {
    ...resto,
    lista: montarListaDoDia({ hoje, eu: base.euNome, euId: base.eu, vendedores: base.vendedores, candidatos, fora, bloqueados, contatosDeHoje: base.contatosDeHoje, reservas, extra }),
  };
}

/**
 * Registra que a pessoa chamou o cliente (cartões 121 e 139): segura o cliente
 * para o time e põe na aba "Chamei" dela, com a fotografia do item. Devolve
 * quem já está chamando, quando é outra pessoa.
 */
export async function reservarContato(db: SupabaseClient, ref: string, item: FotoDoItem | null = null): Promise<{ ok: true } | { ok: false; erro: string; por?: string }> {
  const { data, error } = await db.rpc("prospeccao_reservar", { p_ref: ref, p_item: item });
  if (error) {
    console.error("[prospeccao] prospeccao_reservar:", error.message);
    return { ok: false, erro: "Não deu para avisar o time agora." };
  }
  const r = (data ?? {}) as { ok?: boolean; motivo?: string; por?: string };
  if (r.ok) return { ok: true };
  if (r.motivo === "reservado") return { ok: false, erro: `${r.por ?? "Outra pessoa"} já está chamando este cliente.`, por: r.por };
  return { ok: false, erro: ERRO[r.motivo ?? ""] ?? "Não deu para avisar o time agora." };
}

export type RespostaDoContato = { ok: true; id: number } | { ok: false; erro: string };

const ERRO: Record<string, string> = {
  sem_acesso: "Sua conta não pode registrar contato.",
  nao_encontrado: "Não achei este cliente. Recarregue a lista.",
  dados: "Os dados do contato chegaram incompletos. Recarregue a lista.",
};

export async function registrarContato(
  db: SupabaseClient,
  a: { ref: string; fonte: Fonte; tipo: string | null; ocorrencia: string | null; resultado: Resultado; cliente: string | null; motivo: string | null; nota: string | null },
): Promise<RespostaDoContato> {
  const { data, error } = await db.rpc("prospeccao_registrar", {
    p_ref: a.ref,
    p_fonte: a.fonte,
    p_tipo: a.tipo,
    p_ocorrencia: a.ocorrencia,
    p_resultado: a.resultado,
    p_cliente: a.cliente,
    p_motivo: a.motivo,
    p_nota: a.nota,
  });
  if (error) {
    console.error("[prospeccao] prospeccao_registrar:", error.message);
    return { ok: false, erro: "Não deu para registrar agora. Tente de novo em alguns segundos." };
  }
  const r = (data ?? {}) as { ok?: boolean; id?: number; motivo?: string };
  return r.ok && r.id ? { ok: true, id: Number(r.id) } : { ok: false, erro: ERRO[r.motivo ?? ""] ?? "Não deu para registrar agora." };
}

export async function desfazerContato(db: SupabaseClient, id: number): Promise<{ ok: true } | { ok: false; erro: string }> {
  const { data, error } = await db.rpc("prospeccao_desfazer", { p_id: id });
  if (error) {
    console.error("[prospeccao] prospeccao_desfazer:", error.message);
    return { ok: false, erro: "Não deu para desfazer agora. Tente de novo em alguns segundos." };
  }
  const r = (data ?? {}) as { ok?: boolean; motivo?: string };
  return r.ok ? { ok: true } : { ok: false, erro: r.motivo === "nao_encontrado" ? "Só dá para desfazer o contato de hoje." : ERRO[r.motivo ?? ""] ?? "Não deu para desfazer." };
}

function lerFoto(v: unknown): FotoDoItem | null {
  if (!v || typeof v !== "object") return null;
  const i = v as Record<string, unknown>;
  const fonte = FONTES.find((f) => f === i.fonte);
  if (!fonte) return null;
  return {
    fonte,
    tipo: texto(i.tipo),
    ocorrencia: texto(i.ocorrencia),
    cliente: texto(i.cliente),
    telefone: texto(i.telefone),
    titulo: texto(i.titulo),
    motivo: texto(i.motivo),
    frase: texto(i.frase),
  };
}

/** A aba "Chamei" (cartão 139): quem a pessoa chamou e ainda não registrou. Nulo é falha de leitura. */
export async function lerMeusChamados(db: SupabaseClient): Promise<Chamado[] | null> {
  const { data, error } = await db.rpc("prospeccao_meus_chamados");
  if (error) {
    console.error("[prospeccao] prospeccao_meus_chamados:", error.message);
    return null;
  }
  return lista(data).flatMap((c) =>
    texto(c.chave) && texto(c.ref) && texto(c.em)
      ? [{ chave: texto(c.chave) as string, ref: texto(c.ref) as string, em: texto(c.em) as string, primeiraEm: texto(c.primeira_em) ?? (texto(c.em) as string), item: lerFoto(c.item) }]
      : [],
  );
}

/** "Não chamei": devolve o cliente para a lista do time. */
export async function soltarChamado(db: SupabaseClient, chave: string): Promise<{ ok: true } | { ok: false; erro: string }> {
  const { data, error } = await db.rpc("prospeccao_soltar", { p_chave: chave });
  if (error) {
    console.error("[prospeccao] prospeccao_soltar:", error.message);
    return { ok: false, erro: "Não deu para devolver agora. Tente de novo em alguns segundos." };
  }
  const r = (data ?? {}) as { ok?: boolean; motivo?: string };
  return r.ok ? { ok: true } : { ok: false, erro: r.motivo === "nao_encontrado" ? "Este chamado já saiu da sua aba." : ERRO[r.motivo ?? ""] ?? "Não deu para devolver." };
}
