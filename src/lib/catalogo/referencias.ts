import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { ErroDeFoto, acharProduto } from "./fotos";

/**
 * Fotos da peça de verdade e a marca de referência ruim (cartão 140).
 *
 * Mesma ideia do núcleo das fotos novas: as portas (gaveta, lista, recusa e
 * conector) chamam daqui, e a regra mora uma vez só.
 *
 * A foto real sobe do navegador direto para o balde `media` (foto de celular
 * passa de 1 MB, o teto de uma Server Action) e aqui só se confere o caminho e
 * se registra. O caminho é sempre `referencias/<código da Tray>/...jpg`.
 */

/** Uma foto real vale mesmo pequena (é base de leitura, não vai para a loja), mas não miniatura. */
export const LADO_MINIMO_DA_REFERENCIA = 400;

/** Quantas fotos reais por envio. */
export const FOTOS_POR_ENVIO = 8;

export type ReferenciaDoProduto = {
  id: string;
  url: string;
  largura: number | null;
  altura: number | null;
  nota: string | null;
  fotoId: string | null;
  enviadaPor: string | null;
  criadaEm: string;
};

export type ArquivoDeReferencia = { caminho: string; largura: number; altura: number; bytes: number };

export type MarcaDaReferencia = {
  ruim: boolean;
  nota: string | null;
  por: string | null;
  em: string | null;
};

export async function referenciasDoProduto(db: SupabaseClient, productId: string): Promise<ReferenciaDoProduto[]> {
  const { data, error } = await db
    .from("produto_referencias")
    .select("id, url, largura, altura, nota, foto_id, enviada_por, criada_em")
    .eq("product_id", productId)
    .order("criada_em", { ascending: false });
  if (error) throw new ErroDeFoto(`Não deu para ler as fotos reais: ${error.message}`);
  const linhas = data ?? [];
  const pessoas = Array.from(new Set(linhas.map((l) => l.enviada_por).filter(Boolean))) as string[];
  const nomes = new Map<string, string>();
  if (pessoas.length) {
    const { data: perfis } = await db.from("profiles").select("id, full_name, email").in("id", pessoas);
    for (const p of perfis ?? []) nomes.set(p.id, p.full_name || p.email || "Alguém da equipe");
  }
  return linhas.map((l) => ({
    id: l.id,
    url: l.url,
    largura: l.largura,
    altura: l.altura,
    nota: l.nota,
    fotoId: l.foto_id,
    enviadaPor: l.enviada_por ? (nomes.get(l.enviada_por) ?? null) : null,
    criadaEm: l.criada_em,
  }));
}

/** Os endereços das fotos reais de vários produtos de uma vez (a fila do conector). */
export async function urlsDasReferencias(db: SupabaseClient, productIds: string[]): Promise<Map<string, string[]>> {
  const mapa = new Map<string, string[]>();
  if (!productIds.length) return mapa;
  const { data, error } = await db
    .from("produto_referencias")
    .select("product_id, url")
    .in("product_id", productIds)
    .order("criada_em", { ascending: false });
  if (error) throw new ErroDeFoto(`Não deu para ler as fotos reais: ${error.message}`);
  for (const l of data ?? []) mapa.set(l.product_id, [...(mapa.get(l.product_id) ?? []), l.url]);
  return mapa;
}

export async function marcaDaReferencia(db: SupabaseClient, productId: string): Promise<MarcaDaReferencia> {
  const { data } = await db
    .from("produto_foto_fila")
    .select("referencia_ruim, referencia_nota, referencia_por, referencia_em")
    .eq("product_id", productId)
    .maybeSingle();
  if (!data?.referencia_ruim) return { ruim: false, nota: null, por: null, em: null };
  let por: string | null = null;
  if (data.referencia_por) {
    const { data: p } = await db.from("profiles").select("full_name, email").eq("id", data.referencia_por).maybeSingle();
    por = p?.full_name || p?.email || null;
  }
  return { ruim: true, nota: data.referencia_nota, por, em: data.referencia_em };
}

/**
 * Registra as fotos reais que o navegador já subiu. Confere cada caminho (o
 * navegador escolhe o nome, então pode mandar qualquer coisa) e o tamanho.
 * `fotoId` liga as fotos à recusa que elas explicam.
 */
export async function registrarReferencias(
  db: SupabaseClient,
  a: { productId: string; arquivos: ArquivoDeReferencia[]; nota?: string | null; fotoId?: string | null; quem: string | null },
): Promise<{ registradas: number }> {
  if (!a.arquivos.length) return { registradas: 0 };
  if (a.arquivos.length > FOTOS_POR_ENVIO) throw new ErroDeFoto(`Mande no máximo ${FOTOS_POR_ENVIO} fotos por vez.`);
  const produto = await acharProduto(db, a.productId);
  const prefixo = `referencias/${produto.tray_id}/`;
  for (const f of a.arquivos) {
    if (!f.caminho.startsWith(prefixo) || !f.caminho.endsWith(".jpg") || f.caminho.includes("..")) {
      throw new ErroDeFoto("Caminho de arquivo inesperado para este produto.");
    }
    if (Math.max(f.largura, f.altura) < LADO_MINIMO_DA_REFERENCIA) {
      throw new ErroDeFoto(`Uma das fotos tem ${f.largura} x ${f.altura} px. Para dar para ler a peça, mande de pelo menos ${LADO_MINIMO_DA_REFERENCIA} px.`);
    }
  }
  if (a.fotoId) {
    const { data: foto } = await db.from("produto_fotos").select("product_id").eq("id", a.fotoId).maybeSingle();
    if (!foto || foto.product_id !== produto.id) throw new ErroDeFoto("A foto recusada não é deste produto.");
  }
  const nota = a.nota?.trim().slice(0, 500) || null;
  const { error } = await db.from("produto_referencias").insert(
    a.arquivos.map((f) => ({
      product_id: produto.id,
      url: db.storage.from("media").getPublicUrl(f.caminho).data.publicUrl,
      storage_path: f.caminho,
      largura: f.largura,
      altura: f.altura,
      bytes: f.bytes,
      nota,
      foto_id: a.fotoId ?? null,
      enviada_por: a.quem,
    })),
  );
  if (error) throw new ErroDeFoto(`As fotos subiram, mas não deu para registrar: ${error.message}`);
  return { registradas: a.arquivos.length };
}

/**
 * Liga ou tira a marca de referência ruim. Só as colunas da marca: a linha da
 * fila que já existe mantém o estado, e a que nasce aqui nasce "falta".
 */
export async function marcarReferencia(
  db: SupabaseClient,
  a: { productId: string; ruim: boolean; nota?: string | null; quem: string },
): Promise<void> {
  const nota = a.nota?.trim().slice(0, 500) || null;
  if (a.ruim && (!nota || nota.length < 3)) {
    throw new ErroDeFoto("Diga o que não dá para ver na foto (ex.: não dá para contar as pedras).");
  }
  const { error } = await db.from("produto_foto_fila").upsert(
    {
      product_id: a.productId,
      referencia_ruim: a.ruim,
      referencia_nota: a.ruim ? nota : null,
      referencia_por: a.quem,
      referencia_em: new Date().toISOString(),
    },
    { onConflict: "product_id" },
  );
  if (error) throw new ErroDeFoto(error.message);
}
