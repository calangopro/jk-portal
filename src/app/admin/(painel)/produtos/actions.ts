"use server";

import { revalidatePath } from "next/cache";
import { avisosDeMargem } from "@/lib/loja/margem-na-edicao";
import { ehAdmin } from "@/lib/auth/acessos";
import { requireArea, requireStaff } from "@/lib/auth/session";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  alterarProdutoNaLoja, fotosAprovadas, lerProdutoNaLoja, levarFotosParaLoja, preverEdicaoDoProduto, preverFotosNaLoja,
  type Previa, type PreviaDeFotos, type Resultado, type ResultadoDeFotos,
} from "@/lib/loja/alterar";
import type { Edicao } from "@/lib/loja/produto";
import { createClient } from "@/lib/supabase/server";
import {
  ErroDeFoto,
  decidirFoto,
  devolverParaFila,
  dispensarProduto,
  fotosDoProduto,
  lerPadroes,
  marcarExportadas,
  pedidosDaPlanilha,
  registrarFotoEnviada,
  salvarPadrao,
  type FotoDoProduto,
  type PedidoComFotos,
} from "@/lib/catalogo/fotos";
import { TIPOS_DE_FOTO, type TipoDeFoto } from "@/lib/catalogo/estados";
import {
  marcaDaReferencia,
  marcarReferencia,
  referenciasDoProduto,
  registrarReferencias,
  type ArquivoDeReferencia,
  type MarcaDaReferencia,
  type ReferenciaDoProduto,
} from "@/lib/catalogo/referencias";

export type SyncState = { erro?: string; ok?: string };

/** Dispara a sincronização manual do catálogo. */
export async function sincronizarAgora(
  _prev: SyncState,
  formData: FormData,
): Promise<SyncState> {
  await requireStaff();

  const { sincronizarCatalogo } = await import("@/lib/tray/sincronizar");
  const { revalidarPrecos } = await import("@/lib/tray/revalidar");
  const r = await sincronizarCatalogo();

  if (r.revalidar) revalidarPrecos();
  revalidatePath("/admin/produtos");

  if (!r.ok) return { erro: r.erro ?? "A sincronização falhou." };

  const partes = [
    `${r.produtos} produtos conferidos`,
    r.alterados > 0 ? `${r.alterados} atualizados` : "nenhum mudou na loja",
    r.desativados > 0 ? `${r.desativados} desativados` : null,
    r.fotosNaLoja ? `${r.fotosNaLoja} fotos novas já na loja` : null,
  ].filter(Boolean);

  const falhas = r.falhas > 0
    ? ` ${r.falhas} não gravaram. Primeiro erro: ${r.primeiroErro ?? "sem detalhe"}.`
    : "";
  const aviso = r.aviso ? ` ${r.aviso}` : "";

  return { ok: `Pronto em ${(r.duracaoMs / 1000).toFixed(1)}s: ${partes.join(", ")}.${falhas}${aviso}` };
}

// ------------------------------------------------------------------ fotos

type Resposta<T = object> = ({ ok: true } & T) | { ok: false; erro: string };

/** Erro de regra vira mensagem; erro inesperado também, sem pilha. */
async function tentar<T extends object>(fn: () => Promise<T>): Promise<Resposta<T>> {
  try {
    return { ok: true, ...(await fn()) };
  } catch (e) {
    const msg = e instanceof ErroDeFoto || e instanceof Error ? e.message : "Algo deu errado.";
    return { ok: false, erro: msg };
  }
}

export async function lerProduto(
  productId: string,
  categoryId: string | null,
): Promise<
  Resposta<{
    fotos: FotoDoProduto[];
    padrao: string;
    padraoDaCategoria: boolean;
    referencias: ReferenciaDoProduto[];
    marca: MarcaDaReferencia;
  }>
> {
  await requireStaff();
  return tentar(async () => {
    const db = await createClient();
    const [fotos, padroes, referencias, marca] = await Promise.all([
      fotosDoProduto(db, productId),
      lerPadroes(db),
      referenciasDoProduto(db, productId),
      marcaDaReferencia(db, productId),
    ]);
    const daCategoria = categoryId ? padroes.porCategoria[categoryId] : undefined;
    return { fotos, padrao: daCategoria?.instrucoes ?? padroes.geral, padraoDaCategoria: Boolean(daCategoria), referencias, marca };
  });
}

export async function registrarFoto(a: {
  productId: string;
  caminho: string;
  largura: number;
  altura: number;
  bytes: number;
  tipo: TipoDeFoto;
}): Promise<Resposta<{ id: string }>> {
  const perfil = await requireStaff();
  return tentar(async () => {
    if (!TIPOS_DE_FOTO.includes(a.tipo)) throw new ErroDeFoto("Tipo de foto desconhecido.");
    const db = await createClient();
    const r = await registrarFotoEnviada(db, { ...a, quem: perfil.id });
    revalidatePath("/admin/produtos");
    return r;
  });
}

/**
 * Aprovar ou recusar é da diretoria (cartão 140): a foto nova só vai para a
 * loja depois que a dona confere que a peça é a mesma. Na recusa, o motivo é
 * obrigatório e dá para anexar fotos da peça de verdade, que o navegador já
 * subiu para o balde; elas ficam ligadas à foto recusada.
 */
export async function decidir(a: {
  fotoId: string;
  aprovar: boolean;
  nota?: string;
  referencias?: ArquivoDeReferencia[];
}): Promise<Resposta> {
  const perfil = await requireStaff();
  return tentar(async () => {
    if (!ehAdmin(perfil.role)) throw new ErroDeFoto("Quem aprova ou recusa a foto nova é a diretoria.");
    const db = await createClient();
    const { productId } = await decidirFoto(db, { fotoId: a.fotoId, aprovar: a.aprovar, nota: a.nota, quem: perfil.id });
    if (!a.aprovar && a.referencias?.length) {
      await registrarReferencias(db, { productId, arquivos: a.referencias, nota: a.nota, fotoId: a.fotoId, quem: perfil.id });
    }
    revalidatePath("/admin/produtos");
    return {};
  });
}

/** Fotos da peça de verdade, mandadas pelo botão "Enviar" do aviso ou pela gaveta. */
export async function enviarReferencias(a: {
  productId: string;
  arquivos: ArquivoDeReferencia[];
  nota?: string;
}): Promise<Resposta<{ registradas: number }>> {
  const perfil = await requireStaff();
  return tentar(async () => {
    const db = await createClient();
    const r = await registrarReferencias(db, { productId: a.productId, arquivos: a.arquivos, nota: a.nota, quem: perfil.id });
    revalidatePath("/admin/produtos");
    return r;
  });
}

/** Liga ou tira o aviso de imagem de referência ruim. */
export async function marcarReferenciaRuim(a: { productId: string; ruim: boolean; nota?: string }): Promise<Resposta> {
  const perfil = await requireStaff();
  return tentar(async () => {
    const db = await createClient();
    await marcarReferencia(db, { productId: a.productId, ruim: a.ruim, nota: a.nota, quem: perfil.id });
    revalidatePath("/admin/produtos");
    return {};
  });
}

export async function dispensar(a: { productId: string; motivo: string }): Promise<Resposta> {
  const perfil = await requireStaff();
  return tentar(async () => {
    const db = await createClient();
    await dispensarProduto(db, a.productId, a.motivo, perfil.id);
    revalidatePath("/admin/produtos");
    return {};
  });
}

export async function devolver(productId: string): Promise<Resposta> {
  const perfil = await requireStaff();
  return tentar(async () => {
    const db = await createClient();
    await devolverParaFila(db, productId, perfil.id);
    revalidatePath("/admin/produtos");
    return {};
  });
}

export async function salvarPadraoDeFoto(a: { categoryId: string | null; instrucoes: string }): Promise<Resposta> {
  const perfil = await requireStaff();
  return tentar(async () => {
    const db = await createClient();
    await salvarPadrao(db, { ...a, quem: perfil.id });
    revalidatePath("/admin/produtos");
    return {};
  });
}

// ------------------------------------------------------------------ planilha

export async function fotosParaPlanilha(): Promise<Resposta<{ pedidos: PedidoComFotos[] }>> {
  await requireStaff();
  return tentar(async () => pedidosDaPlanilha(await createClient()));
}

export async function marcarNaPlanilha(fotoIds: string[]): Promise<Resposta<{ marcadas: number }>> {
  await requireStaff();
  return tentar(async () => {
    const marcadas = await marcarExportadas(await createClient(), fotoIds.slice(0, 5000));
    revalidatePath("/admin/produtos");
    return { marcadas };
  });
}

// ---------------------------------------------------------------------------
// Editar o produto na loja (0065)
// ---------------------------------------------------------------------------
//
// As três ações pedem a área `loja` e sempre falam com a loja da JK. Usam o
// cliente de serviço porque o token da Tray e o registro das alterações não
// abrem para o navegador; quem chega aqui já passou pela conferência da área.

/**
 * O produto como está na loja agora, mais as categorias para escolher. As
 * categorias saem do espelho (`categories`, sincronizado da loja), e não de
 * `GET /categories`: essa rota não está entre as que a Tray homologou.
 */
export async function lerNaLoja(trayId: string) {
  await requireArea("loja");
  const db = createAdminClient();
  const [lido, { data }] = await Promise.all([
    lerProdutoNaLoja(db, "jk", String(trayId)),
    db.from("categories").select("tray_id, name, is_active").not("tray_id", "is", null).order("name"),
  ]);
  if (lido.estado !== "ok") return lido;
  const categorias = (data ?? []).map((c) => ({ id: String(c.tray_id), nome: String(c.name), ativa: c.is_active !== false }));
  return { ...lido, categorias };
}

export async function preverNaLoja(trayId: string, edicao: Edicao): Promise<Previa> {
  const perfil = await requireArea("loja");
  const db = createAdminClient();
  const previa = await preverEdicaoDoProduto(db, { loja: "jk", trayId: String(trayId), edicao, podePreco: ehAdmin(perfil.role) });
  // Cartão 114: preço novo confere a margem, como a campanha. Só preço muda, e só a diretoria muda preço.
  if (previa.estado === "previa" && previa.final && ehAdmin(perfil.role)) {
    const deMargem = await avisosDeMargem(db, String(trayId), previa.final, previa.mudancas).catch((e) => {
      console.error("[produtos] margem na edição:", e instanceof Error ? e.message : e);
      return ["Não deu para conferir a margem do preço novo agora."];
    });
    return { ...previa, avisos: [...deMargem, ...previa.avisos] };
  }
  return previa;
}

export async function gravarNaLoja(trayId: string, edicao: Edicao): Promise<Resultado> {
  const perfil = await requireArea("loja");
  const r = await alterarProdutoNaLoja(createAdminClient(), { loja: "jk", trayId: String(trayId), edicao, podePreco: ehAdmin(perfil.role), quem: perfil.id });
  if (r.estado === "ok") {
    revalidatePath("/admin/produtos");
    revalidatePath("/admin/margem");
  }
  return r;
}

// ---------------------------------------------------------------------------
// Fotos aprovadas direto para a loja
// ---------------------------------------------------------------------------
//
// Mesma regra das ações acima: pedem a área `loja`, falam sempre com a loja da
// JK e levam o nome de quem mandou. O envio espera a Tray mostrar as fotos, e
// por isso a página tem `maxDuration` de 60 segundos.

export async function preverFotosDoProduto(productId: string): Promise<PreviaDeFotos> {
  await requireArea("loja");
  const db = createAdminClient();
  const dados = await fotosAprovadas(db, String(productId));
  if (!dados) return { estado: "nao_achado" };
  return preverFotosNaLoja(db, { loja: "jk", trayId: dados.trayId, fotos: dados.fotos });
}

export async function levarFotosDoProduto(productId: string): Promise<ResultadoDeFotos> {
  const perfil = await requireArea("loja");
  const db = createAdminClient();
  const dados = await fotosAprovadas(db, String(productId));
  if (!dados) return { estado: "nao_achado" };
  const r = await levarFotosParaLoja(db, { loja: "jk", trayId: dados.trayId, fotos: dados.fotos, quem: perfil.id, darBaixa: true });
  if (r.estado === "ok" && r.entraram.length > 0) revalidatePath("/admin/produtos");
  return r;
}
