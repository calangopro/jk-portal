"use client";

import { useState } from "react";
import type { CpaDaMeta, CpaIdeal } from "@/lib/custos/medias";
import type { Parametros } from "@/lib/margem/calculo";
import { CpaIdealDoPeriodo } from "../vendas/SobraDoPeriodo";
import { CartaoDaMeta } from "./CartaoDaMeta";
import { PainelDeAnuncios, type LinhaDeAnuncio } from "./PainelDeAnuncios";

export type ModoDosAnuncios = "meta" | "hoje";

/**
 * A chave Meta | Hoje (cartão 97). "Meta" usa a meta de anúncio e a margem
 * ideal gravadas em Margem; "Hoje" usa o que os últimos 30 dias mediram. A
 * mesma chave vale para o cartão de cima e para a lista dos produtos.
 */
export function TelaDeAnuncios({
  cpa,
  meta,
  linhas,
  parametros,
}: {
  cpa: CpaIdeal | null;
  meta: CpaDaMeta | null;
  linhas: LinhaDeAnuncio[];
  parametros: Parametros;
}) {
  const [modo, setModo] = useState<ModoDosAnuncios>(meta ? "meta" : "hoje");

  return (
    <>
      <div className="mt-6 flex flex-wrap items-center gap-3">
        <div className="flex rounded-full border border-border bg-white p-0.5" role="radiogroup" aria-label="Régua do anúncio">
          {(
            [
              ["meta", "Meta"],
              ["hoje", "Hoje"],
            ] as const
          ).map(([v, r]) => (
            <button
              key={v}
              type="button"
              role="radio"
              aria-checked={modo === v}
              onClick={() => setModo(v)}
              className={`rounded-full px-5 py-1.5 text-sm font-semibold ${modo === v ? "bg-ink text-white" : "text-ink"}`}
            >
              {r}
            </button>
          ))}
        </div>
        <p className="min-w-0 flex-1 text-sm text-muted">
          {modo === "meta"
            ? parametros.anuncioMeta
              ? `A meta: ${Math.round(parametros.anuncioMeta * 100)}% de cada venda para anúncio, guardando a margem ${parametros.margemIdeal != null ? `ideal de ${Math.round(parametros.margemIdeal * 100)}%` : "mínima"}.`
              : "Sem meta de anúncio gravada em Margem."
            : "Hoje: o que os últimos 30 dias mediram, até onde o anúncio pode ir sem prejuízo."}
        </p>
      </div>

      {modo === "meta" ? (
        meta ? (
          <CartaoDaMeta m={meta} />
        ) : (
          <p className="glass mt-6 rounded-[18px] p-5 text-sm text-muted">
            Grave a meta de anúncio em Margem (a parte do faturamento que pode ir para anúncio) para ver esta régua.
          </p>
        )
      ) : cpa ? (
        <CpaIdealDoPeriodo cpa={cpa} />
      ) : null}

      <PainelDeAnuncios linhas={linhas} parametros={parametros} modo={modo} />
    </>
  );
}
