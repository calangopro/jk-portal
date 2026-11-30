"use client";

import { useState } from "react";
import dynamic from "next/dynamic";
import { Bike, Pencil, Plus, Store, Trash2, Truck } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { TETO_DE_PECAS, type ModoDeEntrega, type PecaDoFormulario, type ProducaoDoFormulario } from "@/lib/vendas/producao";
import { faltaNaPeca, resumoDaPeca, type ProdutoDaBusca } from "@/lib/balcao/pecas";
import { Contador } from "./Contador";

// A janela só baixa quando alguém toca em "Adicionar peça".
const EditorDePeca = dynamic(() => import("./EditorDePeca").then((m) => m.EditorDePeca), { ssr: false });

/**
 * As peças do pedido do balcão (cartão 131): um cartão grande por peça, com a
 * foto e o que foi escolhido, e o botão de adicionar outra sempre à vista.
 * Montar a peça é na janela `EditorDePeca`, um assunto por tela.
 */

const ENTREGAS: { chave: ModoDeEntrega; nome: string; Icone: LucideIcon }[] = [
  { chave: "retirada", nome: "Retira na loja", Icone: Store },
  { chave: "correios", nome: "Correios", Icone: Truck },
  { chave: "moto", nome: "Motoboy", Icone: Bike },
];

const campo = "w-full rounded-[12px] border border-border bg-white px-3 text-base text-ink min-h-12";
const rotulo = "block pb-1.5 text-sm font-semibold text-ink";

/** Peça vazia que veio de rascunho antigo (o formulário começava com uma): não aparece. */
export const pecaVazia = (p: PecaDoFormulario) => !p.nome.trim() && !p.codigo && !p.tipo;

export function PecasDoBalcao({
  producao, mudar, produtos, lojas, minhaLoja, alertar,
}: {
  producao: ProducaoDoFormulario;
  mudar: (p: ProducaoDoFormulario) => void;
  produtos: ProdutoDaBusca[];
  lojas: string[];
  minhaLoja: string;
  alertar: boolean;
}) {
  // `null`: janela fechada. `-1`: peça nova. Outro número: a peça daquela posição.
  const [editando, setEditando] = useState<number | null>(null);
  const pecas = producao.pecas.filter((p) => !pecaVazia(p));
  const porMudar = (lista: PecaDoFormulario[]) => mudar({ ...producao, pecas: lista });
  const fotoDe = (codigo: string | null) => (codigo ? produtos.find((x) => x.codigo === codigo)?.miniatura ?? null : null);
  const lojasDaLista = producao.loja && !lojas.includes(producao.loja) ? [producao.loja, ...lojas] : lojas;

  return (
    <div className="space-y-3">
      {pecas.map((p, k) => {
        const foto = fotoDe(p.codigo);
        const falta = faltaNaPeca(p);
        return (
          <article key={k} className={`min-w-0 rounded-[16px] border-2 bg-white p-3 ${falta.length ? "border-[#9a4a07]/50" : "border-ink/10"}`}>
            <div className="flex items-start gap-3">
              {foto ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={foto} alt="" width={72} height={72} className="h-[72px] w-[72px] shrink-0 rounded-[12px] border border-ink/10 bg-white object-contain" />
              ) : null}
              <div className="min-w-0 flex-1">
                <p className="text-xs font-semibold uppercase tracking-wider text-muted">Peça {k + 1}</p>
                <h3 className="text-base font-semibold leading-snug text-ink [overflow-wrap:anywhere]">{p.nome || "Peça sem nome"}</h3>
                <ul className="mt-1 space-y-0.5 text-sm text-ink/80">
                  {resumoDaPeca(p).map((l) => (
                    <li key={l} className="[overflow-wrap:anywhere]">{l}</li>
                  ))}
                </ul>
                {falta.length ? <p className="mt-1 text-sm font-semibold text-[#9a4a07]">Falta {falta.join(" e ")}.</p> : null}
              </div>
            </div>
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
              <Contador valor={p.quantidade} min={1} max={20} aoMudar={(n) => porMudar(pecas.map((x, j) => (j === k ? { ...x, quantidade: n } : x)))} rotulo={`Quantidade da peça ${k + 1}`} />
              <div className="flex gap-2">
                <button type="button" onClick={() => setEditando(k)} className="painel-toque inline-flex min-h-12 items-center gap-1.5 rounded-full border border-ink/15 bg-white px-4 text-base font-semibold">
                  <Pencil size={16} aria-hidden="true" /> Mudar
                </button>
                <button type="button" onClick={() => porMudar(pecas.filter((_, j) => j !== k))} className="painel-toque inline-flex min-h-12 items-center gap-1.5 rounded-full border border-ink/15 bg-white px-4 text-base font-semibold text-[#b01919]" aria-label={`Tirar a peça ${k + 1}`}>
                  <Trash2 size={16} aria-hidden="true" /> Tirar
                </button>
              </div>
            </div>
          </article>
        );
      })}

      {pecas.length < TETO_DE_PECAS ? (
        <button
          type="button"
          onClick={() => setEditando(-1)}
          className={`painel-toque flex min-h-16 w-full items-center justify-center gap-2 rounded-[16px] border-2 border-dashed bg-white text-lg font-semibold text-ink ${alertar && !pecas.length ? "border-[#9a4a07]" : "border-[var(--setor)]/60"}`}
        >
          <Plus size={22} className="text-[var(--setor)]" aria-hidden="true" /> {pecas.length ? "Adicionar outra peça" : "Adicionar peça"}
        </button>
      ) : null}

      <fieldset className="min-w-0 rounded-[16px] border border-ink/10 bg-white/70 p-3">
        <legend className="px-1 text-base font-semibold text-ink">Como o cliente recebe?</legend>
        <div role="radiogroup" aria-label="Como o cliente recebe" className="grid grid-cols-3 gap-2">
          {ENTREGAS.map((e) => (
            <button
              key={e.chave}
              type="button"
              role="radio"
              aria-checked={producao.entrega === e.chave}
              onClick={() => mudar({ ...producao, entrega: e.chave, loja: e.chave === "retirada" ? producao.loja || minhaLoja : producao.loja })}
              className={`painel-toque flex min-h-16 flex-col items-center justify-center gap-1 rounded-[14px] border-2 px-1 text-sm font-semibold ${producao.entrega === e.chave ? "border-[var(--setor)] bg-[color-mix(in_srgb,var(--setor)_10%,white)]" : "border-ink/10 bg-white"}`}
            >
              <e.Icone size={22} aria-hidden="true" /> {e.nome}
            </button>
          ))}
        </div>

        {producao.entrega === "retirada" ? (
          <div className="mt-3">
            <label className={rotulo} htmlFor="balcao-loja-retirada">Em qual loja?</label>
            <select id="balcao-loja-retirada" value={producao.loja} onChange={(e) => mudar({ ...producao, loja: e.target.value })} className={campo}>
              <option value="">Escolha a loja</option>
              {lojasDaLista.map((l) => (
                <option key={l} value={l}>{l}{l === minhaLoja ? " (esta loja)" : ""}</option>
              ))}
            </select>
          </div>
        ) : producao.entrega === "a_combinar" ? (
          <p className="mt-3 text-sm text-muted">Chegou como &ldquo;a combinar&rdquo;. Escolha retirada, Correios ou motoboy.</p>
        ) : (
          <div className="mt-3 grid gap-2 sm:grid-cols-[1fr_6rem]">
            <div className="sm:col-span-2">
              <label className={rotulo} htmlFor="balcao-endereco">Endereço, com número e CEP</label>
              <textarea id="balcao-endereco" value={producao.endereco} onChange={(e) => mudar({ ...producao, endereco: e.target.value.slice(0, 300) })} rows={2} className={`${campo} py-2.5`} />
            </div>
            <div>
              <label className={rotulo} htmlFor="balcao-cidade">Cidade</label>
              <input id="balcao-cidade" value={producao.cidade} onChange={(e) => mudar({ ...producao, cidade: e.target.value.slice(0, 80) })} className={campo} />
            </div>
            <div>
              <label className={rotulo} htmlFor="balcao-uf">Estado</label>
              <input id="balcao-uf" value={producao.uf} onChange={(e) => mudar({ ...producao, uf: e.target.value.toUpperCase().replace(/[^A-Z]/g, "").slice(0, 2) })} placeholder="SP" className={`${campo} numeros uppercase`} />
            </div>
          </div>
        )}
      </fieldset>

      {editando !== null ? (
        <EditorDePeca
          inicial={editando >= 0 ? pecas[editando] ?? null : null}
          produtos={produtos}
          aoFechar={() => setEditando(null)}
          aoSalvar={(p) => {
            porMudar(editando >= 0 ? pecas.map((x, j) => (j === editando ? p : x)) : [...pecas, p]);
            setEditando(null);
          }}
        />
      ) : null}
    </div>
  );
}
