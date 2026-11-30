"use client";

import { useEffect, useRef } from "react";
import Link from "next/link";
import { ExternalLink, Flame, NotebookPen, X } from "lucide-react";
import type { PedidoDaFabrica } from "@/lib/fabrica/dados";
import { NOME_DO_TIPO, lerEntrega, lerEspecificacoes, nomeDaEtapa, situacaoDoPrazo, type EtapaDaFabrica } from "@/lib/fabrica/etapas";
import { nomeLimpo } from "@/lib/vendas/origem";
import { AlteracoesDoTrabalho, type DarCiencia } from "../(painel)/fabrica/Alteracoes";
import { emitirGarantiaNaFabrica, verFotoNaFabrica } from "../(painel)/fabrica/actions";
import { BotaoDeEtiqueta } from "../(painel)/fabrica/BotaoDeEtiqueta";
import { BotaoDaOs } from "../(painel)/fabrica/BotaoDaOs";
import { BotaoDeGarantia } from "../(painel)/fabrica/BotaoDeGarantia";
import { DaOs } from "../(painel)/fabrica/DaOs";

type Cores = { fundo: string; coluna: string; cartao: string; texto: string; apagado: string; borda: string };

/**
 * O trabalho inteiro, para a conferência antes de embalar (cartão 125): toda
 * peça com a foto e TODAS as escolhas do cliente (não só aro e gravação), o
 * relato e as fotos da OS, as alterações, a anotação, a entrega e o rastreio,
 * mais os botões da etiqueta de envio e da garantia.
 *
 * O cartão do quadro esconde o nome do cliente porque a TV fica à vista; aqui
 * ele aparece, porque a janela é aberta por quem está conferindo e fecha no
 * Esc. Telefone e valor continuam de fora.
 */
export function PedidoInteiro({
  p, etapas, hoje, cor, ciente, onFechar,
}: {
  p: PedidoDaFabrica;
  etapas: EtapaDaFabrica[];
  hoje: string;
  cor: Cores;
  ciente: DarCiencia;
  onFechar: () => void;
}) {
  const fechar = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    fechar.current?.focus();
    const esc = (e: KeyboardEvent) => e.key === "Escape" && onFechar();
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [onFechar]);

  const entrega = lerEntrega(p.entrega);
  const prazo = situacaoDoPrazo(p, hoje);
  const escuro = cor.fundo === "#14161a";
  const busca = p.os ?? p.pedido;
  const botao = "painel-toque inline-flex h-11 items-center gap-1.5 rounded-full px-4 text-sm font-semibold disabled:opacity-60";
  const dados: [string, string | null][] = [
    ["Etapa", nomeDaEtapa(p.etapa, etapas)],
    ["Pedido", p.pedido !== null ? String(p.pedido) : p.pedidoOrigem ? `${NOME_DO_TIPO[p.tipo]} do pedido ${p.pedidoOrigem}` : null],
    ["Tipo", p.tipo !== "venda_nova" ? NOME_DO_TIPO[p.tipo] : null],
    ["Cliente", p.cliente],
    ["Cidade", [p.cidade, p.uf].filter(Boolean).join(" / ") || null],
    ["Entrega", entrega?.nome ?? null],
    ["Endereço", p.endereco],
    ["Rastreio", p.rastreio],
    ["Prazo", prazo ? prazo.palavra : null],
    ["Pago em", p.dia ? p.dia.split("-").reverse().join("/") : null],
    ["Vendeu", p.vendedor],
    ["Loja", p.loja],
    ["OS de papel", p.numeroPapel],
  ];

  return (
    <div role="dialog" aria-modal="true" aria-label={`OS ${p.os ?? p.ref}, pedido inteiro`} className="fixed inset-0 z-[70] flex items-stretch justify-center bg-black/55 sm:items-center sm:p-4" onClick={onFechar}>
      <div
        className="flex max-h-dvh w-full max-w-2xl flex-col overflow-hidden sm:max-h-[92dvh] sm:rounded-[20px]"
        style={{ background: cor.cartao, color: cor.texto }}
        onClick={(e) => e.stopPropagation()}
      >
        <header className="flex shrink-0 items-start justify-between gap-3 px-4 pb-3 pt-4 sm:px-5" style={{ borderBottom: `1px solid ${cor.borda}` }}>
          <div className="min-w-0">
            <p className="numeros text-4xl font-black leading-none">{p.os ?? "sem OS"}</p>
            {p.prioridade !== "normal" ? (
              <p className="mt-2 inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-bold uppercase" style={{ background: "#fde8e8", color: "#9b1c1c" }}>
                <Flame size={12} aria-hidden="true" /> {p.prioridade === "motoboy" ? "Motoboy, precisa no dia" : "Urgente"}
              </p>
            ) : null}
          </div>
          <button ref={fechar} type="button" onClick={onFechar} aria-label="Fechar" className="painel-toque inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full" style={{ border: `1px solid ${cor.borda}` }}>
            <X size={20} aria-hidden="true" />
          </button>
        </header>

        <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4 sm:px-5">
          <dl className="grid grid-cols-1 gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
            {dados.filter(([, v]) => v).map(([r, v]) => (
              <div key={r} className="min-w-0">
                <dt className="text-xs font-semibold uppercase tracking-wide" style={{ color: cor.apagado }}>{r}</dt>
                <dd className="font-semibold [overflow-wrap:anywhere]">{v}</dd>
              </div>
            ))}
          </dl>

          <h3 className="mt-5 text-sm font-bold uppercase tracking-wide" style={{ color: cor.apagado }}>Peças</h3>
          <ul className="mt-2 space-y-3">
            {p.pecas.map((peca, i) => {
              const esp = lerEspecificacoes(peca.info);
              const foto = peca.miniatura ?? peca.foto;
              return (
                <li key={i} className="flex gap-3 rounded-[14px] p-3" style={{ border: `1px solid ${cor.borda}` }}>
                  {foto ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={foto} alt="" width={88} height={88} className="h-[5.5rem] w-[5.5rem] shrink-0 rounded-[10px] bg-white object-contain" />
                  ) : null}
                  <div className="min-w-0 flex-1">
                    <p className="text-base font-bold leading-snug">
                      <span className="numeros">{peca.quantidade}×</span> {nomeLimpo(peca.nome)}
                    </p>
                    {peca.referencia ? <p className="numeros text-xs" style={{ color: cor.apagado }}>Ref. {peca.referencia}</p> : null}
                    {esp.length ? (
                      <dl className="mt-2 space-y-1 text-sm">
                        {esp.map((e, j) => (
                          <div key={j} className={e.tipo === "gravar" ? "rounded-[8px] px-2 py-1" : ""} style={e.tipo === "gravar" ? { border: `1px dashed ${cor.borda}` } : undefined}>
                            <dt className="inline font-semibold" style={{ color: cor.apagado }}>{e.rotulo}: </dt>
                            {/* O texto a gravar sai EXATAMENTE como o cliente escreveu. */}
                            <dd className={`inline [overflow-wrap:anywhere] ${e.tipo === "outro" ? "" : "text-base font-bold"}`}>{e.valor}</dd>
                          </div>
                        ))}
                      </dl>
                    ) : null}
                  </div>
                </li>
              );
            })}
          </ul>

          <AlteracoesDoTrabalho lista={p.alteracoes} ciente={ciente} grande />
          <DaOs p={p} verFoto={verFotoNaFabrica} escuro={escuro} />
          {p.nota ? (
            <p className="mt-3 flex gap-1.5 rounded-[10px] px-3 py-2 text-sm font-semibold" style={{ background: "#fcefd9", color: "#6d3505" }}>
              <NotebookPen size={15} className="mt-0.5 shrink-0" aria-hidden="true" /> <span className="[overflow-wrap:anywhere]">{p.nota}</span>
            </p>
          ) : null}
        </div>

        <footer className="flex shrink-0 flex-wrap gap-2 px-4 py-3 sm:px-5" style={{ borderTop: `1px solid ${cor.borda}` }}>
          <BotaoDaOs referencia={p.ref} etapa={p.etapa} className={botao} style={{ border: `1px solid ${cor.borda}` }} />
          <BotaoDeEtiqueta referencia={p.ref} entrega={p.entrega} className={botao} style={{ border: `1px solid ${cor.borda}` }} />
          <BotaoDeGarantia referencia={p.ref} emitir={emitirGarantiaNaFabrica} className={`${botao} border ${escuro ? "border-[#353a43]" : "border-[#d6d0c4]"}`} />
          {busca ? (
            // A fila só aceita número na busca do endereço: a OS, ou o pedido.
            <Link href={`/admin/fabrica?busca=${busca}`} className={`${botao} ml-auto`} style={{ border: `1px solid ${cor.borda}` }}>
              <ExternalLink size={14} aria-hidden="true" /> Abrir na fila
            </Link>
          ) : null}
        </footer>
      </div>
    </div>
  );
}
