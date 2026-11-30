"use client";

import Link from "next/link";
import { useEffect, useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ChevronDown, ExternalLink, Loader2, Search } from "lucide-react";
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
import { EditarNaLoja } from "../produtos/EditarNaLoja";
import { MargemNaGaveta } from "../produtos/MargemNaGaveta";
import { CravacaoNaGaveta } from "./CravacaoNaGaveta";
import { gravarNaLoja, lerNaLoja, preverNaLoja } from "../produtos/actions";
import { abrirProdutoNaMargem, salvarParametrosDeCusto, type ProdutoNaMargem } from "./actions";

/**
 * O veredito de preço de cada produto (cartões 85 e 89). A conta mora em
 * `avaliarCatalogo` (lib/margem/calculo.ts); aqui é filtro, desenho e a
 * edição sem sair da tela: tocar no produto abre a conta aberta, o custo e o
 * preço na loja (o MESMO formulário da gaveta de Produtos). Gravar recarrega a
 * página, e o veredito sai de novo com o número novo.
 */

export type LinhaDePreco = Pick<
  PrecoAvaliado,
  "id" | "codigo" | "foto" | "modelo" | "url" | "nome" | "vendidos" | "precoCheio" | "precoHoje" | "precoPraticado" | "margem" | "margemCheio" | "veredito" | "prejuizo" | "abaixoDaMinima" | "precoIdeal" | "diferenca" | "regra" | "margemDoOuro" | "metal"
>;

export type PrecosParaTela = {
  alvo: Alvo;
  itens: LinhaDePreco[];
  resumo: Record<Veredito, { produtos: number; vendidos: number }> & {
    prejuizo: { produtos: number; vendidos: number };
    abaixoDaMinima: { produtos: number; vendidos: number };
  };
  semCusto: number;
};

/** Para a tela de exemplo do Como usar, que não tem sessão: o produto aberto já vem pronto, no lugar da ação do servidor. */
export type AcoesDeExemplo = { produto: ProdutoNaMargem };

const TOM: Record<Veredito, Tom> = { barato: "ruim", bom: "atencao", ideal: "bom", caro: "atencao" };
const POR_VEZ = 60;
const pp = (f: number) => `${Math.round(f * 100)} pontos`;
const semAcento = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");

type Filtro = Veredito | "prejuizo" | "minima" | "todos";

export function PrecosDoCatalogo({ dados, exemplo }: { dados: PrecosParaTela; exemplo?: AcoesDeExemplo }) {
  const { alvo, itens, resumo, semCusto } = dados;
  const [filtro, setFiltro] = useState<Filtro>("todos");
  const [busca, setBusca] = useState("");
  const [soQueVendem, setSoQueVendem] = useState(true);
  const [quantos, setQuantos] = useState(POR_VEZ);
  const [aberto, setAberto] = useState<string | null>(null);

  const lista = useMemo(() => {
    const termos = semAcento(busca.trim()).split(/\s+/).filter(Boolean);
    return itens.filter(
      (i) =>
        (filtro === "todos" || (filtro === "prejuizo" ? i.prejuizo : filtro === "minima" ? i.abaixoDaMinima : i.veredito === filtro)) &&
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

  const chips: { id: Filtro; rotulo: string; n: number }[] = [
    { id: "todos", rotulo: "Todos", n: itens.length },
    ...VEREDITOS.map((v) => ({ id: v as Filtro, rotulo: ROTULO_DO_VEREDITO[v], n: resumo[v].produtos })),
    ...(alvo.minima !== null ? [{ id: "minima" as Filtro, rotulo: "Abaixo da mínima", n: resumo.abaixoDaMinima.produtos }] : []),
    ...(resumo.prejuizo.produtos ? [{ id: "prejuizo" as Filtro, rotulo: "Não paga o anúncio", n: resumo.prejuizo.produtos }] : []),
  ];

  return (
    <section className="glass mt-6 rounded-[20px] p-5" aria-labelledby="precos-titulo">
      <h2 id="precos-titulo" className="text-sm font-semibold text-ink">
        Preço de cada produto
      </h2>
      <p className="mt-1 text-sm text-muted">
        Cada produto com custo comparado com a margem ideal. Toque no produto para ver a conta inteira e mudar o custo ou o preço ali mesmo.
      </p>

      <dl className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="min-w-0 rounded-[14px] border border-border bg-white/70 p-4">
          <dt className="text-xs text-muted">Margem ideal</dt>
          <dd className="font-display mt-1 text-2xl text-ink">{porcento(alvo.alvo, 0)}</dd>
          <dd className="text-xs text-muted">
            {alvo.origem === "margem_ideal"
              ? "A margem ideal gravada nos parâmetros: o alvo de cada produto."
              : "Sugestão do painel: a margem em que a loja já vende bem hoje (a do meio dos produtos com custo, pesando pelas vendas)."}
          </dd>
          {alvo.minima !== null ? <dd className="mt-1 text-xs text-muted">Piso (margem mínima): {porcento(alvo.minima, 0)}.</dd> : null}
          {alvo.origem === "catalogo" && alvo.sugestao !== null && !exemplo ? <UsarSugestao valor={alvo.sugestao} /> : null}
        </div>
        <div className="min-w-0 rounded-[14px] border border-border bg-white/70 p-4">
          <dt className="text-xs text-muted">{alvo.anuncioEhMeta ? "Meta de anúncio, descontada de cada venda" : "Anúncio, já descontado de cada venda"}</dt>
          <dd className="font-display mt-1 text-2xl text-ink">{alvo.anuncio !== null ? porcento(alvo.anuncio, 0) : "sem dado"}</dd>
          <dd className="text-xs text-muted">
            {alvo.anuncioEhMeta
              ? `A parte do faturamento que a JK aceita gastar com anúncio. O real dos últimos 30 dias foi ${alvo.anuncioReal != null ? porcento(alvo.anuncioReal, 0) : "sem dado"}: a conta do preço usa a meta, para um mês ruim de anúncio não puxar todo preço para cima.`
              : "Do que a loja faturou nos últimos 30 dias, esta parte foi gasta em anúncio. Grave uma meta nos parâmetros para a conta não depender do mês."}
          </dd>
        </div>
        <div className="min-w-0 rounded-[14px] border border-border bg-white/70 p-4">
          <dt className="text-xs text-muted">Ponto de equilíbrio</dt>
          <dd className="font-display mt-1 text-2xl text-ink">{alvo.equilibrio !== null ? porcento(alvo.equilibrio, 0) : "sem dado"}</dd>
          <dd className="text-xs text-muted">
            A margem que cada venda precisaria deixar para pagar o custo fixo inteiro (pessoas, sistemas, estrutura) com o volume de hoje.
            Cai quando a loja vende mais.
          </dd>
        </div>
      </dl>

      <p className="mt-3 text-xs text-muted">
        Como o veredito sai: barato é mais de {pp(FAIXAS.barato)} abaixo da margem ideal, bom é até {pp(FAIXAS.bom)} abaixo, ideal vai até{" "}
        {pp(FAIXAS.caro)} acima, e caro passa disso. Essas faixas são uma escolha nossa, não uma regra do mercado. O veredito usa o preço de
        hoje (o que o cliente paga); o riscado aparece ao lado.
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

      {filtro === "minima" && alvo.minima !== null ? (
        <p className="mt-3 text-sm text-muted">Abaixo do piso de {porcento(alvo.minima, 0)}: esses produtos não aguentam desconto, e o preço de hoje já deixa menos que o mínimo.</p>
      ) : null}
      {filtro !== "todos" && filtro !== "prejuizo" && filtro !== "minima" ? <p className="mt-3 text-sm text-muted">{EXPLICA_O_VEREDITO[filtro]}</p> : null}
      {filtro === "prejuizo" ? <p className="mt-3 text-sm text-muted">A venda não paga nem o anúncio médio: depois de tudo, sobra menos que zero.</p> : null}

      <ul className="mt-3 grid grid-cols-1 divide-y divide-border/60">
        {lista.slice(0, quantos).map((i) => (
          <li key={i.id} className="min-w-0 py-3">
            <button
              type="button"
              aria-expanded={aberto === i.id}
              onClick={() => setAberto((a) => (a === i.id ? null : i.id))}
              className="block w-full text-left"
            >
              <span className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1">
                <span className="flex min-w-0 flex-1 basis-60 items-start gap-2 break-words text-sm font-semibold text-ink">
                  <ChevronDown size={16} className={`mt-0.5 shrink-0 text-muted transition-transform ${aberto === i.id ? "rotate-180" : ""}`} aria-hidden />
                  {i.foto ? (
                    // A foto da loja, só para reconhecer a peça. Miniatura da Tray, sem passar pelo otimizador.
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={i.foto} alt="" width={56} height={56} loading="lazy" className="h-14 w-14 shrink-0 rounded-[10px] border border-border/60 bg-white object-contain" />
                  ) : (
                    <span aria-hidden className="h-14 w-14 shrink-0 rounded-[10px] border border-dashed border-border/80" />
                  )}
                  <span className="min-w-0">
                    <span className="block">{i.nome}</span>
                    <span className="numeros mt-0.5 block text-xs font-normal text-muted">
                      Cód. {i.codigo}
                      {i.modelo ? ` · Modelo ${i.modelo}` : ""}
                    </span>
                  </span>
                </span>
                <span className="flex flex-wrap items-center gap-1.5">
                  <SeloDeTom tom={TOM[i.veredito]} titulo={EXPLICA_O_VEREDITO[i.veredito]}>
                    {ROTULO_DO_VEREDITO[i.veredito]}
                  </SeloDeTom>
                  {i.prejuizo ? <SeloDeTom tom="ruim">Não paga o anúncio</SeloDeTom> : i.abaixoDaMinima ? <SeloDeTom tom="ruim">Abaixo da mínima</SeloDeTom> : null}
                </span>
              </span>
              <span className="mt-1.5 grid grid-cols-2 gap-x-4 gap-y-1 text-xs sm:grid-cols-4">
                <Dado rotulo="Preço de hoje" valor={reais(i.precoPraticado)} extra={i.precoHoje !== null ? `riscado ${reais(i.precoCheio)}` : null} />
                <Dado rotulo="Margem" valor={porcento(i.margem)} extra={i.margemCheio !== null ? `no riscado ${porcento(i.margemCheio)}` : null} />
                <Dado
                  rotulo="Preço ideal"
                  valor={i.precoIdeal !== null ? reais(i.precoIdeal) : "nenhum preço chega"}
                  extra={i.diferenca !== null && i.veredito !== "ideal" ? (i.diferenca > 0 ? `subir ${reais(i.diferenca)}` : `dá para baixar ${reais(-i.diferenca)}`) : null}
                />
                <Dado rotulo="Vendidos em 90 dias" valor={i.vendidos.toLocaleString("pt-BR")} />
              </span>
            </button>
            {i.url ? (
              // Fora do botão de abrir: link dentro de botão não é clicável no teclado nem lido direito.
              <a
                href={i.url}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-1.5 inline-flex h-8 items-center gap-1 text-xs font-semibold text-brand-nav hover:underline"
              >
                Ver na loja <ExternalLink size={12} aria-hidden />
              </a>
            ) : null}
            {aberto === i.id ? <ProdutoAberto linha={i} alvo={alvo.alvo!} exemplo={exemplo} /> : null}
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

function Dado({ rotulo, valor, extra = null }: { rotulo: string; valor: string; extra?: string | null }) {
  return (
    <span className="block min-w-0">
      <span className="block text-muted">{rotulo}</span>
      <span className="block text-ink">{valor}</span>
      {extra ? <span className="block text-muted">{extra}</span> : null}
    </span>
  );
}

/** Grava a sugestão do painel como margem ideal, com dois toques. */
function UsarSugestao({ valor }: { valor: number }) {
  const router = useRouter();
  const [confirmar, setConfirmar] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [salvando, comecar] = useTransition();
  const gravar = () =>
    comecar(async () => {
      const r = await salvarParametrosDeCusto({ margemIdeal: valor });
      if (!r.ok) setErro(r.erro);
      else router.refresh();
    });
  return (
    <dd className="mt-2">
      {confirmar ? (
        <span className="flex flex-wrap items-center gap-2">
          <button type="button" disabled={salvando} onClick={gravar} className="rounded-full bg-ink px-3 py-1 text-xs font-semibold text-white disabled:opacity-60">
            {salvando ? "Gravando..." : `Gravar ${porcento(valor, 0)} como margem ideal`}
          </button>
          <button type="button" onClick={() => setConfirmar(false)} className="text-xs font-semibold text-muted hover:underline">
            Cancelar
          </button>
        </span>
      ) : (
        <button type="button" onClick={() => setConfirmar(true)} className="text-xs font-semibold text-brand-nav hover:underline">
          Usar como margem ideal
        </button>
      )}
      {erro ? <span className="mt-1 block text-xs text-wine">{erro}</span> : null}
    </dd>
  );
}

/** O produto aberto: a conta inteira, o custo e o preço na loja, sem sair da Margem. */
function ProdutoAberto({ linha, alvo, exemplo }: { linha: LinhaDePreco; alvo: number; exemplo?: AcoesDeExemplo }) {
  const [dado, setDado] = useState<ProdutoNaMargem | null>(null);
  const [erro, setErro] = useState<string | null>(null);

  useEffect(() => {
    let vivo = true;
    (async () => {
      if (exemplo) {
        setDado(exemplo.produto);
        return;
      }
      const r = await abrirProdutoNaMargem({
        id: linha.id,
        nome: linha.nome,
        preco: linha.precoHoje ?? linha.precoCheio,
        precoAntes: linha.precoHoje !== null ? linha.precoCheio : null,
        trayId: linha.codigo,
      });
      if (!vivo) return;
      if (r.ok) setDado({ margem: r.margem, conta: r.conta, cravacao: r.cravacao });
      else setErro(r.erro);
    })();
    return () => {
      vivo = false;
    };
    // A linha muda de número depois de gravar (router.refresh): abre de novo com o novo.
  }, [linha.id, linha.precoCheio, linha.precoHoje, linha.margem, exemplo, linha.nome]);

  return (
    <div className="mt-3 rounded-[14px] border border-border bg-white/80 p-4">
      {erro ? <p className="text-sm text-wine">{erro}</p> : null}
      {!dado && !erro ? (
        <p className="flex items-center gap-2 text-sm text-muted">
          <Loader2 size={14} className="animate-spin" aria-hidden /> Abrindo a conta...
        </p>
      ) : null}
      {dado?.conta ? (
        <>
          <p className="text-sm font-semibold text-ink">A conta, no preço de hoje de {reais(linha.precoPraticado)}</p>
          <table className="mt-2 w-full text-sm">
            <caption className="sr-only">Do preço até a margem</caption>
            <tbody>
              <tr className="border-b border-border/60">
                <th scope="row" className="py-1.5 text-left font-normal text-ink">Preço</th>
                <td className="py-1.5 text-right text-ink">{reais(linha.precoPraticado)}</td>
              </tr>
              {dado.conta.linhas.map((l) => (
                <tr key={l.rotulo} className="border-b border-border/60 align-top">
                  <th scope="row" className="py-1.5 pr-3 text-left font-normal text-ink">
                    menos {l.rotulo.charAt(0).toLowerCase() + l.rotulo.slice(1)}
                    <span className="block text-xs text-muted">{l.explica}</span>
                    {l.partes?.length ? (
                      <ul className="mt-1 list-disc space-y-0.5 pl-4 text-xs text-ink/80 [overflow-wrap:anywhere]">
                        {l.partes.map((x, j) => (
                          <li key={j}>{x}</li>
                        ))}
                      </ul>
                    ) : null}
                    {l.avisos?.length ? (
                      <ul className="mt-1 space-y-0.5 text-xs font-semibold text-wine">
                        {l.avisos.map((x, j) => (
                          <li key={j}>Atenção: {x}</li>
                        ))}
                      </ul>
                    ) : null}
                  </th>
                  <td className="whitespace-nowrap py-1.5 text-right text-ink">{reais(l.reais)}</td>
                </tr>
              ))}
              <tr>
                <th scope="row" className="py-1.5 text-left font-semibold text-ink">
                  Margem
                  <span className="block text-xs font-normal text-muted">O que sobra para pagar o custo fixo e virar lucro</span>
                </th>
                <td className="whitespace-nowrap py-1.5 text-right font-semibold text-ink">
                  {reais(dado.conta.margem.reais)} <span className="text-xs font-normal text-muted">({porcento(dado.conta.margem.fracao)})</span>
                </td>
              </tr>
            </tbody>
          </table>
          <p className="mt-2 text-xs text-muted">
            {linha.regra === "ouro" && linha.precoIdeal !== null
              ? `Peça de ouro: o preço ideal (${reais(linha.precoIdeal)}) sai do peso, pelo preço do grama. É o custo do metal (${reais(linha.metal ?? 0)}) ÷ (1 − ${porcento(linha.margemDoOuro ?? 0, 0)} da margem da fábrica), já arredondado para ,90. A margem acima é o que sobra de verdade para a JK nesse preço.`
              : linha.precoIdeal !== null
              ? `O preço ideal (${reais(linha.precoIdeal)}) é o que faz esta mesma conta terminar em ${porcento(alvo, 0)}, já arredondado para ,90. O custo fixo não entra no preço de uma peça: ele é pago pela soma das margens de todas as vendas.`
              : `Nenhum preço deixa ${porcento(alvo, 0)}: taxa, imposto e anúncio já levam a margem inteira.`}
          </p>
        </>
      ) : null}

      {dado ? (
        <div className="mt-2">
          <MargemNaGaveta key={`custo-${linha.id}`} productId={linha.id} margem={dado.margem} />
          {dado.cravacao !== undefined ? <CravacaoNaGaveta key={`crav-${linha.id}-${dado.cravacao?.confirmada}`} trayId={linha.codigo} inicial={dado.cravacao} /> : null}
        </div>
      ) : null}

      {!exemplo ? (
        <div className="mt-6">
          <p className="text-sm font-semibold text-ink">Preço na loja</p>
          <p className="mt-0.5 text-xs text-muted">O mesmo formulário de Produtos: lê a Tray na hora, mostra o antes e depois e só grava depois de conferir.</p>
          <EditarNaLoja key={`loja-${linha.id}`} trayId={linha.codigo} podePreco acoes={{ ler: lerNaLoja, prever: preverNaLoja, gravar: gravarNaLoja }} />
        </div>
      ) : (
        <p className="mt-4 text-xs text-muted">
          Aqui fica o formulário de preço na loja. <Link href="/admin/produtos" className="underline">Igual ao de Produtos</Link>.
        </p>
      )}
    </div>
  );
}
