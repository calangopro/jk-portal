"use client";

import { useState } from "react";
import { Check, Loader2 } from "lucide-react";

/**
 * O botão "Conferida" de uma venda por fora que parecia repetida (cartão 104).
 * Some da lista na hora; o redesenho da página vem depois. A ação vem de fora,
 * para a tela poder ser vista sem sessão.
 */
export function BotaoConferida({ id, conferir }: { id: string; conferir: (id: string) => Promise<{ ok: true } | { ok: false; erro: string }> }) {
  const [estado, setEstado] = useState<"livre" | "indo" | "feito">("livre");
  const [erro, setErro] = useState<string | null>(null);
  if (estado === "feito") return <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-800"><Check size={13} aria-hidden="true" /> Conferida</span>;
  return (
    <span className="inline-flex flex-col items-end">
      <button
        type="button"
        disabled={estado === "indo"}
        onClick={async () => {
          setEstado("indo");
          setErro(null);
          const r = await conferir(id).catch(() => ({ ok: false as const, erro: "Não deu para marcar agora." }));
          if (r.ok) setEstado("feito");
          else {
            setEstado("livre");
            setErro(r.erro);
          }
        }}
        className="painel-toque inline-flex h-8 items-center gap-1.5 rounded-full border border-ink/12 bg-white px-3 text-xs font-semibold text-ink disabled:opacity-60"
      >
        {estado === "indo" ? <Loader2 size={12} className="animate-spin" aria-hidden="true" /> : <Check size={12} aria-hidden="true" />} Conferida
      </button>
      {erro ? <span className="mt-1 text-xs font-semibold text-[#b01919]">{erro}</span> : null}
    </span>
  );
}
