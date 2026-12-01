"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Check, Loader2, Sparkles } from "lucide-react";
import type { CravacaoNaGaveta } from "./actions";
import { confirmarCravacao } from "./actions";

/**
 * A cravação e a gravação da peça (cartão 135), para conferir: o que a IA leu da descrição e da foto
 * vem preenchido e marcado "a confirmar"; a pessoa corrige o número e toca em Confirmar. Peça que a IA
 * não leu abre zerada, para quem souber preencher.
 */
export function CravacaoNaGaveta({ trayId, inicial }: { trayId: string; inicial: CravacaoNaGaveta | null }) {
  const router = useRouter();
  const [v, setV] = useState({
    pequenas: inicial?.pequenas ?? 0,
    grandes: inicial?.grandes ?? 0,
    laser: inicial?.laser ?? 0,
    manual: inicial?.manual ?? 0,
    torcida: inicial?.torcida ?? false,
  });
  const [aviso, setAviso] = useState<{ ok: boolean; texto: string } | null>(null);
  const [ocupado, comecar] = useTransition();

  const campo = (chave: "pequenas" | "grandes" | "laser" | "manual", rotulo: string) => (
    <label className="block min-w-0 text-xs font-semibold text-ink">
      {rotulo}
      <input
        inputMode="numeric"
        value={String(v[chave])}
        onChange={(e) => setV((x) => ({ ...x, [chave]: Number(e.target.value.replace(/\D/g, "")) || 0 }))}
        className="mt-1 h-10 w-full rounded-[10px] border border-border bg-white px-3 text-sm"
      />
    </label>
  );

  const confirmar = () =>
    comecar(async () => {
      setAviso(null);
      const r = await confirmarCravacao(trayId, v);
      setAviso(r.ok ? { ok: true, texto: "Conferido. O custo já usa estes números." } : { ok: false, texto: r.erro });
      if (r.ok) router.refresh();
    });

  return (
    <section className="mt-4 rounded-[12px] border border-border/70 p-3">
      <div className="flex flex-wrap items-center gap-2">
        <p className="text-sm font-semibold text-ink">Cravação e gravação do modelo</p>
        {inicial?.confirmada ? (
          <span className="inline-flex items-center gap-1 rounded-full bg-[#e6f4ea] px-2 py-0.5 text-xs font-semibold text-[#1e6b34]">
            <Check size={12} aria-hidden /> Conferido
          </span>
        ) : inicial ? (
          <span className="inline-flex items-center gap-1 rounded-full bg-[#fcefd9] px-2 py-0.5 text-xs font-semibold text-[#7a3d06]">
            <Sparkles size={12} aria-hidden /> Lido pela IA, a confirmar
          </span>
        ) : (
          <span className="text-xs text-muted">A IA ainda não leu esta peça.</span>
        )}
      </div>
      {inicial?.nota ? <p className="mt-1 text-xs text-muted [overflow-wrap:anywhere]">{inicial.nota}</p> : null}
      <p className="mt-1 text-xs text-muted">Do produto inteiro: num par, as pedras das duas peças somadas. Gravação é só a de FORA (lateral, em cima) e conta uma vez no produto, mesmo no par. Friso em relevo, a gravação interna e a do nome não contam.</p>
      <div className="mt-2 grid grid-cols-2 gap-2">
        {campo("pequenas", "Pedras até 1,5 mm")}
        {campo("grandes", "Pedras de 2 mm ou mais")}
      </div>
      <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1">
        <label className="inline-flex items-center gap-2 text-sm text-ink">
          <input type="checkbox" checked={v.laser > 0} onChange={(e) => setV((x) => ({ ...x, laser: e.target.checked ? 1 : 0 }))} />
          Gravação a laser por fora
        </label>
        <label className="inline-flex items-center gap-2 text-sm text-ink">
          <input type="checkbox" checked={v.manual > 0} onChange={(e) => setV((x) => ({ ...x, manual: e.target.checked ? 1 : 0 }))} />
          Gravação manual por fora
        </label>
      </div>
      <label className="mt-2 inline-flex items-center gap-2 text-sm text-ink">
        <input type="checkbox" checked={v.torcida} onChange={(e) => setV((x) => ({ ...x, torcida: e.target.checked }))} />
        Modelo torcido
      </label>
      <div className="mt-2 flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={confirmar}
          disabled={ocupado}
          className="inline-flex h-10 items-center gap-1.5 rounded-full bg-brand px-4 text-sm font-semibold text-ink hover:bg-brand-light disabled:opacity-60"
        >
          {ocupado ? <Loader2 size={14} className="animate-spin" aria-hidden /> : <Check size={14} aria-hidden />} Confirmar
        </button>
        {aviso ? <p role="status" className={`text-xs ${aviso.ok ? "text-brand-strong" : "text-wine"}`}>{aviso.texto}</p> : null}
      </div>
    </section>
  );
}
