"use client";

import { useState } from "react";
import { CalendarHeart, Loader2, MessageCircle, Undo2 } from "lucide-react";
import { linkDoWhatsapp } from "@/lib/balcao/regras";
import { fraseDoBalcao, porQueNaLista, type ItemDaListaDoBalcao } from "@/lib/balcao/lista-do-dia";
import type { ResultadoDoContato } from "./actions";

/**
 * A lista do dia da loja (cartão 116): quem chamar hoje, com o porquê, a frase
 * pronta do WhatsApp e o resultado do contato, que vai para o MESMO registro
 * da lista dos vendedores. "Não quer contato" e "Número errado" tiram o
 * cliente de todas as listas. Dá para desfazer no mesmo dia.
 */

const BOTOES: { resultado: ResultadoDoContato; nome: string }[] = [
  { resultado: "falei", nome: "Falei" },
  { resultado: "sem_resposta", nome: "Sem resposta" },
  { resultado: "vendeu", nome: "Vendeu" },
  { resultado: "nao_quer", nome: "Não quer contato" },
  { resultado: "numero_errado", nome: "Número errado" },
];

type Acoes = {
  registrar: (a: { ref: string; fonte: ItemDaListaDoBalcao["fonte"]; ocorrencia: string | null; resultado: ResultadoDoContato; cliente: string; motivo: string }) => Promise<{ ok: true; id: number } | { ok: false; erro: string }>;
  desfazer: (id: number) => Promise<{ ok: true } | { ok: false; erro: string }>;
};

export function ListaDoDiaDoBalcao({ itens, loja, hoje, acoes }: { itens: ItemDaListaDoBalcao[]; loja: string; hoje: string; acoes: Acoes }) {
  const [feitos, setFeitos] = useState<Record<string, { id: number; nome: string }>>({});
  const [ocupado, setOcupado] = useState<string | null>(null);
  const [erro, setErro] = useState<Record<string, string>>({});

  const registrar = async (i: ItemDaListaDoBalcao, resultado: ResultadoDoContato, nome: string) => {
    setOcupado(i.ref);
    setErro((e) => ({ ...e, [i.ref]: "" }));
    const r = await acoes
      .registrar({ ref: i.ref, fonte: i.fonte, ocorrencia: i.ocorrencia, resultado, cliente: i.clienteNome, motivo: porQueNaLista(i, hoje) })
      .catch(() => ({ ok: false as const, erro: "Não deu para registrar agora." }));
    setOcupado(null);
    if (r.ok) setFeitos((f) => ({ ...f, [i.ref]: { id: r.id, nome } }));
    else setErro((e) => ({ ...e, [i.ref]: r.erro }));
  };

  const desfazer = async (i: ItemDaListaDoBalcao) => {
    const feito = feitos[i.ref];
    if (!feito) return;
    setOcupado(i.ref);
    const r = await acoes.desfazer(feito.id).catch(() => ({ ok: false as const, erro: "Não deu para desfazer agora." }));
    setOcupado(null);
    if (r.ok) setFeitos((f) => Object.fromEntries(Object.entries(f).filter(([k]) => k !== i.ref)));
    else setErro((e) => ({ ...e, [i.ref]: r.erro }));
  };

  const faltam = itens.filter((i) => !feitos[i.ref]).length;
  return (
    <section className="glass mt-5 rounded-[18px] p-4" aria-labelledby="lista-do-dia-titulo">
      <h2 id="lista-do-dia-titulo" className="flex items-center gap-2 text-sm font-semibold text-ink">
        <CalendarHeart size={16} aria-hidden="true" /> Quem chamar hoje <span className="numeros text-xs text-muted">({faltam} de {itens.length})</span>
      </h2>
      <p className="mt-1 text-xs text-muted">
        Quem esteve na loja e não comprou (três toques: 1, 7 e 21 dias depois) e as datas especiais dos pedidos da loja na próxima semana. Ajuste a frase
        do seu jeito antes de mandar e marque o que aconteceu.
      </p>
      <ul className="mt-3 space-y-2.5">
        {itens.map((i) => {
          const feito = feitos[i.ref];
          const link = linkDoWhatsapp(i.telefone, fraseDoBalcao(i, loja));
          return (
            <li key={i.ref + (i.ocorrencia ?? "")} className={`rounded-[14px] border border-border/60 bg-white/70 p-3 ${feito ? "opacity-70" : ""}`}>
              <p className="text-sm font-semibold text-ink [overflow-wrap:anywhere]">{i.clienteNome}</p>
              <p className="mt-0.5 text-xs text-muted">{porQueNaLista(i, hoje)}</p>
              {feito ? (
                <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
                  <span className="font-semibold text-emerald-800">Registrado: {feito.nome}.</span>
                  <button type="button" disabled={ocupado === i.ref} onClick={() => desfazer(i)} className="inline-flex items-center gap-1 font-semibold text-brand-nav hover:underline disabled:opacity-60">
                    {ocupado === i.ref ? <Loader2 size={12} className="animate-spin" aria-hidden="true" /> : <Undo2 size={12} aria-hidden="true" />} Desfazer
                  </button>
                </div>
              ) : (
                <>
                  {link ? (
                    <a href={link} target="_blank" rel="noreferrer" className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-ink px-3 py-1.5 text-xs font-semibold text-white hover:bg-charcoal">
                      <MessageCircle size={13} aria-hidden="true" /> Chamar no WhatsApp com a frase
                    </a>
                  ) : null}
                  <div className="mt-2 flex flex-wrap gap-1.5" role="group" aria-label={`O que aconteceu com ${i.clienteNome}`}>
                    {BOTOES.map((b) => (
                      <button
                        key={b.resultado}
                        type="button"
                        disabled={ocupado === i.ref}
                        onClick={() => registrar(i, b.resultado, b.nome)}
                        className="rounded-full border border-border bg-white px-2.5 py-1 text-xs font-semibold text-ink hover:border-brand disabled:opacity-60"
                      >
                        {b.nome}
                      </button>
                    ))}
                  </div>
                </>
              )}
              {erro[i.ref] ? (
                <p role="alert" className="mt-1.5 text-xs text-wine">
                  {erro[i.ref]}
                </p>
              ) : null}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
