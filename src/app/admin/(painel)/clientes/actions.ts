"use server";

import { revalidatePath } from "next/cache";
import { requireArea } from "@/lib/auth/session";
import { buscarClientes, marcarOportunidade, salvarFicha, type CamposDaFicha, type ResumoDoCliente } from "@/lib/clientes/dados";
import { interpretarBusca, lerRef } from "@/lib/clientes/identidade";
import { lerDataParcial, lerFase, lerTipo } from "@/lib/clientes/oportunidades";
import { FONTES, RESULTADOS, SEM_INTERESSE, type FotoDoItem } from "@/lib/clientes/prospeccao";
import { desfazerContato, registrarContato, reservarContato, soltarChamado, type RespostaDoContato } from "@/lib/clientes/prospeccao-dados";
import { createClient } from "@/lib/supabase/server";

/**
 * As ações da ficha do cliente e das oportunidades.
 *
 * A área é conferida aqui e de novo dentro de cada função do banco, que é quem
 * lê, grava e guarda o nome de quem alterou.
 *
 * A BUSCA É AÇÃO, e não endereço com `?q=`, de propósito: o que se digita ali é
 * nome, telefone ou e-mail de cliente, e endereço fica no histórico do
 * navegador e no registro do servidor.
 */

export type Gravacao = { ok: true } | { ok: false; erro: string };

/** `null`: não deu para ler. Lista vazia: ninguém casou com a busca. */
export async function buscar(q: string): Promise<ResumoDoCliente[] | null> {
  await requireArea("lancar_venda");
  const busca = interpretarBusca(String(q ?? ""));
  if (!busca) return [];
  return buscarClientes(await createClient(), busca);
}

const DATAS = ["aniversario", "aniversario_par", "data_namoro", "data_casamento"] as const;

/**
 * Grava só os campos que vierem. Tudo é conferido de novo aqui, porque o que
 * chega de um componente de cliente é o que o navegador quiser mandar.
 */
export async function salvar(ref: string, campos: CamposDaFicha): Promise<Gravacao> {
  await requireArea("lancar_venda");
  if (!lerRef(ref)) return { ok: false, erro: "Não achei este cliente. Volte para a busca e abra a ficha de novo." };

  const limpo: CamposDaFicha = {};
  if ("fase" in campos) {
    const fase = lerFase(campos.fase);
    if (!fase) return { ok: false, erro: "Escolha uma das fases da lista." };
    limpo.fase = fase;
  }
  for (const campo of DATAS) {
    if (!(campo in campos)) continue;
    const v = campos[campo] ?? null;
    if (v !== null && !lerDataParcial(v)) return { ok: false, erro: "Uma das datas não existe no calendário. Escreva como 12/06 ou 12/06/2024." };
    limpo[campo] = v;
  }
  if ("recusar_data" in campos) {
    if (!lerDataParcial(campos.recusar_data)) return { ok: false, erro: "Não deu para recusar esta data." };
    limpo.recusar_data = campos.recusar_data;
  }
  if ("par_nome" in campos) limpo.par_nome = String(campos.par_nome ?? "").trim().slice(0, 120) || null;
  if ("anotacoes" in campos) limpo.anotacoes = String(campos.anotacoes ?? "").trim().slice(0, 2000) || null;
  if ("responsavel_id" in campos) limpo.responsavel_id = campos.responsavel_id ? String(campos.responsavel_id) : null;
  if (Object.keys(limpo).length === 0) return { ok: true };

  const r = await salvarFicha(await createClient(), ref, limpo);
  if (r.ok) {
    revalidatePath(`/admin/clientes/${ref}`);
    revalidatePath("/admin/clientes");
    revalidatePath("/admin/oportunidades");
    revalidatePath("/admin");
  }
  return r;
}

/** "Já falei", "não vale" ou desfazer (reabrir) uma ocorrência de oportunidade. */
export async function marcar(ref: string, tipo: string, ocorrencia: string, decisao: string): Promise<Gravacao> {
  await requireArea("lancar_venda");
  const t = lerTipo(tipo);
  if (!lerRef(ref) || !t || !/^\d{4}-\d{2}-\d{2}$/.test(ocorrencia) || (decisao !== "falei" && decisao !== "nao_vale" && decisao !== "reaberta")) {
    return { ok: false, erro: "Não deu para marcar: os dados da oportunidade chegaram incompletos." };
  }
  const r = await marcarOportunidade(await createClient(), { ref, tipo: t, ocorrencia, decisao });
  if (r.ok) {
    revalidatePath("/admin/oportunidades");
    revalidatePath(`/admin/clientes/${ref}`);
    revalidatePath("/admin");
  }
  return r;
}

// ------------------------------------------------- a lista do dia (cartão 106)

/** O resultado de um contato feito pela lista do dia. Volta o id, que é o que permite desfazer. */
export async function registrarContatoDaLista(a: {
  ref: string; fonte: string; tipo: string | null; ocorrencia: string | null; resultado: string; cliente: string | null; motivo: string | null;
  /** Cartão 139: só "Sem interesse", que é uma conversa ("falei") anotada. */
  nota?: string | null;
}): Promise<RespostaDoContato> {
  await requireArea("lancar_venda");
  const fonte = FONTES.find((f) => f === a.fonte);
  const resultado = RESULTADOS.find((r) => r === a.resultado);
  const ref = String(a.ref ?? "");
  if (!fonte || !resultado || !(/^k[1-9]\d{0,15}$/.test(ref) || lerRef(ref))) {
    return { ok: false, erro: "Os dados do contato chegaram incompletos. Recarregue a lista." };
  }
  const tipo = fonte === "oportunidade" ? lerTipo(a.tipo) : null;
  const ocorrencia = fonte === "oportunidade" && /^\d{4}-\d{2}-\d{2}$/.test(String(a.ocorrencia ?? "")) ? String(a.ocorrencia) : null;
  if (fonte === "oportunidade" && (!tipo || !ocorrencia)) return { ok: false, erro: "Os dados da oportunidade chegaram incompletos." };
  const r = await registrarContato(await createClient(), {
    ref,
    fonte,
    tipo,
    ocorrencia,
    resultado,
    cliente: String(a.cliente ?? "").slice(0, 160) || null,
    motivo: String(a.motivo ?? "").slice(0, 300) || null,
    nota: resultado === "falei" && a.nota === SEM_INTERESSE ? SEM_INTERESSE : null,
  });
  if (r.ok) {
    revalidatePath("/admin/oportunidades");
    revalidatePath("/admin");
  }
  return r;
}

/**
 * Cartões 121 e 139: quem tocou em "Chamar no WhatsApp" segura o cliente, para
 * outro vendedor não chamar junto, e o cliente vai para a aba "Chamei" dela.
 * O item é a fotografia do que a tela mostrou; o banco limita cada campo.
 */
export async function reservarContatoDaLista(ref: string, item?: FotoDoItem | null): Promise<{ ok: true } | { ok: false; erro: string; por?: string }> {
  await requireArea("lancar_venda");
  const r = String(ref ?? "");
  if (!(/^k[1-9]\d{0,15}$/.test(r) || lerRef(r))) return { ok: false, erro: "Não achei este cliente." };
  const resposta = await reservarContato(await createClient(), r, item && FONTES.includes(item.fonte) ? item : null);
  if (resposta.ok) revalidatePath("/admin/oportunidades");
  return resposta;
}

/** Cartão 139: "Não chamei", o cliente volta para a lista do time. */
export async function soltarChamadoDaLista(chave: string): Promise<Gravacao> {
  await requireArea("lancar_venda");
  const c = String(chave ?? "").slice(0, 200);
  if (!c) return { ok: false, erro: "Não achei este chamado." };
  const r = await soltarChamado(await createClient(), c);
  if (r.ok) revalidatePath("/admin/oportunidades");
  return r;
}

export async function desfazerContatoDaLista(id: number): Promise<Gravacao> {
  await requireArea("lancar_venda");
  if (!Number.isSafeInteger(id) || id <= 0) return { ok: false, erro: "Não achei este contato." };
  const r = await desfazerContato(await createClient(), id);
  if (r.ok) {
    revalidatePath("/admin/oportunidades");
    revalidatePath("/admin");
  }
  return r;
}

/**
 * Cartão 107: "Fui eu que vendi" a partir da lista do dia, para o pedido do
 * site de um cliente que a pessoa chamou. A porta é a mesma da gaveta e dos
 * pedidos do site (`pedido_marcar_vendedor`), que confere tudo de novo.
 */
export async function marcarPedidoComoMeu(numero: number): Promise<Gravacao> {
  await requireArea("lancar_venda");
  if (!Number.isSafeInteger(numero) || numero <= 0) return { ok: false, erro: "Não achei este pedido." };
  const { data, error } = await (await createClient()).rpc("pedido_marcar_vendedor", { p_numero: numero });
  if (error) {
    console.error("[clientes] pedido_marcar_vendedor:", error.message);
    return { ok: false, erro: "Não deu para marcar agora. Tente de novo em alguns segundos." };
  }
  const r = (data ?? {}) as { ok?: boolean; erro?: string };
  if (!r.ok) return { ok: false, erro: r.erro ?? "Não deu para marcar agora." };
  revalidatePath("/admin/oportunidades");
  revalidatePath("/admin/pedidos-do-site");
  revalidatePath("/admin");
  return { ok: true };
}
