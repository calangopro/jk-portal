"use client";

import { Printer } from "lucide-react";
import type { PedidoDaFabrica } from "@/lib/fabrica/dados";
import { NOME_DA_PRIORIDADE, NOME_DO_TIPO, alteracoesAbertas, dataInterna, lerEntrega, lerEspecificacoes, nomeDaEtapa, type EtapaDaFabrica } from "@/lib/fabrica/etapas";

/**
 * A OS em 10 x 15 cm (cartão 131). Preto no branco, letra grande onde a
 * bancada lê de longe (o número da OS, a numeração, o texto a gravar) e o
 * resto pequeno. Sem valor em dinheiro: a fábrica não vê preço.
 *
 * O texto a gravar sai EXATAMENTE como foi escrito, numa caixa, com o local
 * (dentro, lateral, em cima) em cima dele.
 */
const dataBr = (iso: string | null | undefined) => (iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}` : "");

export function OsImpressa({ lista, etapas, hoje, faltaram }: { lista: { pedido: PedidoDaFabrica; qr: string }[]; etapas: EtapaDaFabrica[]; hoje: string; faltaram: number }) {
  return (
    <main className="min-h-dvh bg-[#e9e4da] p-4 text-[#111] sm:p-6 print:bg-white print:p-0">
      <style>{`
        @page { size: 100mm 150mm; margin: 0; }
        @media print { body { margin: 0; } .os-folha { break-after: page; box-shadow: none !important; margin: 0 !important; } .os-folha:last-child { break-after: auto; } }
      `}</style>

      <div className="mx-auto mb-4 max-w-md space-y-2 print:hidden">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h1 className="text-lg font-bold">{lista.length === 1 ? `OS ${lista[0].pedido.os ?? lista[0].pedido.ref}` : `${lista.length} OS para imprimir`}</h1>
            <p className="text-sm text-[#5d5850]">Etiqueta de 10 x 15 cm. Na impressão, tamanho real (100%) e sem margens.</p>
          </div>
          <button type="button" onClick={() => window.print()} className="inline-flex h-12 shrink-0 items-center gap-1.5 rounded-full bg-[#1a1815] px-5 text-base font-semibold text-white">
            <Printer size={17} aria-hidden="true" /> Imprimir
          </button>
        </div>
        {faltaram > 0 ? (
          <p className="rounded-[12px] bg-[#fcefd9] p-3 text-sm text-[#6d3505]">{faltaram === 1 ? "Um trabalho não está mais na fila" : `${faltaram} trabalhos não estão mais na fila`} e ficou de fora.</p>
        ) : null}
      </div>

      <div className="space-y-6 print:space-y-0">
        {lista.map(({ pedido: p, qr }) => (
          <Folha key={p.ref} p={p} qr={qr} etapas={etapas} hoje={hoje} />
        ))}
      </div>
    </main>
  );
}

function Folha({ p, qr, etapas, hoje }: { p: PedidoDaFabrica; qr: string; etapas: EtapaDaFabrica[]; hoje: string }) {
  const entrega = lerEntrega(p.entrega);
  const interna = dataInterna(p.prazo, p.prioridade);
  const urgente = p.prioridade !== "normal";
  const origem = p.origem === "loja" ? `Site, pedido ${p.pedido}` : p.origem === "por_fora" ? `Venda por fora${p.vendedor ? `, ${p.vendedor}` : ""}` : p.loja ?? "Loja física";
  const abertas = alteracoesAbertas(p.alteracoes);
  // A primeira linha do relato do balcão ("Pedido da loja, OS N, vendido por...") repete o cabeçalho.
  const fazer = (p.relato ?? "").split("\n").filter((l) => !/^Pedido da loja/i.test(l.trim())).join("\n").trim();

  return (
    <article
      className="os-folha relative mx-auto flex h-[150mm] w-[100mm] flex-col overflow-hidden bg-white p-[4mm] text-[9pt] leading-tight shadow-lg"
      style={{ fontFamily: "Arial, Helvetica, sans-serif" }}
    >
      <header className="flex items-start gap-[3mm] border-b-[0.6mm] border-black pb-[2mm]">
        <div className="min-w-0 flex-1">
          <p className="text-[8pt] font-bold uppercase tracking-[0.15em]">JK Alianças · Ordem de serviço</p>
          <p className="numeros text-[30pt] font-black leading-none">OS {p.os ?? "s/n"}</p>
          <p className="mt-[1mm] text-[8.5pt] font-semibold">{origem}</p>
        </div>
        <div className="h-[22mm] w-[22mm] shrink-0 [&>svg]:h-full [&>svg]:w-full" aria-label="QR do trabalho na fila" dangerouslySetInnerHTML={{ __html: qr }} />
      </header>

      {urgente ? (
        <p className="mt-[1.5mm] bg-black py-[1mm] text-center text-[12pt] font-black uppercase tracking-widest text-white">{NOME_DA_PRIORIDADE[p.prioridade]}</p>
      ) : null}

      <dl className="mt-[2mm] grid grid-cols-2 gap-x-[3mm] gap-y-[1.2mm]">
        <Campo rotulo="Cliente" valor={p.cliente ?? "-"} largo />
        <Campo rotulo="Tipo" valor={NOME_DO_TIPO[p.tipo]} />
        <Campo rotulo="Entrada" valor={dataBr(p.dia)} />
        <Campo rotulo="Prazo do cliente" valor={p.prazo ? dataBr(p.prazo) : "-"} forte={Boolean(p.prazo)} />
        <Campo rotulo="Fábrica até" valor={interna ? dataBr(interna) : "-"} forte={Boolean(interna && interna <= hoje)} />
        <Campo rotulo="Entrega" valor={entrega?.nome ?? p.entrega ?? "-"} largo />
      </dl>

      {p.nota ? <p className="mt-[1.5mm] border-l-[1mm] border-black pl-[1.5mm] text-[8.5pt]"><b>Anotação:</b> {p.nota}</p> : null}
      {abertas.length ? <p className="mt-[1mm] border-[0.4mm] border-black p-[1mm] text-[8.5pt] font-bold">ALTERAÇÃO: {abertas.map((a) => a.texto).join(" / ")}</p> : null}

      <section className="mt-[2mm] min-h-0 flex-1 overflow-hidden border-t-[0.4mm] border-black pt-[1.5mm]">
        {p.pecas.map((x, k) => {
          const specs = lerEspecificacoes(x.info);
          const aros = specs.filter((s) => s.tipo === "aro");
          const gravar = specs.filter((s) => s.tipo === "gravar");
          // O tipo já está no nome, e o modelo e o local da gravação aparecem nas caixas do texto.
          const modelo = specs.find((s) => /^modelo de grava/i.test(s.rotulo))?.valor.replace(/^Grava[çc][ãa]o\s*/i, "") ?? "";
          const outros = specs.filter((s) => s.tipo === "outro" && !/^(tipo|modelo de grava|local da grava)/i.test(s.rotulo));
          return (
            <div key={k} className="mb-[2mm] break-inside-avoid">
              <p className="text-[10pt] font-bold">
                {x.quantidade > 1 ? `${x.quantidade}x ` : ""}{x.nome}{x.referencia ? <span className="font-normal"> · cód. {x.referencia}</span> : null}
              </p>
              {aros.length ? (
                <p className="numeros mt-[0.5mm] flex flex-wrap gap-x-[3mm] text-[12pt] font-black">
                  {aros.map((a) => (
                    <span key={a.rotulo}>{a.rotulo.replace(/^Numera[çc][ãa]o\s*-?\s*/i, "") || "Nº"}: {a.valor}</span>
                  ))}
                </p>
              ) : null}
              {outros.length ? (
                <p className="mt-[0.5mm] text-[8.5pt]">
                  {outros.map((o) => `${o.rotulo}: ${o.valor}`).join(" · ")}
                </p>
              ) : null}
              {gravar.length ? (
                <div className="mt-[1mm] grid grid-cols-2 gap-[1mm]">
                  {gravar.map((g) => (
                    <div key={g.rotulo} className="min-w-0 border-[0.3mm] border-black px-[1.5mm] py-[0.6mm]">
                      <p className="text-[6.5pt] font-bold uppercase">{g.rotulo.replace(/^Grava[çc][ãa]o\s*-\s*/i, "")}{modelo ? ` · ${modelo}` : ""}</p>
                      <p className="text-[10.5pt] font-bold leading-tight [overflow-wrap:anywhere]">{g.valor}</p>
                    </div>
                  ))}
                </div>
              ) : null}
            </div>
          );
        })}
        {fazer ? <p className="mt-[1mm] whitespace-pre-line text-[8.5pt]"><b>O que fazer:</b> {fazer}</p> : null}
      </section>

      <footer className="mt-[1.5mm] flex items-center justify-between border-t-[0.3mm] border-black pt-[1mm] text-[7pt]">
        <span>{p.loja ? `Loja: ${p.loja}` : `Ref. ${p.ref.length > 14 ? p.ref.slice(0, 9) : p.ref}`}</span>
        <span>Etapa: {nomeDaEtapa(p.etapa, etapas)} · impressa {dataBr(hoje)}</span>
      </footer>
    </article>
  );
}

function Campo({ rotulo, valor, largo = false, forte = false }: { rotulo: string; valor: string; largo?: boolean; forte?: boolean }) {
  return (
    <div className={`min-w-0 ${largo ? "col-span-2" : ""}`}>
      <dt className="text-[6.5pt] font-bold uppercase tracking-wider text-[#444]">{rotulo}</dt>
      <dd className={`truncate ${forte ? "text-[10.5pt] font-black" : "text-[9.5pt] font-semibold"}`}>{valor}</dd>
    </div>
  );
}
