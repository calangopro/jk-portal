"use client";

import { Fragment, useMemo, useState } from "react";
import type { LucideIcon } from "lucide-react";
import {
  ArrowDown, ArrowUp, ChevronDown, ChevronRight, Circle, CircleAlert, CircleCheck, Lightbulb, MessageCircle, Minus, Search, SlidersHorizontal, Store,
  TriangleAlert, Wrench, X,
} from "lucide-react";
import { IMPOSTO_DA_FATURA } from "@/lib/painel/premissas";
import { COR_DO_TOM } from "@/lib/painel/tons";
import type { Nivel, Objetivo, Veredito } from "@/lib/trafego/diagnostico";
import {
  ordenar, somar, tomDaVoltaDaLoja, tomDaVoltaDaPlataforma, tomDoVeredito, type Coluna, type Linha, type Tom,
} from "@/lib/trafego/linhas";
import Link from "next/link";
import { ICONE_DO_TOM } from "../../Pecas";
import { GavetaDeGerenciar, sugestaoDaLinha } from "./Gerenciar";

/**
 * A tabela de campanhas, conjuntos e anúncios, no jeito de gerenciador de
 * anúncio: três abas de nível, uma linha por item, coluna que ordena no clique
 * e cor que diz bom ou ruim sem precisar ler.
 *
 * COMO SE DESCE. Clicar no nome de uma campanha abre a aba de conjuntos só com
 * os dela, e clicar num conjunto abre os anúncios dele. O caminho fica escrito
 * em cima da tabela, e cada pedaço dele se desfaz no X.
 *
 * AS CORES vêm de `lib/trafego/linhas.ts`, que é conta e tem teste. Aqui só se
 * pinta. Toda cor vem com ícone, e o veredito vem com a palavra: verde e
 * vermelho sozinhos não dizem nada para quem não distingue os dois.
 *
 * NO CELULAR não é tabela. Cada item vira um cartão com os seis números que
 * decidem, e o resto fica em "Detalhes". Tabela de catorze colunas em 375 px
 * ninguém lê.
 */

// As cores e os ícones de estado são os do painel inteiro; aqui só se juntam.
const TOM = Object.fromEntries(
  (Object.keys(COR_DO_TOM) as Tom[]).map((t) => [t, { ...COR_DO_TOM[t], Icone: ICONE_DO_TOM[t] }]),
) as Record<Tom, { texto: string; fundo: string; Icone: LucideIcon | null }>;

const VEREDITO: Record<Veredito, { nome: string; Icone: LucideIcon }> = {
  bom: { nome: "Bom", Icone: CircleCheck },
  na_media: { nome: "Na média", Icone: Minus },
  atencao: { nome: "Atenção", Icone: TriangleAlert },
  ruim: { nome: "Ruim", Icone: CircleAlert },
  sem_dado: { nome: "Pouco dado", Icone: Circle },
};

const NIVEIS: { nivel: Nivel; nome: string; um: string }[] = [
  { nivel: "campanha", nome: "Campanhas", um: "campanha" },
  { nivel: "conjunto", nome: "Conjuntos", um: "conjunto" },
  { nivel: "anuncio", nome: "Anúncios", um: "anúncio" },
];

const UNIDADE: Record<Objetivo, [string, string]> = {
  venda: ["compra", "compras"],
  conversa: ["conversa", "conversas"],
  clique: ["clique", "cliques"],
  engajamento: ["clique", "cliques"],
};

const reais = (n: number) => n.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const reaisCurto = (n: number) => (Math.abs(n) >= 1000 ? `R$ ${Math.round(n).toLocaleString("pt-BR")}` : reais(n));
const inteiro = (n: number) => Math.round(n).toLocaleString("pt-BR");
const umaCasa = (n: number) => n.toLocaleString("pt-BR", { maximumFractionDigits: 1 });
const vezes = (n: number) => `${n.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}x`;
const porcento = (n: number) => `${(n * 100).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}%`;
const VAZIO = "·";

const chaveDaLinha = (l: Linha) => `${l.nivel}:${l.id}`;

/** Valor pintado: fundo claro, texto escuro da mesma cor e o ícone do tom. */
function Pintado({ tom, children }: { tom: Tom; children: React.ReactNode }) {
  const t = TOM[tom];
  if (tom === "neutro") return <>{children}</>;
  return (
    <span className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 font-semibold" style={{ color: t.texto, background: t.fundo }}>
      {t.Icone ? <t.Icone size={11} aria-hidden="true" /> : null}
      {children}
    </span>
  );
}

function SeloDoVeredito({ v }: { v: Veredito }) {
  const tom = tomDoVeredito(v);
  const s = VEREDITO[v];
  const t = TOM[tom];
  return (
    <span
      className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 text-[0.68rem] font-bold"
      style={tom === "neutro" ? { color: "var(--color-muted)", background: "rgb(23 21 18 / 0.06)" } : { color: t.texto, background: t.fundo }}
    >
      <s.Icone size={11} aria-hidden="true" /> {s.nome}
    </span>
  );
}

/**
 * A chave de ligado e pausado. Ela NÃO muda nada no toque: abre a gaveta de
 * gerenciar, que lê a plataforma e pede confirmação. Mudar anúncio num toque
 * acidental gasta dinheiro de verdade.
 */
function Chave({ ativo, nome, aoAbrir }: { ativo: boolean | null; nome: string; aoAbrir: () => void }) {
  const ligado = ativo !== false;
  return (
    <button
      type="button"
      onClick={aoAbrir}
      title={`${ligado ? "Ligado" : "Pausado"}. Gerenciar`}
      aria-label={`${ligado ? "Ligado" : "Pausado"}. Gerenciar ${nome}`}
      className="painel-toque relative inline-flex h-[18px] w-[30px] shrink-0 items-center rounded-full transition-colors"
      style={{ background: ligado ? "var(--setor)" : "rgb(23 21 18 / 0.18)" }}
    >
      <span className={`absolute top-[2px] h-[14px] w-[14px] rounded-full bg-white shadow-sm transition-all ${ligado ? "left-[14px]" : "left-[2px]"}`} />
    </button>
  );
}

/** O aviso de sugestão na linha: um toque abre a gaveta com ela em destaque. */
function ChipDeSugestao({ acao, aoAbrir }: { acao: "pausar" | "orcamento"; aoAbrir: () => void }) {
  const pausar = acao === "pausar";
  return (
    <button
      type="button"
      onClick={aoAbrir}
      className="painel-toque inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full border px-2 py-0.5 text-[0.66rem] font-bold"
      style={pausar ? { color: "#b42318", borderColor: "rgb(180 35 24 / 0.35)", background: "#fff" } : { color: "#1e5b2c", borderColor: "rgb(30 91 44 / 0.35)", background: "#fff" }}
      title={pausar ? "O painel sugere pausar" : "O painel sugere subir o orçamento"}
    >
      <Lightbulb size={11} aria-hidden="true" /> {pausar ? "Pausar?" : "Subir?"}
    </button>
  );
}

type Colunas = { chave: Coluna; nome: string; dica: string }[];

/**
 * As colunas do WhatsApp, só no Meta: o clique para WhatsApp manda à Kommo o
 * número do anúncio, e é por ele que a conversa se liga ao item (0170). O
 * Google não manda número nenhum para a conversa.
 */
const COLUNAS_DO_WHATS: Colunas = [
  { chave: "whatsConversas", nome: "Conversas (Whats)", dica: "Negócios da Kommo criados no período cujo número de anúncio, vindo do Meta, é deste item" },
  { chave: "custoConversa", nome: "Custo/conversa (Whats)", dica: "Gasto dividido pelas conversas que chegaram à Kommo ligadas a este item" },
  { chave: "whatsVendas", nome: "Vendas (Whats)", dica: "Negócios ganhos na Kommo no período ligados a este item. Venda cujo pedido da loja já está na coluna da UTM não conta de novo aqui" },
  { chave: "whatsValor", nome: "Venda R$ (Whats)", dica: "O valor desses negócios ganhos, como está na Kommo" },
  { chave: "custoVendaWhats", nome: "Custo/venda (Whats)", dica: "Gasto dividido pelas vendas ganhas no WhatsApp ligadas a este item" },
];

function colunasDa(plataforma: "meta" | "google"): Colunas {
  const p = plataforma === "meta" ? "Meta" : "Google";
  const whats = plataforma === "meta" ? COLUNAS_DO_WHATS : [];
  const doMeta: Colunas =
    plataforma === "meta"
      ? [
          { chave: "vista", nome: "Só viu (Meta)", dica: "Compras que o Meta conta de quem só VIU o anúncio, sem clicar, e comprou em até 1 dia. Estão no total do gerenciador e ficam fora do veredito: essa pessoa não passou pelo anúncio até o site" },
          { chave: "pagas", nome: "Pagas (Meta)", dica: "Pedidos PAGOS que o Meta liga ao item (o evento CompraPaga, mandado pelo painel desde 28/11). O Meta conta pedido criado como compra; aqui é só o pago" },
        ]
      : [];
  return [
    { chave: "gasto", nome: "Gasto", dica: "Quanto o item gastou no período" },
    {
      chave: "resultados",
      nome: `Resultado (${p})`,
      dica:
        plataforma === "meta"
          ? "Em campanha de venda: compras de quem CLICOU no anúncio e comprou em até 7 dias, segundo o Meta. O total do gerenciador soma também quem só viu (coluna ao lado). Compra aqui é pedido criado. Nas outras campanhas: conversas ou cliques"
          : "O que o Google diz: conversões, conversas ou cliques, conforme o objetivo, pela regra de atribuição dele",
    },
    { chave: "lojaPagos", nome: "Resultado (UTM)", dica: "Pedidos PAGOS da loja cujo cliente clicou neste item nos 7 dias antes, pela UTM. Cada pedido entra em um anúncio só" },
    ...doMeta,
    { chave: "custo", nome: "Custo/resultado", dica: `Gasto dividido pelo resultado que o ${p} informa. A cor compara com a média da conta` },
    { chave: "valor", nome: `Venda (${p})`, dica: `O que o ${p} diz que vendeu. Conta pedido criado, não só o pago` },
    { chave: "lojaValor", nome: "Venda (UTM)", dica: "O valor dos pedidos PAGOS da loja ligados a este item pela UTM" },
    { chave: "retorno", nome: `Volta (${p})`, dica: `Venda que o ${p} informa por real gasto. A cor compara com a média da conta` },
    { chave: "voltaDaLoja", nome: "Volta (UTM)", dica: "Venda paga da loja, pela UTM, por real pago (no Meta, com o imposto da fatura). Verde do empate para cima, vermelho abaixo de 1" },
    ...whats,
    { chave: "checkouts", nome: "Checkout", dica: "Quantas vezes começaram a compra" },
    { chave: "cliques", nome: "Cliques", dica: "Cliques no link do anúncio" },
    { chave: "ctr", nome: "CTR", dica: "Cliques sobre impressões" },
    { chave: "cpc", nome: "CPC", dica: "Custo por clique" },
    { chave: "cpm", nome: "CPM", dica: "Custo por mil impressões" },
  ];
}

export function TabelaDeAnuncios({
  linhas, plataforma, empate, mediaDaVolta, periodo,
}: {
  linhas: Linha[];
  plataforma: "meta" | "google";
  /** O período da tela, para o link dos pedidos de cada item abrir a origem no mesmo intervalo. */
  periodo: string;
  /** Volta em que a venda paga cobre o anúncio e a margem de referência. */
  empate: number;
  /** Volta média que a plataforma informa nas campanhas de venda. */
  mediaDaVolta: number | null;
}) {
  const [nivel, setNivel] = useState<Nivel>("campanha");
  const [campanhaId, setCampanhaId] = useState<string | null>(null);
  const [conjuntoId, setConjuntoId] = useState<string | null>(null);
  const [busca, setBusca] = useState("");
  const [soLigados, setSoLigados] = useState(false);
  const [veredito, setVeredito] = useState<"todos" | "bom" | "atencao" | "ruim">("todos");
  const [ordem, setOrdem] = useState<{ coluna: Coluna; sentido: "desc" | "asc" }>({ coluna: "gasto", sentido: "desc" });
  const [aberta, setAberta] = useState<string | null>(null);
  const [limite, setLimite] = useState(60);
  const [gerindo, setGerindo] = useState<Linha | null>(null);
  const [comSugestao, setComSugestao] = useState(false);

  const colunas = useMemo(() => colunasDa(plataforma), [plataforma]);
  const nomeDaColuna = (c: Coluna) => colunas.find((x) => x.chave === c)?.nome ?? "";
  const gastoDaConta = useMemo(() => linhas.filter((l) => l.nivel === "campanha").reduce((s, l) => s + l.gasto, 0), [linhas]);

  // O que a pessoa escolheu descer: a campanha e, dentro dela, o conjunto.
  const noCaminho = (l: Linha) =>
    (!campanhaId || l.campanhaId === campanhaId) && (!conjuntoId || l.nivel === "campanha" || l.conjuntoId === conjuntoId);
  const quantos = (n: Nivel) => linhas.filter((l) => l.nivel === n && noCaminho(l)).length;

  const doNivel = useMemo(
    () => linhas.filter((l) => l.nivel === nivel && noCaminho(l)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [linhas, nivel, campanhaId, conjuntoId],
  );
  // A sugestão de cada linha (pausar ou subir), pela mesma conta da gaveta.
  const sugestoes = useMemo(() => new Map(linhas.map((l) => [chaveDaLinha(l), sugestaoDaLinha(l, empate)])), [linhas, empate]);
  const sugestaoDe = (l: Linha) => sugestoes.get(chaveDaLinha(l)) ?? null;
  const comSugestaoNoNivel = useMemo(() => doNivel.filter((l) => sugestoes.get(chaveDaLinha(l))).length, [doNivel, sugestoes]);
  const porVeredito = useMemo(() => {
    const c = { bom: 0, atencao: 0, ruim: 0 };
    for (const l of doNivel) if (l.veredito === "bom" || l.veredito === "atencao" || l.veredito === "ruim") c[l.veredito]++;
    return c;
  }, [doNivel]);

  const filtradas = useMemo(() => {
    const termo = busca.trim().toLocaleLowerCase("pt-BR");
    return doNivel.filter(
      (l) =>
        (!soLigados || l.ativo !== false) &&
        (!comSugestao || !!sugestoes.get(chaveDaLinha(l))) &&
        (veredito === "todos" || l.veredito === veredito) &&
        (!termo || `${l.nome} ${l.campanha ?? ""} ${l.conjunto ?? ""}`.toLocaleLowerCase("pt-BR").includes(termo)),
    );
  }, [doNivel, busca, soLigados, veredito, comSugestao, sugestoes]);
  const ordenadas = useMemo(() => ordenar(filtradas, ordem.coluna, ordem.sentido), [filtradas, ordem]);
  const total = useMemo(() => somar(filtradas), [filtradas]);
  const visiveis = ordenadas.slice(0, limite);

  const nomeDaCampanha = campanhaId ? linhas.find((l) => l.nivel === "campanha" && l.id === campanhaId)?.nome : null;
  const nomeDoConjunto = conjuntoId ? linhas.find((l) => l.nivel === "conjunto" && l.id === conjuntoId)?.nome : null;

  const irPara = (n: Nivel) => {
    setNivel(n);
    setLimite(60);
    setAberta(null);
    // Voltar para campanhas com um conjunto escolhido não faz sentido: o conjunto sai.
    if (n === "campanha") setConjuntoId(null);
  };
  const descer = (l: Linha) => {
    if (l.nivel === "campanha") {
      setCampanhaId(l.id);
      setConjuntoId(null);
      irPara("conjunto");
    } else if (l.nivel === "conjunto") {
      setCampanhaId(l.campanhaId);
      setConjuntoId(l.id);
      irPara("anuncio");
    }
  };
  const ordenarPor = (coluna: Coluna) =>
    setOrdem((o) => (o.coluna === coluna ? { coluna, sentido: o.sentido === "desc" ? "asc" : "desc" } : { coluna, sentido: coluna === "nome" || coluna === "custo" || coluna === "cpc" || coluna === "cpm" || coluna === "custoConversa" || coluna === "custoVendaWhats" ? "asc" : "desc" }));

  // ------------------------------------------------------------ as células

  const resultado = (l: Linha) => {
    if (l.objetivo === "engajamento") return <span className="text-muted">{VAZIO}</span>;
    const [um, varios] = UNIDADE[l.objetivo];
    // O total do gerenciador, quando é maior que a parte por clique: a pessoa reconhece o número de lá.
    const total = l.objetivo === "venda" && l.comprasTotal !== null && l.comprasTotal > l.resultados ? l.comprasTotal : null;
    return (
      <>
        {umaCasa(l.resultados)} <span className="text-[0.68rem] text-muted">{l.resultados === 1 ? um : varios}</span>
        {total !== null ? <span className="block text-[0.64rem] font-normal text-muted" title="O total que o gerenciador mostra, somando quem só viu">de {umaCasa(total)} no gerenciador</span> : null}
      </>
    );
  };
  const vista = (l: Linha) =>
    l.vista === null || l.objetivo !== "venda" ? vazio : l.vista > 0 ? (
      <span title={l.valorVista ? `${reais(l.valorVista)} em venda, segundo o Meta` : undefined}>
        {umaCasa(l.vista)} <span className="text-[0.68rem] text-muted">{l.vista === 1 ? "compra" : "compras"}</span>
      </span>
    ) : (
      <span className="text-muted">0</span>
    );
  const pagas = (l: Linha) =>
    l.pagas === null ? vazio : l.pagas > 0 ? (
      <span title={l.valorPagas ? `${reais(l.valorPagas)} pagos, segundo o Meta` : undefined}>
        {umaCasa(l.pagas)} <span className="text-[0.68rem] text-muted">{l.pagas === 1 ? "paga" : "pagas"}</span>
      </span>
    ) : (
      <span className="text-muted">0</span>
    );
  const custo = (l: Linha) =>
    l.custo === null || l.objetivo === "engajamento" ? <span className="text-muted">{VAZIO}</span> : <Pintado tom={tomDoVeredito(l.veredito)}>{reais(l.custo)}</Pintado>;
  const volta = (l: Linha) =>
    l.retorno === null ? <span className="text-muted">{VAZIO}</span> : <Pintado tom={tomDaVoltaDaPlataforma(l, mediaDaVolta, gastoDaConta)}>{vezes(l.retorno)}</Pintado>;
  // O resultado pela UTM: pedido PAGO da loja ligado ao item. O número abre a lista desses pedidos na tela de origem.
  const resultadoUtm = (l: Linha) =>
    l.loja ? (
      <Link
        href={`/admin/trafego/origem?periodo=${periodo}&aba=pedido&pagos=0&busca=${encodeURIComponent(l.id)}`}
        title={`${l.loja.pagos} ${l.loja.pagos === 1 ? "pedido pago" : "pedidos pagos"} de ${l.loja.criados} ${l.loja.criados === 1 ? "criado" : "criados"}. Ver os pedidos`}
        className="painel-cor font-semibold underline decoration-current/30 underline-offset-2 hover:decoration-current"
      >
        {l.loja.pagos} <span className="text-[0.68rem] font-normal">{l.loja.pagos === 1 ? "compra" : "compras"}</span>
      </Link>
    ) : (
      <span className="text-muted">0</span>
    );
  const lojaPago = (l: Linha) => (l.loja && l.loja.valor > 0 ? reaisCurto(l.loja.valor) : <span className="text-muted">{VAZIO}</span>);
  const voltaDaLoja = (l: Linha) =>
    l.voltaDaLoja === null ? <span className="text-muted">{VAZIO}</span> : <Pintado tom={tomDaVoltaDaLoja(l.voltaDaLoja, empate)}>{vezes(l.voltaDaLoja)}</Pintado>;
  const ctr = (l: Linha) => (l.impressoes > 0 ? porcento(l.cliques / l.impressoes) : VAZIO);
  const cpc = (l: Linha) => (l.cliques > 0 ? reais(l.gasto / l.cliques) : VAZIO);
  const cpm = (l: Linha) => (l.impressoes > 0 ? reais((l.gasto / l.impressoes) * 1000) : VAZIO);
  const comWhats = plataforma === "meta";
  const vazio = <span className="text-muted">{VAZIO}</span>;
  const conversasWhats = (l: Linha) =>
    l.whats && l.whats.conversas > 0 ? (
      <>
        {inteiro(l.whats.conversas)} <span className="text-[0.68rem] text-muted">{l.whats.conversas === 1 ? "conversa" : "conversas"}</span>
      </>
    ) : (
      <span className="text-muted">0</span>
    );
  const vendasWhats = (l: Linha) =>
    l.whats && l.whats.vendas > 0 ? (
      <>
        {inteiro(l.whats.vendas)} <span className="text-[0.68rem] text-muted">{l.whats.vendas === 1 ? "venda" : "vendas"}</span>
      </>
    ) : (
      <span className="text-muted">0</span>
    );
  const valorWhats = (l: Linha) => (l.whats && l.whats.valor > 0 ? reaisCurto(l.whats.valor) : vazio);
  const custoConversa = (l: Linha) => (l.custoConversa === null ? vazio : reais(l.custoConversa));
  const custoVendaWhats = (l: Linha) => (l.custoVendaWhats === null ? vazio : reais(l.custoVendaWhats));

  const detalhe = (l: Linha) => (
    <div className="space-y-1.5 text-xs leading-relaxed text-ink">
      <p className="text-ink/85">{l.motivo}</p>
      {l.ondePerde ? (
        <p className="flex items-start gap-1.5">
          <Wrench size={13} className="mt-0.5 shrink-0 text-brand-nav" aria-hidden="true" />
          <span>
            <span className="font-semibold">Onde perde:</span> {l.ondePerde}
          </span>
        </p>
      ) : null}
      {l.whats ? (
        <p className="numeros flex items-start gap-1.5">
          <MessageCircle size={13} className="mt-0.5 shrink-0 text-brand-nav" aria-hidden="true" />
          <span>
            <span className="font-semibold">Pelo WhatsApp, na Kommo:</span> {l.whats.conversas}{" "}
            {l.whats.conversas === 1 ? "conversa" : "conversas"}, {l.whats.vendas} {l.whats.vendas === 1 ? "venda ganha" : "vendas ganhas"}
            {l.whats.valor > 0 ? ` (${reais(l.whats.valor)})` : ""}
            {l.whats.vendasNaLoja > 0
              ? `. Mais ${l.whats.vendasNaLoja} ${l.whats.vendasNaLoja === 1 ? "ganha que já conta" : "ganhas que já contam"} na loja, pela UTM`
              : ""}
            .
          </span>
        </p>
      ) : null}
      {l.loja ? (
        <p className="numeros flex items-start gap-1.5">
          <Store size={13} className="mt-0.5 shrink-0 text-brand-nav" aria-hidden="true" />
          <span>
            <span className="font-semibold">Pela UTM, na loja:</span> {reais(l.loja.valor)} pagos em {l.loja.pagos} de {l.loja.criados}{" "}
            {l.loja.criados === 1 ? "pedido ligado a ele" : "pedidos ligados a ele"}.
          </span>
        </p>
      ) : null}
      <p className="numeros text-muted">
        {inteiro(l.impressoes)} viram, {inteiro(l.cliques)} clicaram
        {l.visitas !== null && l.objetivo === "venda" && plataforma === "meta"
          ? `, ${inteiro(l.visitas)} chegaram na página, ${inteiro(l.carrinhos ?? 0)} no carrinho, ${inteiro(l.checkouts ?? 0)} começaram a compra`
          : ""}
        .
      </p>
    </div>
  );

  const rotuloDeFilhos = (l: Linha) =>
    l.nivel === "campanha" ? `${l.filhos} ${l.filhos === 1 ? "conjunto" : "conjuntos"}` : `${l.filhos} ${l.filhos === 1 ? "anúncio" : "anúncios"}`;
  const ondeEsta = (l: Linha) => [l.campanha, l.conjunto].filter(Boolean).join(" › ");
  const bordaDoTom = (l: Linha) => {
    const tom = tomDoVeredito(l.veredito);
    return tom === "neutro" ? "transparent" : TOM[tom].texto;
  };

  const um = NIVEIS.find((n) => n.nivel === nivel)?.um ?? "item";
  const filtros: { chave: typeof veredito; nome: string; n: number | null; tom: Tom }[] = [
    { chave: "todos", nome: "Todos", n: null, tom: "neutro" },
    { chave: "bom", nome: "Bons", n: porVeredito.bom, tom: "bom" },
    { chave: "atencao", nome: "Atenção", n: porVeredito.atencao, tom: "atencao" },
    { chave: "ruim", nome: "Ruins", n: porVeredito.ruim, tom: "ruim" },
  ];

  return (
    <section className="glass mt-5 overflow-hidden rounded-[18px]" aria-label="Campanhas, conjuntos e anúncios">
      {/* ------------------------------------------------ abas e filtros */}
      <div className="space-y-3 border-b border-ink/[0.07] p-3 sm:p-4">
        <div role="tablist" aria-label="Nível" className="flex gap-1 rounded-[12px] bg-ink/[0.05] p-1">
          {NIVEIS.map((n) => (
            <button
              key={n.nivel}
              type="button"
              role="tab"
              aria-selected={nivel === n.nivel}
              onClick={() => irPara(n.nivel)}
              className={`painel-toque flex-1 rounded-[9px] px-2 py-2 text-sm font-semibold ${
                nivel === n.nivel ? "bg-white text-ink shadow-sm" : "text-ink/60 hover:text-ink"
              }`}
            >
              {n.nome} <span className="numeros text-xs font-medium text-muted">{quantos(n.nivel)}</span>
            </button>
          ))}
        </div>

        {nomeDaCampanha || nomeDoConjunto ? (
          <p className="flex flex-wrap items-center gap-1.5 text-xs">
            <span className="text-muted">Dentro de</span>
            {nomeDaCampanha ? (
              <button
                type="button"
                onClick={() => {
                  setCampanhaId(null);
                  setConjuntoId(null);
                }}
                className="painel-item-ativo inline-flex max-w-full items-center gap-1 rounded-full px-2.5 py-1 font-semibold"
              >
                <span className="truncate">{nomeDaCampanha}</span> <X size={12} aria-hidden="true" />
                <span className="sr-only">Tirar o filtro da campanha</span>
              </button>
            ) : null}
            {nomeDoConjunto ? (
              <button
                type="button"
                onClick={() => setConjuntoId(null)}
                className="painel-item-ativo inline-flex max-w-full items-center gap-1 rounded-full px-2.5 py-1 font-semibold"
              >
                <span className="truncate">{nomeDoConjunto}</span> <X size={12} aria-hidden="true" />
                <span className="sr-only">Tirar o filtro do conjunto</span>
              </button>
            ) : null}
          </p>
        ) : null}

        <div className="flex flex-wrap items-center gap-2">
          <label className="relative min-w-[11rem] flex-1">
            <span className="sr-only">Buscar pelo nome</span>
            <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" aria-hidden="true" />
            <input
              type="search"
              value={busca}
              onChange={(e) => {
                setBusca(e.target.value);
                setLimite(60);
              }}
              placeholder={`Buscar ${um}`}
              className="h-9 w-full rounded-full border border-ink/12 bg-white pl-8 pr-3 text-sm text-ink placeholder:text-muted"
            />
          </label>
          <div className="flex gap-1 overflow-x-auto painel-fila">
            {filtros.map((f) => {
              const ativo = veredito === f.chave;
              const t = TOM[f.tom];
              return (
                <button
                  key={f.chave}
                  type="button"
                  aria-pressed={ativo}
                  onClick={() => {
                    setVeredito(f.chave);
                    setLimite(60);
                  }}
                  className="painel-toque inline-flex h-9 shrink-0 items-center gap-1 rounded-full border px-3 text-xs font-semibold"
                  style={
                    ativo
                      ? f.tom === "neutro"
                        ? { background: "var(--color-ink)", color: "#fff", borderColor: "var(--color-ink)" }
                        : { background: t.texto, color: "#fff", borderColor: t.texto }
                      : f.tom === "neutro"
                        ? { background: "#fff", color: "var(--color-ink)", borderColor: "rgb(23 21 18 / 0.12)" }
                        : { background: t.fundo, color: t.texto, borderColor: "transparent" }
                  }
                >
                  {t.Icone ? <t.Icone size={12} aria-hidden="true" /> : null}
                  {f.nome}
                  {f.n !== null ? <span className="numeros">{f.n}</span> : null}
                </button>
              );
            })}
          </div>
          <label className="inline-flex h-9 cursor-pointer items-center gap-2 rounded-full border border-ink/12 bg-white px-3 text-xs font-semibold text-ink">
            <input type="checkbox" checked={soLigados} onChange={(e) => setSoLigados(e.target.checked)} className="h-3.5 w-3.5 accent-[var(--setor)]" />
            Só ligados
          </label>
          {comSugestaoNoNivel > 0 || comSugestao ? (
            <button
              type="button"
              aria-pressed={comSugestao}
              onClick={() => {
                setComSugestao((v) => !v);
                setLimite(60);
              }}
              className={`painel-toque inline-flex h-9 shrink-0 items-center gap-1 rounded-full border px-3 text-xs font-semibold ${
                comSugestao ? "painel-aba-ativa border-transparent" : "border-ink/12 bg-white text-ink"
              }`}
              title="Itens em que o painel sugere pausar ou subir o orçamento"
            >
              <Lightbulb size={12} aria-hidden="true" /> Com sugestão <span className="numeros">{comSugestaoNoNivel}</span>
            </button>
          ) : null}
        </div>

        {/* No celular não há cabeçalho de coluna para clicar: a ordem é uma lista. */}
        <div className="flex items-center gap-2 lg:hidden">
          <label className="flex min-w-0 flex-1 items-center gap-2 text-xs text-muted">
            Ordenar por
            <select
              value={ordem.coluna}
              onChange={(e) => setOrdem((o) => ({ ...o, coluna: e.target.value as Coluna }))}
              className="h-9 min-w-0 flex-1 rounded-full border border-ink/12 bg-white px-3 text-sm font-semibold text-ink"
            >
              {colunas.map((c) => (
                <option key={c.chave} value={c.chave}>
                  {c.nome}
                </option>
              ))}
              <option value="nome">Nome</option>
            </select>
          </label>
          <button
            type="button"
            onClick={() => setOrdem((o) => ({ ...o, sentido: o.sentido === "desc" ? "asc" : "desc" }))}
            className="painel-toque inline-flex h-9 shrink-0 items-center gap-1 rounded-full border border-ink/12 bg-white px-3 text-xs font-semibold text-ink"
          >
            {ordem.sentido === "desc" ? <ArrowDown size={13} aria-hidden="true" /> : <ArrowUp size={13} aria-hidden="true" />}
            {ordem.sentido === "desc" ? "Maior primeiro" : "Menor primeiro"}
          </button>
        </div>
      </div>

      {ordenadas.length === 0 ? (
        <p className="px-4 py-10 text-center text-sm text-muted">Nada com esse filtro.</p>
      ) : (
        <>
          {/* ------------------------------------------------ computador */}
          <div className="hidden overflow-x-auto lg:block">
            <table className={`numeros w-full border-collapse text-sm ${comWhats ? "min-w-[124rem]" : "min-w-[86rem]"}`}>
              <thead>
                <tr className="border-b border-ink/[0.07] text-left text-[0.68rem] uppercase tracking-wider text-muted">
                  <th scope="col" className="sticky left-0 z-10 w-[23rem] min-w-[19rem] bg-white py-0 pl-3 pr-2 font-semibold" aria-sort={ordem.coluna === "nome" ? (ordem.sentido === "asc" ? "ascending" : "descending") : "none"}>
                    <button type="button" onClick={() => ordenarPor("nome")} className="inline-flex items-center gap-1 py-2.5 uppercase tracking-wider hover:text-ink">
                      {NIVEIS.find((n) => n.nivel === nivel)?.nome.replace(/s$/, "")}
                      {ordem.coluna === "nome" ? ordem.sentido === "asc" ? <ArrowUp size={11} aria-hidden="true" /> : <ArrowDown size={11} aria-hidden="true" /> : null}
                    </button>
                  </th>
                  <th scope="col" className="px-2 py-2.5 font-semibold">Veredito</th>
                  {colunas.map((c) => (
                    <th key={c.chave} scope="col" className="px-2 py-0 text-right font-semibold" aria-sort={ordem.coluna === c.chave ? (ordem.sentido === "asc" ? "ascending" : "descending") : "none"}>
                      <button type="button" title={c.dica} onClick={() => ordenarPor(c.chave)} className={`inline-flex items-center gap-1 whitespace-nowrap py-2.5 uppercase tracking-wider hover:text-ink ${ordem.coluna === c.chave ? "text-ink" : ""}`}>
                        {c.nome}
                        {ordem.coluna === c.chave ? ordem.sentido === "asc" ? <ArrowUp size={11} aria-hidden="true" /> : <ArrowDown size={11} aria-hidden="true" /> : null}
                      </button>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {visiveis.map((l) => {
                  const chave = chaveDaLinha(l);
                  const estaAberta = aberta === chave;
                  return (
                    <Fragment key={chave}>
                      <tr className={`group border-b border-ink/[0.05] hover:bg-ink/[0.025] ${l.ativo === false ? "text-ink/55" : "text-ink"}`}>
                        <th scope="row" className="sticky left-0 z-10 w-[23rem] min-w-[19rem] bg-white py-2 pl-0 pr-2 text-left font-normal group-hover:bg-[#fafaf9]">
                          <div className="flex items-start gap-2 border-l-[3px] pl-2" style={{ borderLeftColor: bordaDoTom(l) }}>
                            <button
                              type="button"
                              onClick={() => setAberta(estaAberta ? null : chave)}
                              aria-expanded={estaAberta}
                              aria-label={`${estaAberta ? "Fechar" : "Abrir"} os detalhes de ${l.nome}`}
                              className="mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-md text-muted hover:bg-ink/[0.06] hover:text-ink"
                            >
                              {estaAberta ? <ChevronDown size={14} aria-hidden="true" /> : <ChevronRight size={14} aria-hidden="true" />}
                            </button>
                            <span className="mt-1"><Chave ativo={l.ativo} nome={l.nome} aoAbrir={() => setGerindo(l)} /></span>
                            <span className="min-w-0">
                              {l.filhos > 0 ? (
                                <button type="button" onClick={() => descer(l)} title={`Ver ${rotuloDeFilhos(l)}`} className="painel-cor line-clamp-2 break-words text-left text-sm font-semibold leading-snug hover:underline">
                                  {l.nome}
                                </button>
                              ) : (
                                <span className="line-clamp-2 break-words text-sm font-semibold leading-snug">{l.nome}</span>
                              )}
                              <span className="block truncate text-[0.68rem] font-sans text-muted">
                                {l.nivel === "campanha" ? rotuloDeFilhos(l) : ondeEsta(l)}
                              </span>
                            </span>
                          </div>
                        </th>
                        <td className="px-2 py-2">
                          <span className="flex flex-wrap items-center gap-1">
                            <SeloDoVeredito v={l.veredito} />
                            {sugestaoDe(l) ? <ChipDeSugestao acao={sugestaoDe(l)!.acao} aoAbrir={() => setGerindo(l)} /> : null}
                          </span>
                        </td>
                        <td className="whitespace-nowrap px-2 py-2 text-right font-semibold">{reais(l.gasto)}</td>
                        <td className="whitespace-nowrap px-2 py-2 text-right">{resultado(l)}</td>
                        <td className="whitespace-nowrap px-2 py-2 text-right">{resultadoUtm(l)}</td>
                        {comWhats ? (
                          <>
                            <td className="whitespace-nowrap px-2 py-2 text-right">{vista(l)}</td>
                            <td className="whitespace-nowrap px-2 py-2 text-right">{pagas(l)}</td>
                          </>
                        ) : null}
                        <td className="whitespace-nowrap px-2 py-2 text-right">{custo(l)}</td>
                        <td className="whitespace-nowrap px-2 py-2 text-right">{l.valor ? reaisCurto(l.valor) : <span className="text-muted">{VAZIO}</span>}</td>
                        <td className="whitespace-nowrap px-2 py-2 text-right">{lojaPago(l)}</td>
                        <td className="whitespace-nowrap px-2 py-2 text-right">{volta(l)}</td>
                        <td className="whitespace-nowrap px-2 py-2 text-right">{voltaDaLoja(l)}</td>
                        {comWhats ? (
                          <>
                            <td className="whitespace-nowrap px-2 py-2 text-right">{conversasWhats(l)}</td>
                            <td className="whitespace-nowrap px-2 py-2 text-right">{custoConversa(l)}</td>
                            <td className="whitespace-nowrap px-2 py-2 text-right">{vendasWhats(l)}</td>
                            <td className="whitespace-nowrap px-2 py-2 text-right">{valorWhats(l)}</td>
                            <td className="whitespace-nowrap px-2 py-2 text-right">{custoVendaWhats(l)}</td>
                          </>
                        ) : null}
                        <td className="whitespace-nowrap px-2 py-2 text-right">{l.checkouts ? inteiro(l.checkouts) : <span className="text-muted">{VAZIO}</span>}</td>
                        <td className="whitespace-nowrap px-2 py-2 text-right">{inteiro(l.cliques)}</td>
                        <td className="whitespace-nowrap px-2 py-2 text-right">{ctr(l)}</td>
                        <td className="whitespace-nowrap px-2 py-2 text-right">{cpc(l)}</td>
                        <td className="whitespace-nowrap py-2 pl-2 pr-3 text-right">{cpm(l)}</td>
                      </tr>
                      {estaAberta ? (
                        <tr className="border-b border-ink/[0.05] bg-ink/[0.025]">
                          <td colSpan={colunas.length + 2} className="px-3 py-3">
                            <div className="sticky left-3 max-w-3xl font-sans">{detalhe(l)}</div>
                          </td>
                        </tr>
                      ) : null}
                    </Fragment>
                  );
                })}
              </tbody>
              <tfoot>
                <tr className="border-t-2 border-ink/15 bg-ink/[0.03] font-semibold text-ink">
                  <th scope="row" className="sticky left-0 z-10 bg-[#f7f7f6] py-2.5 pl-3 pr-2 text-left text-xs">
                    {total.itens} {total.itens === 1 ? um : `${um}s`}
                    {filtradas.length !== doNivel.length ? <span className="font-normal text-muted"> de {doNivel.length}</span> : null}
                  </th>
                  <td />
                  <td className="whitespace-nowrap px-2 py-2.5 text-right">{reais(total.gasto)}</td>
                  <td className="whitespace-nowrap px-2 py-2.5 text-right">{total.compras > 0 ? <>{umaCasa(total.compras)} <span className="text-[0.68rem] font-normal text-muted">compras</span></> : VAZIO}</td>
                  <td className="whitespace-nowrap px-2 py-2.5 text-right">{total.lojaPagos} <span className="text-[0.68rem] font-normal text-muted">{total.lojaPagos === 1 ? "compra" : "compras"}</span></td>
                  {comWhats ? (
                    <>
                      <td className="whitespace-nowrap px-2 py-2.5 text-right">{total.vista !== null ? <>{umaCasa(total.vista)} <span className="text-[0.68rem] font-normal text-muted">{total.vista === 1 ? "compra" : "compras"}</span></> : VAZIO}</td>
                      <td className="whitespace-nowrap px-2 py-2.5 text-right">{total.pagas !== null ? <>{umaCasa(total.pagas)} <span className="text-[0.68rem] font-normal text-muted">{total.pagas === 1 ? "paga" : "pagas"}</span></> : VAZIO}</td>
                    </>
                  ) : null}
                  <td className="px-2 py-2.5 text-right">{VAZIO}</td>
                  <td className="whitespace-nowrap px-2 py-2.5 text-right">{total.valor > 0 ? reaisCurto(total.valor) : VAZIO}</td>
                  <td className="whitespace-nowrap px-2 py-2.5 text-right">{total.lojaValor > 0 ? reaisCurto(total.lojaValor) : VAZIO}</td>
                  <td className="whitespace-nowrap px-2 py-2.5 text-right">{total.valor > 0 && total.gasto > 0 ? vezes(total.valor / total.gasto) : VAZIO}</td>
                  <td className="whitespace-nowrap px-2 py-2.5 text-right">{total.lojaValor > 0 && total.gasto > 0 ? vezes(total.lojaValor / (total.gasto * (1 + (IMPOSTO_DA_FATURA[plataforma] ?? 0)))) : VAZIO}</td>
                  {comWhats ? (
                    <>
                      <td className="whitespace-nowrap px-2 py-2.5 text-right">{inteiro(total.whatsConversas)} <span className="text-[0.68rem] font-normal text-muted">{total.whatsConversas === 1 ? "conversa" : "conversas"}</span></td>
                      <td className="px-2 py-2.5 text-right">{VAZIO}</td>
                      <td className="whitespace-nowrap px-2 py-2.5 text-right">{inteiro(total.whatsVendas)} <span className="text-[0.68rem] font-normal text-muted">{total.whatsVendas === 1 ? "venda" : "vendas"}</span></td>
                      <td className="whitespace-nowrap px-2 py-2.5 text-right">{total.whatsValor > 0 ? reaisCurto(total.whatsValor) : VAZIO}</td>
                      <td className="px-2 py-2.5 text-right">{VAZIO}</td>
                    </>
                  ) : null}
                  <td className="whitespace-nowrap px-2 py-2.5 text-right">{total.checkouts > 0 ? inteiro(total.checkouts) : VAZIO}</td>
                  <td className="whitespace-nowrap px-2 py-2.5 text-right">{inteiro(total.cliques)}</td>
                  <td className="whitespace-nowrap px-2 py-2.5 text-right">{total.impressoes > 0 ? porcento(total.cliques / total.impressoes) : VAZIO}</td>
                  <td className="whitespace-nowrap px-2 py-2.5 text-right">{total.cliques > 0 ? reais(total.gasto / total.cliques) : VAZIO}</td>
                  <td className="whitespace-nowrap py-2.5 pl-2 pr-3 text-right">{total.impressoes > 0 ? reais((total.gasto / total.impressoes) * 1000) : VAZIO}</td>
                </tr>
              </tfoot>
            </table>
          </div>

          {/* --------------------------------------------------- celular */}
          <ul className="divide-y divide-ink/[0.07] lg:hidden">
            <li className="numeros flex items-baseline justify-between gap-3 bg-ink/[0.03] px-4 py-2.5 text-xs">
              <span className="font-semibold text-ink">
                {total.itens} {total.itens === 1 ? um : `${um}s`}
              </span>
              <span className="text-muted">
                gasto <span className="font-semibold text-ink">{reaisCurto(total.gasto)}</span>
                {total.lojaValor > 0 ? <> · loja <span className="font-semibold text-ink">{reaisCurto(total.lojaValor)}</span></> : null}
                {comWhats && total.whatsValor > 0 ? <> · whats <span className="font-semibold text-ink">{reaisCurto(total.whatsValor)}</span></> : null}
              </span>
            </li>
            {visiveis.map((l) => {
              const chave = chaveDaLinha(l);
              const estaAberta = aberta === chave;
              return (
                <li key={chave} className={`border-l-4 px-3.5 py-3 ${l.ativo === false ? "text-ink/60" : "text-ink"}`} style={{ borderLeftColor: bordaDoTom(l) }}>
                  <div className="flex items-start justify-between gap-2">
                    <p className="min-w-0 break-words text-sm font-semibold leading-snug">{l.nome}</p>
                    <SeloDoVeredito v={l.veredito} />
                  </div>
                  <p className="mt-1 flex items-center gap-1.5 text-[0.7rem] text-muted">
                    <Chave ativo={l.ativo} nome={l.nome} aoAbrir={() => setGerindo(l)} />
                    <span className="min-w-0 truncate">
                      {l.ativo === false ? "Pausado" : "Ligado"}
                      {l.nivel !== "campanha" && ondeEsta(l) ? ` · ${ondeEsta(l)}` : ""}
                    </span>
                  </p>
                  <dl className="numeros mt-2.5 grid grid-cols-3 gap-x-3 gap-y-2.5 text-sm">
                    <Celula rotulo="Gasto"><span className="font-semibold">{reaisCurto(l.gasto)}</span></Celula>
                    <Celula rotulo={nomeDaColuna("resultados")}>{resultado(l)}</Celula>
                    <Celula rotulo="Resultado (UTM)">{resultadoUtm(l)}</Celula>
                    <Celula rotulo="Custo">{custo(l)}</Celula>
                    <Celula rotulo={nomeDaColuna("retorno")}>{volta(l)}</Celula>
                    <Celula rotulo="Volta (UTM)">{voltaDaLoja(l)}</Celula>
                    {comWhats && l.objetivo === "venda" ? (
                      <>
                        <Celula rotulo="Só viu (Meta)">{vista(l)}</Celula>
                        <Celula rotulo="Pagas (Meta)">{pagas(l)}</Celula>
                      </>
                    ) : null}
                    {comWhats ? (
                      <>
                        <Celula rotulo="Conversas">{conversasWhats(l)}</Celula>
                        <Celula rotulo="Vendas Whats">{vendasWhats(l)}</Celula>
                        <Celula rotulo="Custo Whats">{custoVendaWhats(l)}</Celula>
                      </>
                    ) : null}
                  </dl>
                  <div className="mt-2.5 flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setGerindo(l)}
                      className="painel-toque inline-flex h-8 items-center gap-1 rounded-full border border-ink/12 bg-white px-3 text-xs font-semibold text-ink"
                    >
                      <SlidersHorizontal size={13} aria-hidden="true" /> Gerenciar
                    </button>
                    {sugestaoDe(l) ? <ChipDeSugestao acao={sugestaoDe(l)!.acao} aoAbrir={() => setGerindo(l)} /> : null}
                    {l.filhos > 0 ? (
                      <button type="button" onClick={() => descer(l)} className="painel-toque painel-item-ativo inline-flex h-8 items-center gap-1 rounded-full px-3 text-xs font-semibold">
                        Ver {rotuloDeFilhos(l)} <ChevronRight size={13} aria-hidden="true" />
                      </button>
                    ) : null}
                    <button
                      type="button"
                      onClick={() => setAberta(estaAberta ? null : chave)}
                      aria-expanded={estaAberta}
                      className="painel-toque inline-flex h-8 items-center gap-1 rounded-full border border-ink/12 bg-white px-3 text-xs font-semibold text-ink"
                    >
                      Detalhes <ChevronDown size={13} className={estaAberta ? "rotate-180" : ""} aria-hidden="true" />
                    </button>
                  </div>
                  {estaAberta ? (
                    <div className="mt-3 rounded-[12px] bg-ink/[0.035] p-3">
                      {detalhe(l)}
                      <dl className="numeros mt-2.5 grid grid-cols-4 gap-2 text-xs">
                        <Celula rotulo="Cliques">{inteiro(l.cliques)}</Celula>
                        <Celula rotulo="CTR">{ctr(l)}</Celula>
                        <Celula rotulo="CPC">{cpc(l)}</Celula>
                        <Celula rotulo="CPM">{cpm(l)}</Celula>
                      </dl>
                    </div>
                  ) : null}
                </li>
              );
            })}
          </ul>

          {ordenadas.length > limite ? (
            <p className="border-t border-ink/[0.07] p-3 text-center">
              <button type="button" onClick={() => setLimite((n) => n + 120)} className="painel-toque inline-flex h-9 items-center rounded-full border border-ink/12 bg-white px-4 text-xs font-semibold text-ink">
                Mostrar mais ({(ordenadas.length - limite).toLocaleString("pt-BR")})
              </button>
            </p>
          ) : null}
        </>
      )}
      {gerindo ? <GavetaDeGerenciar linha={gerindo} plataforma={plataforma} empate={empate} aoFechar={() => setGerindo(null)} /> : null}
    </section>
  );
}

function Celula({ rotulo, children }: { rotulo: string; children: React.ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="truncate text-[0.64rem] leading-tight text-muted">{rotulo}</dt>
      <dd className="mt-0.5 leading-tight">{children}</dd>
    </div>
  );
}
