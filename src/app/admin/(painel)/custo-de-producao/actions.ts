"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { GRUPOS, SETORES, type Grupo, type Setor, type Tipo } from "@/lib/custo-de-producao/conta";

const TELA = "/admin/custo-de-producao";

/** "1.234,56", "1234,56" e "1234.56" viram número. Vazio ou inválido vira nulo. */
function numero(v: FormDataEntryValue | null): number | null {
  const s = String(v ?? "").replace(/[R$%\s]/g, "");
  if (!s) return null;
  const n = Number(s.includes(",") ? s.replace(/\./g, "").replace(",", ".") : s);
  return Number.isFinite(n) && n >= 0 ? n : null;
}

const dinheiro = (v: FormDataEntryValue | null) => {
  const n = numero(v);
  return n === null ? null : Math.round(n * 100) / 100;
};

/** "8", "8,33" e "8.33" (em porcento) viram fração com quatro casas. Acima do teto, nulo. */
function fracao(v: FormDataEntryValue | null, tetoEmPorcento = 100): number | null {
  const n = numero(v);
  return n === null || n > tetoEmPorcento ? null : Math.round(n * 100) / 10000;
}

const texto = (v: FormDataEntryValue | null, max: number) => String(v ?? "").trim().slice(0, max) || null;

/**
 * Cria ou altera um gasto. Com `id`, altera; sem, cria.
 *
 * Só administrador: a tela já barra, e a RLS de `custo_producao_gastos` barra
 * de novo quem chamar a ação direto.
 *
 * O que não combina é acertado aqui, e não deixado para a conta adivinhar:
 * gasto "a cada peça" é sempre da fábrica, inteiro e sem benefício, e encargo
 * só existe em gasto do grupo Pessoas.
 */
export async function salvarGasto(formData: FormData): Promise<void> {
  const perfil = await requireAdmin();

  const nome = texto(formData.get("nome"), 120);
  const grupo = String(formData.get("grupo") ?? "") as Grupo;
  const tipo = String(formData.get("tipo") ?? "") as Tipo;
  const valor = dinheiro(formData.get("valor"));
  if (!nome || nome.length < 2 || valor === null) return;
  if (!GRUPOS.some((g) => g.chave === grupo) || (tipo !== "mensal" && tipo !== "por_peca")) return;

  const porPeca = tipo === "por_peca";
  const setor = porPeca ? "fabrica" : (String(formData.get("setor") ?? "") as Setor);
  if (!SETORES.some((s) => s.chave === setor)) return;

  // Campo de parte vazio é o gasto inteiro; preenchido errado (acima de 100) não grava.
  const parteDigitada = String(formData.get("parte") ?? "").trim();
  const parte = porPeca || !parteDigitada ? 1 : fracao(parteDigitada);
  if (parte === null) return;

  const linha = {
    nome,
    setor,
    grupo,
    tipo,
    valor,
    beneficios: porPeca ? 0 : (dinheiro(formData.get("beneficios")) ?? 0),
    com_encargos: !porPeca && grupo === "pessoas" && formData.get("com_encargos") === "on",
    parte,
    confirmado: formData.get("confirmado") === "on",
    fonte: texto(formData.get("fonte"), 300),
    observacao: texto(formData.get("observacao"), 500),
    atualizado_por: perfil.id,
    atualizado_em: new Date().toISOString(),
  };

  const db = await createClient();
  const id = String(formData.get("id") ?? "");
  const { error } = id
    ? await db.from("custo_producao_gastos").update(linha).eq("id", id)
    : await db.from("custo_producao_gastos").insert({ ...linha, criado_por: perfil.id });
  if (error) console.error("[custo-de-producao] salvarGasto:", error.message);

  revalidatePath(TELA);
}

/** Desativa ou reativa. Gasto não se apaga: o histórico do que a fábrica já custou fica. */
export async function ligarGasto(formData: FormData): Promise<void> {
  const perfil = await requireAdmin();
  const id = String(formData.get("id") ?? "");
  if (!id) return;
  const db = await createClient();
  const { error } = await db
    .from("custo_producao_gastos")
    .update({ ativo: formData.get("ativo") === "sim", atualizado_por: perfil.id, atualizado_em: new Date().toISOString() })
    .eq("id", id);
  if (error) console.error("[custo-de-producao] ligarGasto:", error.message);
  revalidatePath(TELA);
}

/**
 * Grava as peças por mês, os encargos e a perda de metal. Campo vazio apaga o
 * valor (a conta trata como zero, e sem peças por mês a tela não mostra custo
 * por peça). Campo preenchido errado não grava nada.
 */
export async function salvarParametrosDaProducao(formData: FormData): Promise<void> {
  const perfil = await requireAdmin();

  const lido = (nome: string, ler: (v: FormDataEntryValue | null) => number | null) => {
    const cru = String(formData.get(nome) ?? "").trim();
    return { vazio: !cru, valor: ler(cru) };
  };
  const campos = {
    pecas_por_mes: lido("pecas_por_mes", dinheiro),
    encargo_fgts: lido("encargo_fgts", fracao),
    encargo_decimo_terceiro: lido("encargo_decimo_terceiro", fracao),
    encargo_ferias: lido("encargo_ferias", fracao),
    encargo_outros: lido("encargo_outros", (v) => fracao(v, 200)),
    perda_de_metal: lido("perda_de_metal", fracao),
  };
  if (Object.values(campos).some((c) => !c.vazio && c.valor === null)) return;

  const db = await createClient();
  const { error } = await db
    .from("custo_producao_parametros")
    .update({
      ...Object.fromEntries(Object.entries(campos).map(([k, c]) => [k, c.valor])),
      atualizado_por: perfil.id,
      atualizado_em: new Date().toISOString(),
    })
    .eq("id", true);
  if (error) console.error("[custo-de-producao] salvarParametrosDaProducao:", error.message);
  revalidatePath(TELA);
}
