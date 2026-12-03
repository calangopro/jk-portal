"use client";

import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AlertTriangle, Camera, ChevronDown, ChevronRight, ExternalLink, ListChecks, Package, Search, Clock } from "lucide-react";
import type { ItemDoCatalogo, Padroes } from "@/lib/catalogo/fotos";
import { NOME_DA_TAREFA, ORDEM_DAS_TAREFAS, ordemDaQualidade, tarefasDoProduto, type ChaveDaTarefa, type SituacaoNaQualidade, type Tarefa } from "@/lib/catalogo/qualidade";
import type { ExtrasDaQualidade } from "@/lib/catalogo/qualidade-dados";
import { COR, ESTADOS, PONTO, RESOLVIDO, ROTULO, ROTULO_REFERENCIA_RUIM, esperandoFotoReal, type EstadoDoProduto } from "@/lib/catalogo/estados";
import { EnviarReferencia } from "./EnviarReferencia";
import { Gaveta, type AbaDaGaveta, type AcoesDeExemplo } from "./Gaveta";
import { LevarParaLoja } from "./LevarParaLoja";
import { ComoGerar } from "./ComoGerar";
import { digitando, reais, pct, type MargemNaLista } from "./util";

type Ordem = "vendidos" | "nome" | "preco-maior" | "preco-menor" | "menor-margem";
type FiltroDeMargem = "todas" | "sem_custo" | "abaixo" | "hoje_passa";
/** `referencia`: foto da loja ruim e sem foto real ainda (cartão 140). */
type Filtro = "todos" | "referencia" | EstadoDoProduto;

const casaFiltro = (p: ItemDoCatalogo, filtro: Filtro) =>
  filtro === "todos" || (filtro === "referencia" ? esperandoFotoReal(p) : p.estado === filtro);

/**
 * A tela faz dois trabalhos, e cada um tem a sua aba:
 *   produtos  achar uma peça e ver ou mudar os dados dela (nome, preço, estoque);
 *   fotos     a fila das fotos novas: o que falta, o que espera aprovação, o que
 *             vai para a loja.
 * Antes os dois moravam na mesma página, com a fila de fotos no topo, e quem
 * vinha só mudar um preço precisava atravessar um trabalho que não era o dele.
 *   qualidade (cartão 111) o que cada peça precisa, na ordem da venda de 90
 *             dias: fora dos anúncios, parada, foto, custo, prazo.
 */
type Modo = "produtos" | "fotos" | "qualidade";
const MODOS: { chave: Modo; nome: string; frase: string; Icone: typeof Package }[] = [
  { chave: "produtos", nome: "Produtos", frase: "Achar uma peça e mudar os dados", Icone: Package },
  { chave: "fotos", nome: "Fotos novas", frase: "Gerar, aprovar e levar para a loja", Icone: Camera },
  { chave: "qualidade", nome: "Qualidade", frase: "O que cada peça precisa, pela venda", Icone: ListChecks },
];

const ORDENS: { valor: Ordem; rotulo: string }[] = [
  { valor: "vendidos", rotulo: "Mais vendidos" },
  { valor: "nome", rotulo: "Nome" },
  { valor: "preco-maior", rotulo: "Maior preço" },
  { valor: "preco-menor", rotulo: "Menor preço" },
  { valor: "menor-margem", rotulo: "Menor margem" },
];

const semAcento = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");

function ordenar(a: ItemDoCatalogo, b: ItemDoCatalogo, ordem: Ordem, margens: Record<string, MargemNaLista> | null) {
  switch (ordem) {
    case "menor-margem":
      return (margens?.[a.id]?.fracao ?? Infinity) - (margens?.[b.id]?.fracao ?? Infinity);
    case "nome":
      return a.nome.localeCompare(b.nome, "pt-BR");
    case "preco-maior":
      return (b.preco ?? 0) - (a.preco ?? 0);
    case "preco-menor":
      return (a.preco ?? Infinity) - (b.preco ?? Infinity);
    default:
      return b.vendidos - a.vendidos || a.nome.localeCompare(b.nome, "pt-BR");
  }
}

export function Catalogo({
  itens,
  padroes,
  margens = null,
  loja = null,
  qualidade = null,
  exemplo,
  podeDecidir = true,
}: {
  /** Aprovar e recusar foto nova é da diretoria (cartão 140). */
  podeDecidir?: boolean;
  /** A situação de venda e o prazo de cada produto, para a aba Qualidade. Nulo: a aba não aparece. */
  qualidade?: { extras: ExtrasDaQualidade; vendasLidas: boolean; googleLido?: boolean } | null;
  /** Só para a tela de exemplo do Como usar. */
  exemplo?: AcoesDeExemplo;
  itens: ItemDoCatalogo[];
  padroes: Padroes;
  /** Quem pode alterar a loja pelo painel. Nulo: a edição nem aparece na gaveta. */
  loja?: { podePreco: boolean } | null;
  /** Só para administrador. Nulo: a coluna e o filtro de margem nem aparecem. */
  margens?: Record<string, MargemNaLista> | null;
}) {
  const [modo, setModo] = useState<Modo>("produtos");
  // A aba da gaveta mora aqui para continuar a mesma ao passar de produto em produto.
  const [abaDaGaveta, setAbaDaGaveta] = useState<AbaDaGaveta>(loja ? "dados" : "fotos");
  const [filtroDeMargem, setFiltroDeMargem] = useState<FiltroDeMargem>("todas");
  const [busca, setBusca] = useState("");
  const [filtro, setFiltro] = useState<Filtro>("todos");
  const [soDisponiveis, setSoDisponiveis] = useState(true);
  const [ordem, setOrdem] = useState<Ordem>("vendidos");
  // Nulo = ninguém mexeu ainda, e só a primeira categoria (a que mais vende) abre.
  const [abertas, setAbertas] = useState<Set<string> | null>(null);
  // Quantas linhas de cada categoria estão desenhadas. A categoria que mais
  // vende tem centenas de produtos: desenhar todas de uma vez pesava no HTML e
  // travava o celular na abertura. O resto entra sozinho ao rolar.
  const [limites, setLimites] = useState<Record<string, number>>({});
  const [selecionado, setSelecionado] = useState<string | null>(null);
  const [filtroDeTarefa, setFiltroDeTarefa] = useState<ChaveDaTarefa | "todas">("todas");
  const [limiteDaQualidade, setLimiteDaQualidade] = useState(LINHAS_POR_VEZ);
  // Estado mudado na gaveta antes do servidor devolver a lista nova.
  const [ajustes, setAjustes] = useState<Record<string, EstadoDoProduto>>({});
  const campoDeBusca = useRef<HTMLInputElement>(null);

  // A lista do servidor chegou de novo: os ajustes locais já estão nela.
  useEffect(() => setAjustes({}), [itens]);

  const comAjustes = useMemo(
    () => itens.map((p) => (ajustes[p.id] ? { ...p, estado: ajustes[p.id] } : p)),
    [itens, ajustes],
  );

  // Escopo das contagens: disponibilidade e busca, mas não o filtro de estado.
  const noEscopo = useMemo(() => {
    const termo = semAcento(busca.trim());
    const casaMargem = (p: ItemDoCatalogo) => {
      if (!margens || filtroDeMargem === "todas") return true;
      const m = margens[p.id];
      if (filtroDeMargem === "sem_custo") return !m || m.custo === null;
      if (filtroDeMargem === "abaixo") return Boolean(m?.abaixo);
      return Boolean(m?.hojePassa);
    };
    return comAjustes.filter(
      (p) =>
        (!soDisponiveis || p.disponivel) &&
        casaMargem(p) &&
        (!termo || semAcento(p.nome).includes(termo) || p.trayId === termo || semAcento(p.categoria).includes(termo)),
    );
  }, [comAjustes, busca, soDisponiveis, margens, filtroDeMargem]);

  const contagem = useMemo(() => {
    const c = Object.fromEntries(ESTADOS.map((e) => [e, 0])) as Record<EstadoDoProduto, number>;
    for (const p of noEscopo) c[p.estado]++;
    return c;
  }, [noEscopo]);

  const visiveis = useMemo(
    () => noEscopo.filter((p) => casaFiltro(p, filtro)),
    [noEscopo, filtro],
  );

  // Categorias na ordem do que mais vende: a primeira da tela é a que mais pesa.
  const grupos = useMemo(() => {
    const mapa = new Map<string, { nome: string; itens: ItemDoCatalogo[]; vendidos: number; total: number; resolvidos: number }>();
    for (const p of noEscopo) {
      const g = mapa.get(p.categoria) ?? { nome: p.categoria, itens: [], vendidos: 0, total: 0, resolvidos: 0 };
      g.total++;
      g.vendidos += p.vendidos;
      if (RESOLVIDO.has(p.estado)) g.resolvidos++;
      if (casaFiltro(p, filtro)) g.itens.push(p);
      mapa.set(p.categoria, g);
    }
    return Array.from(mapa.values())
      .filter((g) => g.itens.length > 0)
      .sort((a, b) => b.vendidos - a.vendidos || a.nome.localeCompare(b.nome, "pt-BR"))
      .map((g) => ({ ...g, itens: [...g.itens].sort((a, b) => ordenar(a, b, ordem, margens)) }));
  }, [noEscopo, filtro, ordem, margens]);

  // Busca ou filtro ligado abre tudo que casou; sem eles, a pessoa decide.
  const procurando = busca.trim() !== "" || filtro !== "todos" || filtroDeMargem !== "todas";
  const primeira = grupos[0]?.nome ?? null;
  const estaAberta = (nome: string) => procurando || (abertas ? abertas.has(nome) : primeira === nome);
  const todasAbertas = grupos.every((g) => estaAberta(g.nome));
  const mexer = useCallback(
    (fn: (s: Set<string>) => void) =>
      setAbertas((s) => {
        const n = new Set(s ?? (primeira ? [primeira] : []));
        fn(n);
        return n;
      }),
    [primeira],
  );

  // Aba Qualidade: a lista inteira (sem categorias), na ordem da venda de 90 dias, com as tarefas de cada peça.
  const naQualidade = useMemo(() => {
    if (!qualidade || modo !== "qualidade") return { lista: [] as { p: ItemDoCatalogo; situacao: SituacaoNaQualidade | null; tarefas: Tarefa[] }[], contagem: {} as Partial<Record<ChaveDaTarefa, number>>, situacoes: {} as Partial<Record<SituacaoNaQualidade, number>>, total: 0 };
    const todas = noEscopo.map((p) => {
      const x = qualidade.extras[p.id];
      const m = margens ? margens[p.id] : undefined;
      const situacao = x?.situacao ?? null;
      return {
        p,
        situacao,
        tarefas: tarefasDoProduto({
          estadoDaFoto: p.estado,
          situacao,
          diasDePreparo: x ? x.preparo : 0,
          foraDoGoogle: x?.foraDoGoogle ?? null,
          margem: margens ? { semCusto: !m || m.custo === null, abaixoDaMinima: Boolean(m?.abaixo) } : undefined,
        }),
      };
    });
    const contagem: Partial<Record<ChaveDaTarefa, number>> = {};
    const situacoes: Partial<Record<SituacaoNaQualidade, number>> = {};
    for (const t of todas) {
      for (const k of t.tarefas) contagem[k.chave] = (contagem[k.chave] ?? 0) + 1;
      // A divisão por situação conta só as peças do arquivo do Google, para bater com os rótulos que o Google recebe;
      // as que ficam fora aparecem à parte, no filtro Fora do Google.
      if (t.situacao && !t.tarefas.some((k) => k.chave === "fora_do_google")) situacoes[t.situacao] = (situacoes[t.situacao] ?? 0) + 1;
    }
    const lista = todas
      .filter((t) => filtroDeTarefa === "todas" || t.tarefas.some((k) => k.chave === filtroDeTarefa))
      .sort((a, b) => ordemDaQualidade({ vendidos: a.p.vendidos, nome: a.p.nome, situacao: a.situacao }, { vendidos: b.p.vendidos, nome: b.p.nome, situacao: b.situacao }));
    return { lista, contagem, situacoes, total: todas.length };
  }, [qualidade, modo, noEscopo, margens, filtroDeTarefa]);

  // A ordem em que J e K andam: a mesma da tela, categoria por categoria (ou a lista da Qualidade).
  const sequencia = useMemo(
    () => (modo === "qualidade" ? naQualidade.lista.map((t) => t.p) : grupos.flatMap((g) => g.itens)),
    [modo, naQualidade, grupos],
  );
  const atual = selecionado ? (comAjustes.find((p) => p.id === selecionado) ?? null) : null;

  const abrir = useCallback((p: ItemDoCatalogo | null) => {
    setSelecionado(p?.id ?? null);
    if (p) mexer((s) => s.add(p.categoria));
    const url = new URL(window.location.href);
    if (p) url.searchParams.set("p", p.trayId);
    else url.searchParams.delete("p");
    window.history.replaceState(null, "", url);
  }, [mexer]);

  const andar = useCallback(
    (passo: 1 | -1) => {
      if (!sequencia.length) return;
      const i = sequencia.findIndex((p) => p.id === selecionado);
      const proximo = sequencia[Math.min(sequencia.length - 1, Math.max(0, i + passo))];
      abrir(proximo);
      requestAnimationFrame(() =>
        document.getElementById(`produto-${proximo.id}`)?.scrollIntoView({ block: "nearest", behavior: "smooth" }),
      );
    },
    [sequencia, selecionado, abrir],
  );

  // Link direto para um produto: /admin/produtos?p=217 (é o que o conector devolve).
  useEffect(() => {
    const parametros = new URLSearchParams(window.location.search);
    // `?aba=fotos` abre direto na fila de fotos (é o endereço que o conector usa).
    if (parametros.get("aba") === "fotos") {
      setModo("fotos");
      setAbaDaGaveta("fotos");
    }
    if (parametros.get("aba") === "qualidade" && qualidade) setModo("qualidade");
    const codigo = parametros.get("p");
    const p = codigo ? itens.find((x) => x.trayId === codigo || x.id === codigo) : null;
    if (p) {
      setSoDisponiveis(p.disponivel);
      abrir(p);
      requestAnimationFrame(() => document.getElementById(`produto-${p.id}`)?.scrollIntoView({ block: "center" }));
    }
    // Só na chegada à página.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const tecla = (e: KeyboardEvent) => {
      if (e.key === "/" && !digitando(e)) {
        e.preventDefault();
        campoDeBusca.current?.focus();
      }
    };
    window.addEventListener("keydown", tecla);
    return () => window.removeEventListener("keydown", tecla);
  }, []);

  const trocarDeModo = useCallback(
    (m: Modo) => {
      setModo(m);
      // O filtro por estado da foto só existe na aba de fotos.
      if (m === "produtos") setFiltro("todos");
      setAbaDaGaveta(m === "fotos" || !loja ? "fotos" : "dados");
      const url = new URL(window.location.href);
      if (m === "produtos") url.searchParams.delete("aba");
      else url.searchParams.set("aba", m);
      window.history.replaceState(null, "", url);
    },
    [loja],
  );

  const categorias = useMemo(() => {
    const m = new Map<string, string>();
    for (const p of itens) if (p.categoriaId) m.set(p.categoriaId, p.categoria);
    return Array.from(m, ([id, nome]) => ({ id, nome })).sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
  }, [itens]);

  const total = noEscopo.length;
  const semReferencia = useMemo(() => noEscopo.filter(esperandoFotoReal).length, [noEscopo]);
  const resolvidos = contagem.aprovada + contagem.na_loja + contagem.dispensada;

  return (
    <>
      <div role="tablist" aria-label="O que fazer nesta tela" className={`mt-6 grid gap-2 ${qualidade ? "grid-cols-3 sm:max-w-3xl" : "grid-cols-2 sm:max-w-xl"}`}>
        {MODOS.filter((m) => m.chave !== "qualidade" || qualidade).map((m) => {
          const ativo = modo === m.chave;
          return (
            <button
              key={m.chave}
              type="button"
              role="tab"
              aria-selected={ativo}
              onClick={() => trocarDeModo(m.chave)}
              className={`painel-toque flex items-center gap-2.5 rounded-[14px] px-3.5 py-3 text-left ${ativo ? "painel-aba-ativa" : "border border-ink/10 bg-white text-ink"}`}
            >
              {/* Com três abas, no celular o ícone sai para o nome caber no botão. */}
              <m.Icone size={18} className={`shrink-0 ${qualidade ? "hidden sm:block" : ""}`} aria-hidden />
              <span className="min-w-0 break-words">
                <span className="block text-sm font-semibold leading-tight">{m.nome}</span>
                <span className={`${qualidade ? "hidden sm:block" : "block"} text-[0.7rem] leading-tight ${ativo ? "opacity-85" : "text-muted"}`}>{m.frase}</span>
              </span>
              {m.chave === "fotos" && contagem.aguardando > 0 ? (
                <span className="ml-auto shrink-0 rounded-full bg-wine px-1.5 py-0.5 text-[0.62rem] font-bold leading-none text-white" title="Fotos esperando aprovação">
                  {contagem.aguardando}
                </span>
              ) : null}
            </button>
          );
        })}
      </div>

      {modo === "fotos" ? (
        <>
        {/* Resumo que também é filtro: o número já é o botão. */}
        {/* `items-start`: sem ele o cartão do progresso estica até a altura do vizinho e fica com um vazio embaixo. */}
        <section className="mt-8 grid gap-5 xl:grid-cols-[minmax(0,1fr)_22rem] xl:items-start">
          <div className="glass rounded-[20px] p-5">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <p className="text-sm font-semibold text-ink">Fotos novas</p>
              <p className="text-sm text-muted">
                <span className="font-display text-2xl text-ink">{resolvidos.toLocaleString("pt-BR")}</span> de{" "}
                {total.toLocaleString("pt-BR")} resolvidos
              </p>
            </div>
            <BarraDeEstados contagem={contagem} total={total} className="mt-3 h-2.5" />
            <div className="mt-4 flex flex-wrap gap-2" role="group" aria-label="Filtrar por estado da foto">
              <Chip ativo={filtro === "todos"} onClick={() => setFiltro("todos")} rotulo="Todos" numero={total} />
              {ESTADOS.map((e) => (
                <Chip
                  key={e}
                  ativo={filtro === e}
                  onClick={() => setFiltro(filtro === e ? "todos" : e)}
                  rotulo={ROTULO[e]}
                  numero={contagem[e]}
                  cor={PONTO[e]}
                />
              ))}
              {semReferencia > 0 || filtro === "referencia" ? (
                <Chip
                  ativo={filtro === "referencia"}
                  onClick={() => setFiltro(filtro === "referencia" ? "todos" : "referencia")}
                  rotulo={ROTULO_REFERENCIA_RUIM}
                  numero={semReferencia}
                  cor="bg-wine"
                />
              ) : null}
            </div>
          </div>
          <LevarParaLoja aprovados={contagem.aprovada} />
        </section>

        <ComoGerar padroes={padroes} categorias={categorias} />

        </>
      ) : modo === "qualidade" && qualidade ? (
        <ResumoDaQualidade
          contagem={naQualidade.contagem}
          situacoes={naQualidade.situacoes}
          total={naQualidade.total}
          vendasLidas={qualidade.vendasLidas}
          googleLido={qualidade.googleLido !== false}
          comCusto={Boolean(margens)}
          filtro={filtroDeTarefa}
          onFiltro={(f) => {
            setFiltroDeTarefa(f);
            setLimiteDaQualidade(LINHAS_POR_VEZ);
          }}
        />
      ) : (
        <p className="mt-4 max-w-2xl text-sm text-muted">
          {loja
            ? "Clique numa peça para abrir os dados dela: nome, preço, promoção e estoque."
            : "Clique numa peça para abrir as fotos dela."}{" "}
          {loja ? (margens ? "As fotos e o custo ficam nas abas ao lado, dentro do produto." : "As fotos ficam na aba ao lado, dentro do produto.") : ""}
        </p>
      )}

      {/* Barra de ferramentas */}
      <div className="z-10 -mx-1 mt-6 flex flex-wrap items-center gap-3 rounded-[16px] bg-background px-1 py-3 lg:sticky lg:top-[var(--painel-topo,0px)]">
        <label className="relative min-w-[14rem] flex-1">
          <span className="sr-only">Buscar produto</span>
          <Search size={15} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-muted" />
          <input
            ref={campoDeBusca}
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
            placeholder="Buscar por nome, código ou categoria  ( / )"
            className="h-11 w-full rounded-full border border-border bg-white/80 pl-10 pr-4 text-sm text-ink outline-none focus:border-brand"
          />
        </label>
        <label className="flex h-11 cursor-pointer items-center gap-2 rounded-full border border-border bg-white/70 px-4 text-sm text-ink">
          <input
            type="checkbox"
            checked={soDisponiveis}
            onChange={(e) => setSoDisponiveis(e.target.checked)}
            className="accent-[var(--color-brand-strong)]"
          />
          Só disponíveis
        </label>
        {modo !== "qualidade" ? (
        <label className="flex h-11 items-center gap-2 rounded-full border border-border bg-white/70 px-4 text-sm text-ink">
          <span className="text-muted">Ordem</span>
          <select value={ordem} onChange={(e) => setOrdem(e.target.value as Ordem)} className="bg-transparent outline-none">
            {ORDENS.filter((o) => margens || o.valor !== "menor-margem").map((o) => (
              <option key={o.valor} value={o.valor}>
                {o.rotulo}
              </option>
            ))}
          </select>
        </label>
        ) : null}
        {margens ? (
          <label className="flex h-11 items-center gap-2 rounded-full border border-border bg-white/70 px-4 text-sm text-ink">
            <span className="text-muted">Margem</span>
            <select
              value={filtroDeMargem}
              onChange={(e) => setFiltroDeMargem(e.target.value as FiltroDeMargem)}
              className="bg-transparent outline-none"
            >
              <option value="todas">Todas</option>
              <option value="sem_custo">Sem custo</option>
              <option value="abaixo">Abaixo do mínimo</option>
              <option value="hoje_passa">Promoção de hoje passa do limite</option>
            </select>
          </label>
        ) : null}
        {!procurando && modo !== "qualidade" ? (
          <button
            type="button"
            onClick={() => setAbertas(todasAbertas ? new Set() : new Set(grupos.map((g) => g.nome)))}
            className="h-11 rounded-full px-3 text-sm font-semibold text-brand-nav hover:text-brand-strong"
          >
            {todasAbertas ? "Fechar categorias" : "Abrir todas"}
          </button>
        ) : null}
      </div>

      {modo === "qualidade" && qualidade ? (
        naQualidade.lista.length === 0 ? (
          <p className="glass mt-4 rounded-[20px] px-6 py-14 text-center text-sm text-muted">Nenhum produto com esse filtro.</p>
        ) : (
          <ul className="glass mt-2 overflow-hidden rounded-[18px]">
            {naQualidade.lista.slice(0, Math.max(limiteDaQualidade, sequencia.findIndex((p) => p.id === selecionado) + 1)).map((t) => (
              <LinhaDaQualidade key={t.p.id} p={t.p} situacao={t.situacao} tarefas={t.tarefas} ativo={t.p.id === selecionado} onAbrir={abrir} />
            ))}
            {naQualidade.lista.length > limiteDaQualidade ? (
              <MaisLinhas faltam={naQualidade.lista.length - limiteDaQualidade} onMais={() => setLimiteDaQualidade((l) => l + LINHAS_POR_VEZ * 2)} />
            ) : null}
          </ul>
        )
      ) : grupos.length === 0 ? (
        <p className="glass mt-4 rounded-[20px] px-6 py-14 text-center text-sm text-muted">
          Nenhum produto com esse filtro.
        </p>
      ) : (
        <div className="mt-2 space-y-3">
          {grupos.map((g) => {
            const aberta = estaAberta(g.nome);
            // O produto selecionado sempre está desenhado, senão J e K (e o
            // link direto) rolariam até uma linha que ainda não existe.
            const noGrupo = selecionado ? g.itens.findIndex((p) => p.id === selecionado) : -1;
            const limite = Math.max(limites[g.nome] ?? LINHAS_POR_VEZ, noGrupo + 1);
            return (
              <section
                key={g.nome}
                className="glass overflow-hidden rounded-[18px] [contain-intrinsic-size:auto_4.5rem] [content-visibility:auto]"
              >
                <button
                  type="button"
                  onClick={() => mexer((s) => (s.has(g.nome) ? s.delete(g.nome) : s.add(g.nome)))}
                  aria-expanded={aberta}
                  className="flex w-full flex-wrap items-center gap-x-4 gap-y-2 px-5 py-4 text-left hover:bg-white/40"
                >
                  <ChevronDown size={16} className={`shrink-0 text-brand-nav transition-transform ${aberta ? "" : "-rotate-90"}`} />
                  <span className="min-w-0 flex-1 break-words font-semibold text-ink">{g.nome}</span>
                  <span className="text-xs text-muted">
                    {procurando ? `${g.itens.length} de ${g.total}` : `${g.total} produtos`}
                  </span>
                  {modo === "fotos" ? (
                    <span className="flex w-40 items-center gap-2 text-xs text-muted" title="Produtos desta categoria com a foto resolvida">
                      <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-ink/[0.07]">
                        <span
                          className="block h-full rounded-full bg-brand-strong"
                          style={{ width: `${g.total ? (g.resolvidos / g.total) * 100 : 0}%` }}
                        />
                      </span>
                      {g.resolvidos}/{g.total}
                    </span>
                  ) : null}
                </button>
                {aberta ? (
                  <ul className="border-t border-border/60">
                    {g.itens.slice(0, limite).map((p) => (
                      <Linha key={p.id} p={p} ativo={p.id === selecionado} onAbrir={abrir} margem={margens ? (margens[p.id] ?? null) : undefined} comFoto={modo === "fotos"} />
                    ))}
                    {g.itens.length > limite ? (
                      <MaisLinhas
                        faltam={g.itens.length - limite}
                        onMais={() => setLimites((l) => ({ ...l, [g.nome]: limite + LINHAS_POR_VEZ * 2 }))}
                      />
                    ) : null}
                  </ul>
                ) : null}
              </section>
            );
          })}
        </div>
      )}

      {atual ? (
        <Gaveta
          key={atual.id}
          produto={atual}
          posicao={{ i: sequencia.findIndex((p) => p.id === atual.id), de: sequencia.length }}
          onFechar={() => abrir(null)}
          onAndar={andar}
          onEstado={(e) => setAjustes((a) => ({ ...a, [atual.id]: e }))}
          margem={margens ? (margens[atual.id] ?? null) : undefined}
          loja={loja}
          aba={abaDaGaveta}
          onAba={setAbaDaGaveta}
          exemplo={exemplo}
          podeDecidir={podeDecidir}
        />
      ) : null}
    </>
  );
}

/** Quantas linhas uma categoria desenha de início, e de quantas em quantas cresce. */
const LINHAS_POR_VEZ = 60;

/**
 * Fim provisório da lista. Quando chega perto da tela, pede mais linhas
 * sozinho; o botão existe para teclado e para quando o navegador não avisa.
 */
function MaisLinhas({ faltam, onMais }: { faltam: number; onMais: () => void }) {
  const ref = useRef<HTMLLIElement>(null);
  const pedir = useRef(onMais);
  pedir.current = onMais;
  useEffect(() => {
    const alvo = ref.current;
    if (!alvo || typeof IntersectionObserver === "undefined") return;
    const vigia = new IntersectionObserver(
      (entradas) => {
        if (entradas.some((e) => e.isIntersecting)) pedir.current();
      },
      { rootMargin: "600px 0px" },
    );
    vigia.observe(alvo);
    return () => vigia.disconnect();
  }, [faltam]);
  return (
    <li ref={ref} className="px-5 py-3 text-center">
      <button type="button" onClick={onMais} className="text-xs font-semibold text-brand-nav hover:underline">
        Mostrar mais ({faltam.toLocaleString("pt-BR")} produtos)
      </button>
    </li>
  );
}

const Linha = memo(function Linha({
  p,
  ativo,
  onAbrir,
  margem,
  comFoto,
}: {
  p: ItemDoCatalogo;
  ativo: boolean;
  onAbrir: (p: ItemDoCatalogo) => void;
  /** undefined = quem olha não é administrador. */
  margem?: MargemNaLista | null;
  /** Na aba de fotos a linha mostra o estado da foto; na de produtos, só a seta de abrir. */
  comFoto: boolean;
}) {
  return (
    <li
      id={`produto-${p.id}`}
      className={`border-b border-border/40 last:border-0 ${ativo ? "bg-brand/12" : "hover:bg-white/50"}`}
    >
      <div className="flex items-center gap-3 px-5 py-2.5">
        <button
          type="button"
          onClick={() => onAbrir(p)}
          className="flex min-w-0 flex-1 items-center gap-3 text-left"
          aria-label={`Abrir ${p.nome}`}
        >
          {p.miniatura ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={p.miniatura}
              alt=""
              width={44}
              height={44}
              loading="lazy"
              className="h-11 w-11 shrink-0 rounded-[8px] bg-white object-contain"
            />
          ) : (
            <span className="h-11 w-11 shrink-0 rounded-[8px] bg-media" />
          )}
          <span className="min-w-0 flex-1">
            <span className="line-clamp-2 break-words text-sm font-medium text-ink">{p.nome}</span>
            <span className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-muted">
              <span>Cód. {p.trayId}</span>
              {p.vendidos > 0 ? <span>{p.vendidos.toLocaleString("pt-BR")} vendidos em 90 dias</span> : null}
              {!p.disponivel ? <span className="text-wine">Indisponível</span> : null}
              {comFoto && p.reservadoAte ? (
                <span className="inline-flex items-center gap-1 text-brand-strong">
                  <Clock size={11} /> sendo gerada
                </span>
              ) : null}
            </span>
          </span>
          <span className="hidden w-28 shrink-0 text-right text-sm sm:block">
            {p.precoAntes ? <span className="block text-xs text-muted line-through">{reais(p.precoAntes)}</span> : null}
            <span className="text-ink">{reais(p.preco)}</span>
          </span>
          {margem !== undefined ? (
            <span
              className="hidden w-16 shrink-0 text-right text-xs lg:block"
              title={
                margem?.custo !== null && margem
                  ? `Margem no preço de hoje${margem.descontoHoje ? `; no preço cheio, ${pct(margem.fracaoCheio)}` : ""}. Desconto máximo ${pct(margem.descontoMaximo)}`
                  : (margem?.falta ?? "Sem custo")
              }
            >
              {margem && margem.fracao !== null ? (
                <span className={`font-semibold ${margem.abaixo || margem.hojePassa ? "text-wine" : "text-emerald-800"}`}>
                  {pct(margem.fracao)}
                </span>
              ) : (
                <span className="text-muted">sem custo</span>
              )}
            </span>
          ) : null}
          {comFoto ? (
            <span className={`w-28 shrink-0 rounded-full px-2.5 py-1 text-center text-xs font-semibold ${COR[p.estado]}`}>
              {ROTULO[p.estado]}
            </span>
          ) : (
            <ChevronRight size={16} className="shrink-0 text-muted" aria-hidden />
          )}
        </button>
        {p.url ? (
          <a
            href={p.url}
            target="_blank"
            rel="noopener noreferrer"
            className="hidden shrink-0 items-center gap-1 text-xs font-semibold text-brand-nav hover:underline md:inline-flex"
          >
            Loja <ExternalLink size={11} />
          </a>
        ) : null}
      </div>
      {comFoto && esperandoFotoReal(p) ? (
        // Fora do botão da linha: "Enviar" abre a escolha de fotos sem abrir a gaveta.
        <div className="flex flex-wrap items-start gap-x-3 gap-y-2 px-5 pb-3 sm:pl-[4.75rem]">
          <span
            className="inline-flex items-center gap-1.5 rounded-full bg-wine/10 px-2.5 py-1.5 text-xs font-semibold text-wine"
            title={p.referenciaNota ?? undefined}
          >
            <AlertTriangle size={12} aria-hidden /> {ROTULO_REFERENCIA_RUIM}
          </span>
          <EnviarReferencia produto={p} rotulo="Enviar" compacto />
          {p.referenciaNota ? <span className="min-w-0 basis-full text-xs text-muted [overflow-wrap:anywhere] sm:basis-auto sm:self-center">{p.referenciaNota}</span> : null}
        </div>
      ) : null}
    </li>
  );
});

const ROTULO_DA_SITUACAO: Record<SituacaoNaQualidade, string> = {
  "mais vendido": "Mais vendido",
  vende: "Vende",
  parado: "Parou de vender",
  "nunca vendeu": "Nunca vendeu",
  novo: "Novo",
};

const COR_DA_SITUACAO: Record<SituacaoNaQualidade, string> = {
  "mais vendido": "bg-emerald-100 text-emerald-900",
  vende: "bg-emerald-50 text-emerald-800",
  parado: "bg-amber-100 text-amber-900",
  "nunca vendeu": "bg-wine/10 text-wine",
  novo: "bg-ink/[0.07] text-muted",
};

function ResumoDaQualidade({
  contagem,
  situacoes,
  total,
  vendasLidas,
  googleLido,
  comCusto,
  filtro,
  onFiltro,
}: {
  contagem: Partial<Record<ChaveDaTarefa, number>>;
  /** Por situação, só as peças que estão no arquivo do Google. */
  situacoes: Partial<Record<SituacaoNaQualidade, number>>;
  /** Todas as peças na tela (à venda, com a busca). */
  total: number;
  vendasLidas: boolean;
  /** A leitura de quem fica fora do arquivo do Google deu certo. */
  googleLido: boolean;
  comCusto: boolean;
  filtro: ChaveDaTarefa | "todas";
  onFiltro: (f: ChaveDaTarefa | "todas") => void;
}) {
  const n = (k: SituacaoNaQualidade) => situacoes[k] ?? 0;
  const fora = contagem.fora_do_google ?? 0;
  const conta = (q: number, um: string, varios: string) => `${q.toLocaleString("pt-BR")} ${q === 1 ? um : varios}`;
  return (
    <section className="glass mt-8 rounded-[20px] p-5">
      <p className="text-sm font-semibold text-ink">Qualidade do catálogo</p>
      {vendasLidas ? (
        <p className="mt-1 max-w-3xl text-sm leading-relaxed text-muted">
          {conta(total, "peça à venda", "peças à venda")}
          {googleLido ? `, ${(total - fora).toLocaleString("pt-BR")} no arquivo do Google${fora > 0 ? ` e ${fora.toLocaleString("pt-BR")} fora dele (veja o filtro Fora do Google)` : ""}` : ""}.{" "}
          {googleLido ? "No arquivo, " : ""}
          {conta(n("mais vendido"), "mais vendido", "mais vendidos")} e {conta(n("vende"), "que vende", "que vendem")} nos últimos 90 dias,{" "}
          {conta(n("parado"), "que parou", "que pararam")} e {conta(n("nunca vendeu"), "que nunca vendeu", "que nunca venderam")} desde 2025
          {n("novo") > 0 ? `, além de ${conta(n("novo"), "novo", "novos")} (sem venda, no painel há menos de 60 dias)` : ""}. Quem nunca vendeu sai dos
          anúncios do Shopping e continua na listagem grátis do Google. A lista vai do que mais vende para o que menos.
        </p>
      ) : (
        <p className="mt-1 max-w-3xl text-sm text-amber-900">Não deu para ler as vendas agora: a lista mostra as outras tarefas, e ninguém sai dos anúncios por isso.</p>
      )}
      <div className="mt-4 flex flex-wrap gap-2" role="group" aria-label="Filtrar por tarefa">
        <Chip ativo={filtro === "todas"} onClick={() => onFiltro("todas")} rotulo="Todas" numero={total} />
        {ORDEM_DAS_TAREFAS.filter((k) => comCusto || (k !== "custo" && k !== "margem")).map((k) => (
          <Chip key={k} ativo={filtro === k} onClick={() => onFiltro(filtro === k ? "todas" : k)} rotulo={NOME_DA_TAREFA[k]} numero={contagem[k] ?? 0} />
        ))}
      </div>
    </section>
  );
}

const LinhaDaQualidade = memo(function LinhaDaQualidade({
  p,
  situacao,
  tarefas,
  ativo,
  onAbrir,
}: {
  p: ItemDoCatalogo;
  situacao: SituacaoNaQualidade | null;
  tarefas: Tarefa[];
  ativo: boolean;
  onAbrir: (p: ItemDoCatalogo) => void;
}) {
  return (
    <li id={`produto-${p.id}`} className={`border-b border-border/40 last:border-0 ${ativo ? "bg-brand/12" : "hover:bg-white/50"}`}>
      <button type="button" onClick={() => onAbrir(p)} className="flex w-full min-w-0 items-start gap-3 px-5 py-3 text-left" aria-label={`Abrir ${p.nome}`}>
        {p.miniatura ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={p.miniatura} alt="" width={44} height={44} loading="lazy" className="h-11 w-11 shrink-0 rounded-[8px] bg-white object-contain" />
        ) : (
          <span className="h-11 w-11 shrink-0 rounded-[8px] bg-media" />
        )}
        <span className="min-w-0 flex-1">
          <span className="line-clamp-2 break-words text-sm font-medium text-ink">{p.nome}</span>
          <span className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted">
            <span>Cód. {p.trayId}</span>
            <span>{p.vendidos > 0 ? `${p.vendidos.toLocaleString("pt-BR")} vendidos em 90 dias` : "nenhuma venda em 90 dias"}</span>
            {situacao ? <span className={`rounded-full px-2 py-0.5 font-semibold ${COR_DA_SITUACAO[situacao]}`}>{ROTULO_DA_SITUACAO[situacao]}</span> : null}
          </span>
          {tarefas.length ? (
            <ul className="mt-1.5 space-y-0.5 text-xs leading-snug text-ink">
              {tarefas.map((t) => (
                <li key={t.chave} className="flex gap-1.5 [overflow-wrap:anywhere]">
                  <span aria-hidden className="mt-[0.35rem] h-1.5 w-1.5 shrink-0 rounded-full bg-brand-strong" />
                  {t.texto}
                </li>
              ))}
            </ul>
          ) : (
            <span className="mt-1.5 block text-xs text-emerald-800">Nada pendente.</span>
          )}
        </span>
        <ChevronRight size={16} className="mt-1 shrink-0 text-muted" aria-hidden />
      </button>
    </li>
  );
});

function Chip({
  ativo,
  onClick,
  rotulo,
  numero,
  cor,
}: {
  ativo: boolean;
  onClick: () => void;
  rotulo: string;
  numero: number;
  cor?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={ativo}
      className={`inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors ${
        ativo ? "border-ink bg-ink text-white" : "border-border bg-white/70 text-ink hover:border-brand"
      }`}
    >
      {cor && !ativo ? <span className={`h-2 w-2 rounded-full ${cor}`} aria-hidden /> : null}
      {rotulo}
      <span className={ativo ? "text-white/70" : "text-muted"}>{numero.toLocaleString("pt-BR")}</span>
    </button>
  );
}

export function BarraDeEstados({
  contagem,
  total,
  className = "",
}: {
  contagem: Record<EstadoDoProduto, number>;
  total: number;
  className?: string;
}) {
  const ordem: EstadoDoProduto[] = ["na_loja", "aprovada", "aguardando", "refazer", "dispensada"];
  return (
    <div className={`flex overflow-hidden rounded-full bg-ink/[0.07] ${className}`} aria-hidden>
      {ordem.map((e) =>
        contagem[e] ? (
          <span key={e} className={PONTO[e]} style={{ width: `${(contagem[e] / Math.max(1, total)) * 100}%` }} />
        ) : null,
      )}
    </div>
  );
}
