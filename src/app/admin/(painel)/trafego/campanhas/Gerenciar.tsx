"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import {
  ArrowRight, CircleAlert, CircleCheck, ExternalLink, History, Lightbulb, Loader2, Pause, Play, Wallet, X,
} from "lucide-react";
import {
  atalhosDeOrcamento, conferirOrcamento, descreverMudanca, sugerir,
  type Acao, type EstadoDoItem, type Sugestao,
} from "@/lib/trafego/gerenciar-regras";
import type { Alteracao, ItemPedido, Resultado } from "@/lib/trafego/gerenciar";
import type { Linha } from "@/lib/trafego/linhas";
import { lerParaGerenciar, mudarAnuncio } from "./actions";

/**
 * A gaveta de gerenciar um item (cartão 115): lê o estado na plataforma AGORA,
 * mostra a sugestão do painel e deixa pausar, ligar e mudar o orçamento do dia.
 *
 * Nada muda num toque só: escolher a ação mostra o antes e o depois, e só o
 * segundo toque manda para a plataforma. Depois de gravar, o servidor lê de
 * novo e diz se ficou como pedido.
 */

const reais = (n: number) => n.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const NOME: Record<string, string> = { meta: "Meta", google: "Google Ads" };
const NIVEL: Record<string, string> = { campanha: "Campanha", conjunto: "Conjunto", anuncio: "Anúncio" };
const ACAO: Record<Acao, string> = { pausar: "Pausou", ligar: "Ligou", orcamento: "Mudou o orçamento" };

/** A sugestão da linha, sem o orçamento (que só se conhece lendo a plataforma). */
export function sugestaoDaLinha(l: Linha, empate: number, orcamentoDiario: number | null = null): Sugestao {
  return sugerir({
    nivel: l.nivel,
    veredito: l.veredito,
    objetivo: l.objetivo,
    ativo: l.ativo,
    gasto: l.gasto,
    resultados: l.resultados,
    motivo: l.motivo,
    pagosNaLoja: l.loja?.pagos ?? 0,
    voltaDaLoja: l.voltaDaLoja,
    empate,
    orcamentoDiario,
  });
}

function linkDoGerenciador(plataforma: "meta" | "google", l: Linha): string | null {
  if (plataforma !== "meta") return null;
  const qual = l.nivel === "campanha" ? "campaigns" : l.nivel === "conjunto" ? "adsets" : "ads";
  const campo = l.nivel === "campanha" ? "selected_campaign_ids" : l.nivel === "conjunto" ? "selected_adset_ids" : "selected_ad_ids";
  return `https://adsmanager.facebook.com/adsmanager/manage/${qual}?act=358230285200771&${campo}=${l.id}`;
}

type Pendente = { acao: Acao; valor?: number };

export function GavetaDeGerenciar({
  linha, plataforma, empate, aoFechar,
}: {
  linha: Linha;
  plataforma: "meta" | "google";
  empate: number;
  aoFechar: () => void;
}) {
  const router = useRouter();
  const item: ItemPedido = { plataforma, nivel: linha.nivel, id: linha.id, nome: linha.nome, campanhaId: linha.campanhaId, conjuntoId: linha.conjuntoId };
  const [carregando, setCarregando] = useState(true);
  const [estado, setEstado] = useState<EstadoDoItem | null>(null);
  const [erroDeLeitura, setErroDeLeitura] = useState<string | null>(null);
  const [historico, setHistorico] = useState<Alteracao[]>([]);
  const [pode, setPode] = useState(false);
  const [valorDigitado, setValorDigitado] = useState("");
  const [pendente, setPendente] = useState<Pendente | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [resultado, setResultado] = useState<Resultado | null>(null);
  const fechar = useRef<HTMLButtonElement>(null);

  const ler = async () => {
    setCarregando(true);
    setErroDeLeitura(null);
    try {
      const r = await lerParaGerenciar(item);
      setPode(r.podeMudar);
      setHistorico(r.historico);
      if (r.leitura.estado === "ok") setEstado(r.leitura.item);
      else setErroDeLeitura(r.leitura.mensagem);
    } catch {
      setErroDeLeitura("Não deu para ler agora. Tente de novo.");
    }
    setCarregando(false);
  };

  useEffect(() => {
    ler();
    fechar.current?.focus();
    const esc = (e: KeyboardEvent) => e.key === "Escape" && !enviando && aoFechar();
    window.addEventListener("keydown", esc);
    const corpo = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", esc);
      document.body.style.overflow = corpo;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const orcamento = estado?.orcamento ?? null;
  const sugestao = estado ? sugestaoDaLinha(linha, empate, orcamento?.diario ?? null) : sugestaoDaLinha(linha, empate);
  const atalhos = atalhosDeOrcamento(orcamento?.diario ?? null);
  const valorNumero = Number(valorDigitado.replace(/\./g, "").replace(",", "."));
  const conferencia = valorDigitado.trim() && estado ? conferirOrcamento(plataforma, orcamento, valorNumero) : null;

  const confirmar = async () => {
    if (!pendente) return;
    setEnviando(true);
    setResultado(null);
    try {
      const r = await mudarAnuncio(item, pendente.acao, pendente.valor);
      setResultado(r);
      if (r.estado === "ok" || r.estado === "nao_pegou") {
        setEstado(r.depois);
        setPendente(null);
        setValorDigitado("");
        router.refresh();
        const h = await lerParaGerenciar(item).catch(() => null);
        if (h) setHistorico(h.historico);
      }
    } catch {
      setResultado({ estado: "erro", mensagem: "A conexão caiu antes da resposta. Leia de novo para ver se mudou antes de tentar outra vez." });
    }
    setEnviando(false);
  };

  const link = linkDoGerenciador(plataforma, linha);
  const ligado = estado?.status === "ligado";

  // A gaveta vai para fora da tabela (portal). Ela entra na raiz do painel, que
  // carrega a cor do setor; num portal no <body> o botão cheio saía branco no branco.
  const destino = typeof document === "undefined" ? null : document.querySelector(".painel-app") ?? document.body;

  const conteudo = (
    <div className="fixed inset-0 z-[80] flex items-end justify-center sm:items-stretch sm:justify-end" role="presentation">
      <button type="button" aria-label="Fechar" tabIndex={-1} onClick={() => !enviando && aoFechar()} className="absolute inset-0 bg-ink/35" />
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="gerenciar-titulo"
        className="relative flex max-h-[92dvh] w-full flex-col overflow-hidden rounded-t-[20px] bg-white shadow-2xl sm:max-h-none sm:max-w-md sm:rounded-none sm:rounded-l-[20px]"
      >
        <header className="flex items-start gap-3 border-b border-ink/[0.08] px-4 py-3.5">
          <div className="min-w-0 flex-1">
            <p className="eyebrow">{NIVEL[linha.nivel]} no {NOME[plataforma]}</p>
            <h2 id="gerenciar-titulo" className="mt-0.5 break-words text-base font-semibold leading-snug text-ink">{linha.nome}</h2>
          </div>
          <button ref={fechar} type="button" onClick={() => !enviando && aoFechar()} className="painel-toque inline-flex h-9 items-center gap-1 rounded-full border border-ink/12 px-3 text-xs font-semibold text-ink">
            <X size={14} aria-hidden="true" /> Fechar
          </button>
        </header>

        <div className="flex-1 space-y-4 overflow-y-auto px-4 py-4 text-sm">
          {/* ------------------------------------------------ estado agora */}
          {carregando ? (
            <p className="flex items-center gap-2 text-muted">
              <Loader2 size={15} className="animate-spin" aria-hidden="true" /> Lendo no {NOME[plataforma]} agora...
            </p>
          ) : erroDeLeitura ? (
            <div className="rounded-[12px] bg-[#fdecea] p-3 text-[#8a1c12]">
              <p className="flex items-start gap-1.5 font-semibold"><CircleAlert size={15} className="mt-0.5 shrink-0" aria-hidden="true" /> Não deu para ler o item</p>
              <p className="mt-1 text-xs">{erroDeLeitura}</p>
              <button type="button" onClick={ler} className="mt-2 text-xs font-semibold underline">Tentar de novo</button>
            </div>
          ) : estado ? (
            <div className="grid grid-cols-2 gap-2">
              <div className="rounded-[12px] bg-ink/[0.04] p-3">
                <p className="text-[0.68rem] text-muted">Agora</p>
                <p className="mt-0.5 flex items-center gap-1.5 font-semibold text-ink">
                  {ligado ? <span className="painel-ponto block h-2 w-2 rounded-full" /> : <Pause size={13} aria-hidden="true" />}
                  {ligado ? "Ligado" : estado.status === "pausado" ? "Pausado" : estado.status === "removido" ? "Apagado" : estado.statusBruto}
                </p>
                {estado.entrega && estado.entrega !== "Pausado" ? <p className="mt-0.5 text-[0.7rem] text-muted">{estado.entrega}</p> : null}
              </div>
              <div className="rounded-[12px] bg-ink/[0.04] p-3">
                <p className="text-[0.68rem] text-muted">Orçamento do dia</p>
                <p className="numeros mt-0.5 font-semibold text-ink">
                  {orcamento?.diario != null ? reais(orcamento.diario) : orcamento ? "Não é por dia" : linha.nivel === "campanha" ? "Fica nos conjuntos" : "Não informado"}
                </p>
                {!orcamento && linha.nivel === "campanha" ? <p className="mt-0.5 text-[0.7rem] text-muted">Mude em cada conjunto</p> : null}
                {orcamento && orcamento.onde !== linha.nivel ? (
                  <p className="mt-0.5 text-[0.7rem] text-muted">Mora {orcamento.onde === "campanha" ? "na campanha" : "no conjunto"}</p>
                ) : null}
                {orcamento?.compartilhado ? <p className="mt-0.5 text-[0.7rem] text-muted">Compartilhado</p> : null}
              </div>
            </div>
          ) : null}

          {/* ------------------------------------------------ resultado */}
          {resultado ? (
            resultado.estado === "ok" ? (
              <p className="flex items-start gap-1.5 rounded-[12px] bg-[#e6f4ea] p-3 text-xs font-semibold text-[#1e5b2c]">
                <CircleCheck size={15} className="shrink-0" aria-hidden="true" /> Feito e conferido no {NOME[plataforma]}. A tabela já mostra o novo estado.
              </p>
            ) : (
              <p className="flex items-start gap-1.5 rounded-[12px] bg-[#fdecea] p-3 text-xs text-[#8a1c12]">
                <CircleAlert size={15} className="shrink-0" aria-hidden="true" /> {resultado.mensagem}
              </p>
            )
          ) : null}

          {/* ------------------------------------------------ sugestão */}
          {estado && sugestao && !pendente ? (
            <div className="rounded-[12px] border border-[var(--setor)]/30 bg-[var(--setor)]/[0.06] p-3">
              <p className="flex items-center gap-1.5 text-xs font-bold text-ink">
                <Lightbulb size={14} className="painel-cor" aria-hidden="true" /> O painel sugere
              </p>
              <p className="mt-1 text-sm font-semibold text-ink">
                {sugestao.acao === "pausar" ? "Pausar" : sugestao.valor ? `Subir o orçamento para ${reais(sugestao.valor)} por dia` : "Subir o orçamento"}
              </p>
              <p className="mt-0.5 text-xs text-ink/75">{sugestao.porque}</p>
              {pode && (sugestao.acao === "pausar" ? ligado : sugestao.valor && !orcamento?.bloqueio) ? (
                <button
                  type="button"
                  onClick={() => setPendente(sugestao.acao === "pausar" ? { acao: "pausar" } : { acao: "orcamento", valor: sugestao.valor ?? undefined })}
                  className="painel-toque painel-aba-ativa mt-2 inline-flex h-9 items-center gap-1 rounded-full px-4 text-xs font-semibold"
                >
                  Usar a sugestão <ArrowRight size={13} aria-hidden="true" />
                </button>
              ) : null}
            </div>
          ) : null}

          {/* ------------------------------------------------ confirmação */}
          {pendente && estado ? (
            <div className="rounded-[12px] border-2 border-ink/80 p-3">
              <p className="text-xs font-bold uppercase tracking-wider text-muted">Confira antes de mandar</p>
              <p className="mt-1 text-sm font-semibold text-ink">{descreverMudanca(pendente.acao, estado, pendente.valor)}</p>
              {pendente.acao === "orcamento" && pendente.valor !== undefined
                ? (() => {
                    const c = conferirOrcamento(plataforma, orcamento, pendente.valor);
                    return c.ok && c.avisos.length ? (
                      <ul className="mt-2 space-y-1 text-xs text-[#7a4b00]">
                        {c.avisos.map((a) => <li key={a} className="flex items-start gap-1.5"><CircleAlert size={13} className="mt-0.5 shrink-0" aria-hidden="true" />{a}</li>)}
                      </ul>
                    ) : null;
                  })()
                : null}
              <div className="mt-3 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={confirmar}
                  disabled={enviando}
                  className="painel-toque inline-flex h-10 items-center gap-1.5 rounded-full bg-ink px-4 text-sm font-semibold text-white disabled:opacity-60"
                >
                  {enviando ? <Loader2 size={14} className="animate-spin" aria-hidden="true" /> : null}
                  {enviando ? "Mandando e conferindo..." : `Confirmar no ${NOME[plataforma]}`}
                </button>
                <button type="button" disabled={enviando} onClick={() => setPendente(null)} className="painel-toque inline-flex h-10 items-center rounded-full border border-ink/15 px-4 text-sm font-semibold text-ink">
                  Voltar
                </button>
              </div>
            </div>
          ) : null}

          {/* ------------------------------------------------ ações */}
          {estado && !pendente && estado.status !== "removido" ? (
            pode ? (
              <div className="space-y-3">
                <button
                  type="button"
                  onClick={() => setPendente({ acao: ligado ? "pausar" : "ligar" })}
                  className={`painel-toque flex h-11 w-full items-center justify-center gap-2 rounded-full text-sm font-semibold ${
                    ligado ? "border border-[#b42318]/40 bg-white text-[#b42318]" : "bg-[#1e7a3a] text-white"
                  }`}
                >
                  {ligado ? <Pause size={15} aria-hidden="true" /> : <Play size={15} aria-hidden="true" />}
                  {ligado ? `Pausar ${linha.nivel === "anuncio" ? "o anúncio" : linha.nivel === "conjunto" ? "o conjunto" : "a campanha"}` : "Ligar de novo"}
                </button>

                {orcamento ? (
                  <div className="rounded-[12px] border border-ink/10 p-3">
                    <p className="flex items-center gap-1.5 text-xs font-bold text-ink">
                      <Wallet size={14} className="painel-cor" aria-hidden="true" /> Orçamento do dia
                      {orcamento.onde !== linha.nivel ? <span className="font-normal text-muted">(vale para {orcamento.onde === "campanha" ? "a campanha inteira" : "o conjunto inteiro"})</span> : null}
                    </p>
                    {orcamento.bloqueio ? (
                      <p className="mt-1 text-xs text-muted">{orcamento.bloqueio}</p>
                    ) : (
                      <>
                        {atalhos.length ? (
                          <div className="mt-2 flex flex-wrap gap-1.5">
                            {atalhos.map((a) => (
                              <button
                                key={a.rotulo}
                                type="button"
                                onClick={() => setValorDigitado(String(a.valor))}
                                className="painel-toque numeros inline-flex h-8 items-center gap-1 rounded-full border border-ink/12 bg-white px-3 text-xs font-semibold text-ink"
                              >
                                {a.rotulo} <span className="font-normal text-muted">{reais(a.valor)}</span>
                              </button>
                            ))}
                          </div>
                        ) : null}
                        <form
                          className="mt-2 flex items-end gap-2"
                          onSubmit={(e) => {
                            e.preventDefault();
                            if (conferencia?.ok) setPendente({ acao: "orcamento", valor: conferencia.valor });
                          }}
                        >
                          <label className="min-w-0 flex-1 text-[0.68rem] text-muted">
                            Novo valor por dia (R$)
                            <input
                              inputMode="decimal"
                              value={valorDigitado}
                              onChange={(e) => setValorDigitado(e.target.value.replace(/[^\d.,]/g, ""))}
                              placeholder={orcamento.diario != null ? String(orcamento.diario).replace(".", ",") : ""}
                              className="numeros mt-0.5 h-10 w-full rounded-[10px] border border-ink/15 px-3 text-sm text-ink"
                            />
                          </label>
                          <button type="submit" disabled={!conferencia?.ok} className="painel-toque painel-aba-ativa h-10 shrink-0 rounded-full px-4 text-sm font-semibold disabled:opacity-50">
                            Revisar
                          </button>
                        </form>
                        {conferencia && !conferencia.ok ? <p className="mt-1.5 text-xs text-[#b42318]">{conferencia.erro}</p> : null}
                      </>
                    )}
                  </div>
                ) : null}
              </div>
            ) : (
              <p className="rounded-[12px] bg-ink/[0.04] p-3 text-xs text-muted">Seu nível vê as campanhas. Quem pausa, liga e muda orçamento é o tráfego ou a diretoria.</p>
            )
          ) : null}

          {link ? (
            <a href={link} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-xs font-semibold text-muted underline decoration-current/30 underline-offset-2 hover:text-ink">
              Abrir no Gerenciador de Anúncios <ExternalLink size={12} aria-hidden="true" />
            </a>
          ) : null}

          {/* ------------------------------------------------ histórico */}
          {historico.length ? (
            <div>
              <p className="flex items-center gap-1.5 text-xs font-bold text-ink"><History size={14} aria-hidden="true" /> Mudanças feitas pelo painel</p>
              <ul className="mt-1.5 divide-y divide-ink/[0.06] text-xs">
                {historico.map((h) => (
                  <li key={h.id} className="py-1.5">
                    <span className="font-semibold text-ink">{ACAO[h.acao]}</span>
                    {h.acao === "orcamento" && typeof h.pedido.orcamento_dia === "number" ? (
                      <span className="numeros"> para {reais(h.pedido.orcamento_dia)}{typeof h.antes.orcamento_dia === "number" ? ` (era ${reais(h.antes.orcamento_dia)})` : ""}</span>
                    ) : null}
                    {h.resultado !== "ok" ? <span className="text-[#b42318]"> · {h.resultado === "nao_pegou" ? "não pegou" : h.resultado === "recusada" ? "recusada" : "erro"}</span> : null}
                    <span className="block text-muted">
                      {h.autor ?? "Alguém"} ·{" "}
                      {new Date(h.feitaEm).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </div>
      </section>
    </div>
  );

  return destino ? createPortal(conteudo, destino) : null;
}
