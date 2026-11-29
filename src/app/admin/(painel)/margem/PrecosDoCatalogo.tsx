"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { Search } from "lucide-react";
import {
  EXPLICA_O_VEREDITO,
  FAIXAS,
  ROTULO_DO_VEREDITO,
  VEREDITOS,
  porcento,
  reais,
  type Alvo,
  type PrecoAvaliado,
  type Veredito,
} from "@/lib/margem/calculo";
import type { Tom } from "@/lib/painel/tons";
import { SeloDeTom } from "../Pecas";

/**
 * O veredito de preço de cada produto (cartão 85). A conta mora em
 * `avaliarCatalogo` (lib/margem/calculo.ts); aqui é só filtro e desenho.
 * A lista vem inteira e filtra no navegador, como a de Produtos.
 */

export type LinhaDePreco = Pick<
  PrecoAvaliado,
  "codigo" | "nome" | "vendidos" | "precoCheio" | "precoHoje" | "margem" | "margemHoje" | "veredito" | "prejuizo" | "precoIdeal" | "diferenca"
>;

export type PrecosParaTela = {
  alvo: Alvo;
  itens: LinhaDePreco[];
  resumo: Record<Veredito, { produtos: number; vendidos: number }> & { prejuizo: { produtos: number; vendidos: number } };
  semCusto: number;
};

const TOM: Record<Veredito, Tom> = { barato: "ruim", bom: "atencao", ideal: "bom", caro: "atencao" };
const POR_VEZ = 60;
const pp = (f: number) => `${Math.round(f * 100)} pontos`;
const semAcento = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");

type Filtro = Veredito | "prejuizo" | "todos";

export function PrecosDoCatalogo({ dados }: { dados: PrecosParaTela }) {
  const { alvo, itens, resumo, semCusto } = dados;
  const [filtro, setFiltro] = useState<Filtro>("todos");
  const [busca, setBusca] = useState("");
  const [soQueVendem, setSoQueVendem] = useState(true);
  const [quantos, setQuantos] = useState(POR_VEZ);

  const lista = useMemo(() => {
    const termos = semAcento(busca.trim()).split(/\s+/).filter(Boolean);
    return itens.filter(
      (i) =>
        (filtro === "todos" || (filtro === "prejuizo" ? i.prejuizo : i.veredito === filtro)) &&
        (!soQueVendem || i.vendidos > 0) &&
        termos.every((t) => semAcento(i.nome).includes(t) || i.codigo === t),
    );
  }, [itens, filtro, busca, soQueVendem]);

  if (alvo.alvo === null) {
    return (
      <section className="glass mt-6 rounded-[20px] p-5" aria-labelledby="precos-titulo">
        <h2 id="precos-titulo" className="text-sm font-semibold text-ink">
          Preço de cada produto
        </h2>
        <p className="mt-1 text-sm text-muted">
          Ainda não há margem ideal para comparar: falta a margem mínima nos parâmetros, e os produtos com custo venderam pouco para o
          painel sugerir uma.
        </p>
      </section>
    );
  }

  const chips: { id: Filtro; rotulo: string; n: number; tom: Tom }[] = [
    { id: "todos", rotulo: "Todos", n: itens.length, tom: "neutro" },
    ...VEREDITOS.map((v) => ({ id: v as Filtro, rotulo: ROTULO_DO_VEREDITO[v], n: resumo[v].produtos, tom: TOM[v] })),
    ...(alvo.pisoDoAnuncio !== null ? [{ id: "prejuizo" as Filtro, rotulo: "Não paga o anúncio", n: resumo.prejuizo.produtos, tom: "ruim" as Tom }] : []),
  ];

  return (
    <section className="glass mt-6 rounded-[20px] p-5" aria-labelledby="precos-titulo">
      <h2 id="precos-titulo" className="text-sm font-semibold text-ink">
        Preço de cada produto
      </h2>
      <p className="mt-1 text-sm text-muted">
        Cada produto com custo comparado com a margem ideal. A margem aqui é antes do anúncio: o que sobra do preço depois da taxa, do
        imposto, das peças, do frete e da embalagem.
      </p>

      <dl className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="min-w-0 rounded-[14px] border border-border bg-white/70 p-4">
          <dt className="text-xs text-muted">Margem ideal</dt>
          <dd className="font-display mt-1 text-2xl text-ink">{porcento(alvo.alvo, 0)}</dd>
          <dd className="text-xs text-muted">
            {alvo.origem === "margem_minima"
              ? "A margem mínima gravada nos parâmetros."
              : `Sugestão do painel: a margem do meio dos produtos com custo, pesada pelas vendas (${alvo.vendasNaSugestao.toLocaleString("pt-BR")} peças), com a raiz para um campeão de vendas não decidir sozinho. Grave a margem mínima nos parâmetros para trocar.`}
          </dd>
        </div>
        <div className="min-w-0 rounded-[14px] border border-border bg-white/70 p-4">
          <dt className="text-xs text-muted">Só para pagar o anúncio</dt>
          <dd className="font-display mt-1 text-2xl text-ink">{alvo.pisoDoAnuncio !== null ? porcento(alvo.pisoDoAnuncio, 0) : "sem dado"}</dd>
          <dd className="text-xs text-muted">A parte do faturamento dos últimos 30 dias que foi para anúncio. Abaixo disso, a venda média não paga o anúncio que a trouxe.</dd>
        </div>
        <div className="min-w-0 rounded-[14px] border border-border bg-white/70 p-4">
          <dt className="text-xs text-muted">Para pagar anúncio e custo fixo</dt>
          <dd className="font-display mt-1 text-2xl text-ink">{alvo.paraPagarTudo !== null ? porcento(alvo.paraPagarTudo, 0) : "sem dado"}</dd>
          <dd className="text-xs text-muted">Com o volume de hoje. Fica como referência: o custo fixo cai por venda quando a loja vende mais, e não depende só do preço.</dd>
        </div>
      </dl>

      <p className="mt-3 text-xs text-muted">
        Premissa das faixas: barato é mais de {pp(FAIXAS.barato)} abaixo do ideal, bom é até {pp(FAIXAS.bom)} abaixo, ideal vai até{" "}
        {pp(FAIXAS.caro)} acima, e caro passa disso. O veredito usa o preço cheio; a promoção de hoje aparece ao lado.
      </p>

      <div className="mt-4 flex flex-wrap gap-2" role="group" aria-label="Filtrar por veredito">
        {chips.map((c) => (
          <button
            key={c.id}
            type="button"
            aria-pressed={filtro === c.id}
            onClick={() => {
              setFiltro(c.id);
              setQuantos(POR_VEZ);
            }}
            className={`rounded-full border px-3 py-1.5 text-xs font-semibold transition ${
              filtro === c.id ? "border-ink bg-ink text-white" : "border-border bg-white/70 text-ink hover:border-ink/40"
            }`}
          >
            {c.rotulo} <span className="opacity-70">{c.n.toLocaleString("pt-BR")}</span>
          </button>
        ))}
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-3">
        <label className="relative min-w-0 flex-1 basis-56">
          <span className="sr-only">Buscar produto</span>
          <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" aria-hidden />
          <input
            type="search"
            value={busca}
            onChange={(e) => {
              setBusca(e.target.value);
              setQuantos(POR_VEZ);
            }}
            placeholder="Nome ou código da Tray"
            className="w-full rounded-[12px] border border-border bg-white py-2 pl-9 pr-3 text-sm text-ink outline-none focus:border-ink"
          />
        </label>
        <label className="flex items-center gap-2 text-sm text-ink">
          <input type="checkbox" checked={soQueVendem} onChange={(e) => setSoQueVendem(e.target.checked)} />
          Só os que já venderam
        </label>
      </div>

      {filtro !== "todos" && filtro !== "prejuizo" ? <p className="mt-3 text-sm text-muted">{EXPLICA_O_VEREDITO[filtro]}</p> : null}

      <ul className="mt-3 grid grid-cols-1 divide-y divide-border/60">
        {lista.slice(0, quantos).map((i) => (
          <li key={i.codigo} className="min-w-0 py-3">
            <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1">
              <Link
                href={`/admin/produtos?p=${i.codigo}`}
                className="min-w-0 flex-1 basis-60 break-words text-sm text-ink hover:text-brand-nav hover:underline"
              >
                {i.nome}
              </Link>
              <span className="flex flex-wrap items-center gap-1.5">
                <SeloDeTom tom={TOM[i.veredito]} titulo={EXPLICA_O_VEREDITO[i.veredito]}>
                  {ROTULO_DO_VEREDITO[i.veredito]}
                </SeloDeTom>
                {i.prejuizo ? <SeloDeTom tom="ruim">Não paga o anúncio</SeloDeTom> : null}
              </span>
            </div>
            <dl className="mt-1.5 grid grid-cols-2 gap-x-4 gap-y-1 text-xs sm:grid-cols-4">
              <div className="min-w-0">
                <dt className="text-muted">Preço cheio</dt>
                <dd className="text-ink">
                  {reais(i.precoCheio)}
                  {i.precoHoje !== null ? <span className="block text-muted">hoje {reais(i.precoHoje)}</span> : null}
                </dd>
              </div>
              <div className="min-w-0">
                <dt className="text-muted">Margem</dt>
                <dd className="text-ink">
                  {porcento(i.margem)}
                  {i.margemHoje !== null ? <span className="block text-muted">hoje {porcento(i.margemHoje)}</span> : null}
                </dd>
              </div>
              <div className="min-w-0">
                <dt className="text-muted">Preço ideal</dt>
                <dd className="text-ink">
                  {i.precoIdeal !== null ? reais(i.precoIdeal) : "sem preço possível"}
                  {i.diferenca !== null && i.veredito !== "ideal" ? (
                    <span className="block text-muted">{i.diferenca > 0 ? `subir ${reais(i.diferenca)}` : `dá para baixar ${reais(-i.diferenca)}`}</span>
                  ) : null}
                </dd>
              </div>
              <div className="min-w-0">
                <dt className="text-muted">Vendidos na loja</dt>
                <dd className="text-ink">{i.vendidos.toLocaleString("pt-BR")}</dd>
              </div>
            </dl>
          </li>
        ))}
      </ul>
      {!lista.length ? <p className="mt-3 text-sm text-muted">Nenhum produto neste filtro.</p> : null}
      {lista.length > quantos ? (
        <button type="button" onClick={() => setQuantos((q) => q + POR_VEZ)} className="mt-3 text-sm font-semibold text-brand-nav hover:underline">
          Mostrar mais ({(lista.length - quantos).toLocaleString("pt-BR")} restantes)
        </button>
      ) : null}
      {semCusto ? (
        <p className="mt-4 text-xs text-muted">
          {semCusto.toLocaleString("pt-BR")} produtos à venda ficam fora porque ainda não têm custo (veja a Cobertura do custo acima).
        </p>
      ) : null}
    </section>
  );
}
