"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Check, CircleAlert, Loader2, Send, TriangleAlert } from "lucide-react";
import type { Previa, Resultado } from "@/lib/loja/alterar";
import { gravarItemDaCampanha, marcarNaPlanilhaDaTray, pedidosDePromocao, preverItemDaCampanha } from "../actions";

/**
 * Cartão 114: a campanha aprovada vai para a loja pela API, produto a produto,
 * pelo caminho único de escrita da loja (lê, grava só promoção e datas, lê de
 * novo, registra). Dois passos, e o do meio não se pula: CONFERIR (lê cada
 * produto na Tray e mostra o antes e depois) e LEVAR (grava, com dois toques).
 *
 * Anda devagar de propósito: a Tray aceita 180 chamadas por minuto e a leitura
 * de pedidos divide esse limite. O que falhar fica na lista para tentar de novo.
 */
type Linha = { codigo: string; nome: string };
type Conferido = { linha: Linha; previa: Previa | { estado: "erro"; erro: string } };
type Gravado = { linha: Linha; r: Resultado };

const esperar = (ms: number) => new Promise((r) => setTimeout(r, ms));
const PAUSA_DA_LEITURA = 450;
const PAUSA_DA_GRAVACAO = 1300;

const botao = "inline-flex h-9 items-center gap-1.5 rounded-full px-4 text-sm font-semibold disabled:opacity-60";

function motivo(p: Conferido["previa"] | Resultado): string {
  switch (p.estado) {
    case "nao_autorizada":
      return "a loja não está autorizada no painel";
    case "nao_achado":
      return "produto não achado na loja";
    case "invalida":
    case "recusada":
    case "erro":
      return p.erro;
    default:
      return "";
  }
}

export function LevarPelaApi({ campanhaId }: { campanhaId: string }) {
  const router = useRouter();
  const [fase, setFase] = useState<"livre" | "conferindo" | "conferido" | "levando" | "feito">("livre");
  const [progresso, setProgresso] = useState({ feito: 0, total: 0 });
  const [conferidos, setConferidos] = useState<Conferido[]>([]);
  const [gravados, setGravados] = useState<Gravado[]>([]);
  const [confirmar, setConfirmar] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  const comMudanca = conferidos.filter((c) => c.previa.estado === "previa" && c.previa.mudancas.length > 0);
  const jaNaLoja = conferidos.filter((c) => c.previa.estado === "previa" && c.previa.mudancas.length === 0);
  const comProblema = conferidos.filter((c) => c.previa.estado !== "previa");

  const conferir = async () => {
    setErro(null);
    setConfirmar(false);
    setGravados([]);
    const r = await pedidosDePromocao(campanhaId).catch(() => null);
    if (!r || !r.ok) return setErro(r && !r.ok ? r.erro : "Não deu para ler a campanha.");
    const linhas = r.pedidos.filter((p) => p.codigo).map((p) => ({ codigo: String(p.codigo), nome: p.nome }));
    setFase("conferindo");
    setProgresso({ feito: 0, total: linhas.length });
    const lista: Conferido[] = [];
    for (const linha of linhas) {
      const previa = await preverItemDaCampanha(campanhaId, linha.codigo).catch(() => ({ estado: "erro" as const, erro: "Não deu para ler este produto agora." }));
      lista.push({ linha, previa });
      setProgresso({ feito: lista.length, total: linhas.length });
      await esperar(PAUSA_DA_LEITURA);
    }
    setConferidos(lista);
    setFase("conferido");
  };

  const levar = async (quais: Linha[]) => {
    setConfirmar(false);
    setFase("levando");
    setProgresso({ feito: 0, total: quais.length });
    const lista: Gravado[] = [];
    for (const linha of quais) {
      const r = await gravarItemDaCampanha(campanhaId, linha.codigo).catch(() => ({ estado: "erro" as const, erro: "A ligação caiu no meio. Confira na loja e tente de novo." }));
      lista.push({ linha, r });
      setProgresso({ feito: lista.length, total: quais.length });
      await esperar(PAUSA_DA_GRAVACAO);
    }
    setGravados(lista);
    setFase("feito");
    if (lista.every((g) => g.r.estado === "ok" || g.r.estado === "sem_mudanca")) {
      await marcarNaPlanilhaDaTray(campanhaId).catch(() => null);
      router.refresh();
    }
  };

  const falharam = gravados.filter((g) => g.r.estado !== "ok" && g.r.estado !== "sem_mudanca");
  const pct = progresso.total > 0 ? Math.round((progresso.feito / progresso.total) * 100) : 0;

  return (
    <div className="rounded-[14px] border border-border bg-white/70 p-4">
      <p className="text-sm font-semibold text-ink">Levar para a loja pela API (recomendado)</p>
      <p className="mt-1 text-xs leading-relaxed text-muted">
        O painel lê cada produto na Tray, mostra o antes e depois e só grava o preço da promoção e as datas, sem tocar no estoque. Tudo fica no
        histórico de alterações da loja.
      </p>

      {fase === "livre" ? (
        <button type="button" onClick={conferir} className={`${botao} mt-3 bg-ink text-white hover:bg-charcoal`}>
          <Check size={14} aria-hidden="true" /> Conferir na loja
        </button>
      ) : null}

      {fase === "conferindo" || fase === "levando" ? (
        <div className="mt-3" aria-live="polite">
          <p className="flex items-center gap-1.5 text-xs text-ink">
            <Loader2 size={13} className="animate-spin" aria-hidden="true" />
            {fase === "conferindo" ? "Lendo na loja" : "Gravando na loja"}: {progresso.feito} de {progresso.total}
          </p>
          <div className="mt-2 h-2 overflow-hidden rounded-full bg-ink/8" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct}>
            <div className="h-full rounded-full bg-[var(--setor)]" style={{ width: `${pct}%` }} />
          </div>
        </div>
      ) : null}

      {fase === "conferido" ? (
        <div className="mt-3 space-y-2 text-xs">
          <p className="text-ink">
            <span className="font-semibold">{comMudanca.length}</span> {comMudanca.length === 1 ? "produto muda" : "produtos mudam"} na loja
            {jaNaLoja.length ? `; ${jaNaLoja.length} já ${jaNaLoja.length === 1 ? "está" : "estão"} com a promoção` : ""}
            {comProblema.length ? `; ${comProblema.length} com problema` : ""}.
          </p>
          {comMudanca.length ? (
            <ul className="max-h-64 space-y-1.5 overflow-y-auto pr-1">
              {comMudanca.map((c) =>
                c.previa.estado === "previa" ? (
                  <li key={c.linha.codigo} className="rounded-[10px] bg-surface/70 px-2.5 py-1.5">
                    <p className="font-semibold text-ink [overflow-wrap:anywhere]">{c.linha.nome}</p>
                    {c.previa.mudancas.map((m) => (
                      <p key={m.campo} className="text-muted">
                        {m.rotulo}: {m.antes} → <span className="font-semibold text-ink">{m.depois}</span>
                      </p>
                    ))}
                    {c.previa.avisos.map((a) => (
                      <p key={a} className="flex items-start gap-1 text-[#9a4a07]">
                        <TriangleAlert size={11} className="mt-0.5 shrink-0" aria-hidden="true" /> {a}
                      </p>
                    ))}
                  </li>
                ) : null,
              )}
            </ul>
          ) : null}
          {comProblema.length ? (
            <ul className="space-y-1">
              {comProblema.map((c) => (
                <li key={c.linha.codigo} className="flex items-start gap-1 text-wine">
                  <CircleAlert size={12} className="mt-0.5 shrink-0" aria-hidden="true" /> {c.linha.nome}: {motivo(c.previa)}
                </li>
              ))}
            </ul>
          ) : null}
          <div className="flex flex-wrap gap-2 pt-1">
            {comMudanca.length ? (
              <button
                type="button"
                onClick={() => (confirmar ? levar(comMudanca.map((c) => c.linha)) : setConfirmar(true))}
                className={`${botao} ${confirmar ? "bg-wine text-white" : "bg-ink text-white hover:bg-charcoal"}`}
              >
                <Send size={14} aria-hidden="true" />
                {confirmar ? `Confirmar: levar ${comMudanca.length} para a loja` : `Levar ${comMudanca.length} para a loja`}
              </button>
            ) : null}
            <button type="button" onClick={conferir} className={`${botao} border border-border text-ink hover:border-brand`}>
              Conferir de novo
            </button>
          </div>
          {confirmar ? <p className="text-muted">Toque de novo para confirmar. O preço muda na loja na hora.</p> : null}
        </div>
      ) : null}

      {fase === "feito" ? (
        <div className="mt-3 space-y-1.5 text-xs" aria-live="polite">
          <p className="flex items-center gap-1.5 font-semibold text-emerald-800">
            <Check size={13} aria-hidden="true" /> {gravados.length - falharam.length} de {gravados.length} levados para a loja e conferidos.
          </p>
          {falharam.length ? (
            <>
              <ul className="space-y-1">
                {falharam.map((g) => (
                  <li key={g.linha.codigo} className="flex items-start gap-1 text-wine">
                    <CircleAlert size={12} className="mt-0.5 shrink-0" aria-hidden="true" /> {g.linha.nome}: {motivo(g.r)}
                  </li>
                ))}
              </ul>
              <button type="button" onClick={() => levar(falharam.map((g) => g.linha))} className={`${botao} border border-border text-ink hover:border-brand`}>
                Tentar de novo os {falharam.length} que falharam
              </button>
            </>
          ) : null}
        </div>
      ) : null}

      {erro ? (
        <p role="alert" className="mt-2 text-xs text-wine">
          {erro}
        </p>
      ) : null}
    </div>
  );
}
