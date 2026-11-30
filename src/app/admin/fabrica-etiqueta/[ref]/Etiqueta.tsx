"use client";

import { useEffect, useState } from "react";
import { AlertTriangle, PencilLine, Printer } from "lucide-react";
import type { DadosDaEtiqueta } from "@/lib/fabrica/etiqueta-dados";
import { REMETENTE_EM_BRANCO, cepComTraco, faltaNaEtiqueta, lerRemetente, type Remetente } from "@/lib/fabrica/etiqueta";

const CHAVE = "jk:fabrica:remetente";

/**
 * A etiqueta em si. O remetente mora no `localStorage` do computador da
 * bancada: o painel não tem o endereço da fábrica guardado, e inventar um seria
 * pior que deixar a fábrica escrever uma vez.
 */
export function Etiqueta({ dados }: { dados: DadosDaEtiqueta }) {
  const [remetente, setRemetente] = useState<Remetente>(REMETENTE_EM_BRANCO);
  const [editando, setEditando] = useState(false);

  useEffect(() => {
    try {
      const lido = lerRemetente(JSON.parse(localStorage.getItem(CHAVE) ?? "null"));
      setRemetente(lido);
      if (!lido.linhas) setEditando(true);
    } catch {
      setEditando(true);
    }
  }, []);

  const guardar = (r: Remetente) => {
    setRemetente(r);
    try {
      localStorage.setItem(CHAVE, JSON.stringify(r));
    } catch {
      // Sem armazenamento, o remetente vale só nesta impressão.
    }
  };

  const e = dados.endereco;
  const falta = e ? faltaNaEtiqueta(e) : [];
  const retirada = dados.entrega?.tipo === "retirada";
  const titulo = [dados.os ? `OS ${dados.os}` : null, dados.pedido ? `Pedido ${dados.pedido}` : null].filter(Boolean).join(" · ");

  return (
    <main className="min-h-dvh bg-[#e9e4da] p-4 text-[#1a1815] sm:p-6 print:bg-white print:p-0">
      <style>{`@page { size: 100mm 150mm; margin: 0; } @media print { body { margin: 0; } }`}</style>

      <div className="mx-auto mb-4 max-w-md space-y-3 print:hidden">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h1 className="text-lg font-bold">Etiqueta de envio</h1>
            <p className="numeros text-sm text-[#5d5850]">{titulo}</p>
          </div>
          <button
            type="button"
            disabled={!e || retirada}
            onClick={() => window.print()}
            className="inline-flex h-11 shrink-0 items-center gap-1.5 rounded-full bg-[#1a1815] px-5 text-sm font-semibold text-white disabled:opacity-40"
          >
            <Printer size={16} aria-hidden="true" /> Imprimir
          </button>
        </div>
        <p className="text-xs text-[#5d5850]">Etiqueta de 10 x 15 cm. Na impressão, escolha tamanho real (100%) e sem margens.</p>

        {retirada ? (
          <Aviso>{dados.entrega?.nome}: este trabalho não sai pelo correio, então não precisa de etiqueta.</Aviso>
        ) : !e ? (
          <Aviso>{dados.motivo ?? "Não há endereço de entrega para este trabalho."}</Aviso>
        ) : falta.length ? (
          <Aviso>Falta {falta.join(", ")} no endereço. Confira antes de despachar.</Aviso>
        ) : null}

        <section className="rounded-[14px] bg-white p-3">
          <div className="flex items-center justify-between gap-2">
            <p className="text-sm font-semibold">Remetente</p>
            <button type="button" onClick={() => setEditando((v) => !v)} className="inline-flex h-9 items-center gap-1.5 rounded-full border border-[#d6d0c4] px-3 text-xs font-semibold">
              <PencilLine size={13} aria-hidden="true" /> {editando ? "Pronto" : "Mudar"}
            </button>
          </div>
          {editando ? (
            <div className="mt-2 space-y-2">
              <label className="block text-xs font-semibold text-[#5d5850]">
                Nome
                <input
                  value={remetente.nome}
                  maxLength={80}
                  onChange={(ev) => guardar({ ...remetente, nome: ev.target.value })}
                  className="mt-1 block h-10 w-full rounded-[10px] border border-[#d6d0c4] px-3 text-sm text-[#1a1815]"
                />
              </label>
              <label className="block text-xs font-semibold text-[#5d5850]">
                Endereço da fábrica, com CEP
                <textarea
                  value={remetente.linhas}
                  maxLength={300}
                  rows={3}
                  onChange={(ev) => guardar({ ...remetente, linhas: ev.target.value })}
                  placeholder={"Rua, número\nBairro, cidade, UF\nCEP"}
                  className="mt-1 block w-full rounded-[10px] border border-[#d6d0c4] px-3 py-2 text-sm text-[#1a1815]"
                />
              </label>
              <p className="text-xs text-[#5d5850]">Fica guardado neste computador. Escreva uma vez e vale para as próximas etiquetas.</p>
            </div>
          ) : (
            <p className="mt-1 whitespace-pre-line text-sm text-[#5d5850]">{remetente.linhas || "Sem endereço do remetente."}</p>
          )}
        </section>
      </div>

      {e && !retirada ? (
        <article
          className="mx-auto flex flex-col bg-white shadow-lg print:shadow-none"
          style={{ width: "100mm", height: "150mm", padding: "6mm", gap: "4mm", fontFamily: "Arial, Helvetica, sans-serif" }}
        >
          <header className="flex items-start justify-between" style={{ borderBottom: "0.6mm solid #000", paddingBottom: "3mm" }}>
            <div>
              <p style={{ fontSize: "9pt" }} className="font-bold uppercase">{dados.entrega?.nome ?? "Envio"}</p>
              <p style={{ fontSize: "8pt" }} className="numeros">{titulo}</p>
            </div>
            {dados.rastreio ? (
              <div className="text-right">
                <p style={{ fontSize: "6.5pt" }} className="uppercase">Rastreio</p>
                <p style={{ fontSize: "10pt" }} className="numeros font-bold">{dados.rastreio}</p>
              </div>
            ) : null}
          </header>

          <section className="flex-1">
            <p style={{ fontSize: "8pt", letterSpacing: "0.12em" }} className="font-bold uppercase">Destinatário</p>
            <p style={{ fontSize: "15pt", lineHeight: 1.15 }} className="mt-1 font-bold [overflow-wrap:anywhere]">{e.destinatario}</p>
            <div style={{ fontSize: "12pt", lineHeight: 1.3 }} className="mt-2 [overflow-wrap:anywhere]">
              {e.linhas.map((l, i) => (
                <p key={i}>{l}</p>
              ))}
              <p className="font-semibold">{[e.cidade, e.uf].filter(Boolean).join(" / ")}</p>
            </div>
            {e.cep ? (
              <p style={{ fontSize: "22pt", letterSpacing: "0.04em" }} className="numeros mt-3 font-black">CEP {cepComTraco(e.cep)}</p>
            ) : null}
          </section>

          <footer style={{ borderTop: "0.4mm solid #000", paddingTop: "3mm", fontSize: "8pt", lineHeight: 1.3 }}>
            <p style={{ fontSize: "7pt", letterSpacing: "0.12em" }} className="font-bold uppercase">Remetente</p>
            <p className="font-semibold">{remetente.nome}</p>
            <p className="whitespace-pre-line">{remetente.linhas}</p>
          </footer>
        </article>
      ) : null}
    </main>
  );
}

function Aviso({ children }: { children: React.ReactNode }) {
  return (
    <p role="status" className="flex items-start gap-2 rounded-[12px] bg-[#fcefd9] px-3 py-2 text-sm font-semibold text-[#6d3505]">
      <AlertTriangle size={15} className="mt-0.5 shrink-0" aria-hidden="true" />
      <span>{children}</span>
    </p>
  );
}
