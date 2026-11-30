import type { Material } from "@/lib/margem/calculo";
import type { CustoDoItem } from "@/lib/margem/dados";

/** Peças pequenas que a lista e a gaveta usam. */

export const reais = (n: number | null) =>
  n === null ? "sem preço" : n.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

/** Ignora o atalho de teclado quando a pessoa está digitando. */
export function digitando(e: KeyboardEvent) {
  const alvo = e.target as HTMLElement | null;
  return Boolean(alvo?.closest("input, textarea, select, [contenteditable=true]"));
}

/**
 * A margem de um produto como a lista e a gaveta precisam. Só chega ao
 * navegador de administrador: para os outros, a página nem calcula.
 */
export type MargemNaLista = {
  custo: number | null;
  detalhe: string | null;
  falta: string | null;
  /** A margem no preço praticado (o da promoção, quando há), depois do anúncio. */
  reais: number | null;
  fracao: number | null;
  /** A mesma margem no preço cheio, para mostrar ao lado quando há promoção. */
  fracaoCheio: number | null;
  descontoMaximo: number | null;
  /** Abaixo da mínima no preço praticado. */
  abaixo: boolean;
  descontoHoje: number | null;
  fracaoHoje: number | null;
  hojePassa: boolean;
  /** Limite de anúncio no preço de hoje (ver lib/margem/calculo.ts). */
  cpaMaximo: number | null;
  cpaEmpate: number | null;
  roasMinimo: number | null;
  material: Material | null;
  familia: string | null;
  gramas: number | null;
  resto: number | null;
  custoFixo: number | null;
};

export const pct = (f: number | null, casas = 0) =>
  f === null ? "" : `${(f * 100).toLocaleString("pt-BR", { maximumFractionDigits: casas })}%`;

/** A margem de um produto no formato da lista e da gaveta (Produtos e a Margem usam a mesma). */
export function paraMargemNaLista(c: CustoDoItem): MargemNaLista {
  return {
    custo: c.custo,
    detalhe: c.detalhe,
    falta: c.falta,
    reais: c.margem?.praticado.reais ?? null,
    fracao: c.margem?.praticado.fracao ?? null,
    fracaoCheio: c.margem?.depois.fracao ?? null,
    descontoMaximo: c.margem?.descontoMaximo ?? null,
    abaixo: c.margem?.abaixoNoPraticado ?? false,
    descontoHoje: c.margem?.descontoHoje ?? null,
    fracaoHoje: c.margem?.depoisHoje?.fracao ?? null,
    hojePassa: c.margem?.hojePassa ?? false,
    cpaMaximo: c.margem?.anuncio.cpaMaximo ?? null,
    cpaEmpate: c.margem?.anuncio.cpaEmpate ?? null,
    roasMinimo: c.margem?.anuncio.roasMinimo ?? null,
    material: c.material,
    familia: c.gravado?.familia ?? null,
    gramas: c.gravado?.gramas ?? null,
    resto: c.gravado?.resto ?? null,
    custoFixo: c.gravado?.custoFixo ?? null,
  };
}
