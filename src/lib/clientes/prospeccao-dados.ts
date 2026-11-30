import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { nomeArrumado } from "./identidade";
import { NOME_DO_TIPO } from "./oportunidades";
import type { OportunidadeDaLista } from "./dados";
import {
  ESPERA, FONTES, JANELAS, KOMMO_MOTIVOS, LIMITE_DA_BASE, RESULTADOS, montarListaDoDia,
  type Candidato, type ContatoDeHoje, type Donos, type Fonte, type ListaDoDia, type Peca, type Resultado, type Vendedor,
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
  /** Gerência e diretoria veem a lista de todos os vendedores. */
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

/** O que o banco devolveu, já arrumado, antes de dividir entre os vendedores. */
export type BaseDaListaDoDia = Omit<DadosDaListaDoDia, "lista"> & { hoje: string; candidatos: Candidato[]; fora: string[]; bloqueados: string[] };

/**
 * As bases da lista do dia, com as oportunidades com data somadas. Erro do
 * banco vira `null`. Quem divide é `listaDoDia`, depois, porque o "puxar mais"
 * depende de qual lista está aberta.
 */
export async function lerBaseDaListaDoDia(db: SupabaseClient, hoje: string, oportunidades: OportunidadeDaLista[]): Promise<BaseDaListaDoDia | null> {
  const { data, error } = await db.rpc("base_da_prospeccao", {
    p_hoje: hoje,
    p_espera: ESPERA,
    p_janelas: JANELAS,
    p_kommo_motivos: KOMMO_MOTIVOS,
    p_limite: LIMITE_DA_BASE,
  });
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
  };
}

/** A lista de cada vendedor. `extra` é quanto cada um puxou a mais hoje. */
export function listaDoDia(base: BaseDaListaDoDia, extra: Record<string, number> = {}): DadosDaListaDoDia {
  const { hoje, candidatos, fora, bloqueados, ...resto } = base;
  return {
    ...resto,
    lista: montarListaDoDia({ hoje, eu: base.euNome, vendedores: base.vendedores, candidatos, fora, bloqueados, contatosDeHoje: base.contatosDeHoje, extra }),
  };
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
