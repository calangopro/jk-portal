"use client";

import { useEffect, useState } from "react";
import { Minus, Plus } from "lucide-react";

/** Menos, o número, mais: grande, para o dedo. Digitar também vale (corrige o "travado no 1"). */
export function Contador({ valor, min, max, aoMudar, rotulo: nome }: { valor: number; min: number; max: number; aoMudar: (n: number) => void; rotulo: string }) {
  const [texto, setTexto] = useState(String(valor));
  useEffect(() => setTexto(String(valor)), [valor]);
  const fixar = (n: number) => aoMudar(Math.min(max, Math.max(min, Math.round(n))));
  return (
    <div className="inline-flex items-center gap-2" role="group" aria-label={nome}>
      <button type="button" onClick={() => fixar(valor - 1)} disabled={valor <= min} className="painel-toque inline-flex h-12 w-12 items-center justify-center rounded-full border border-ink/15 bg-white disabled:opacity-40" aria-label="Menos um">
        <Minus size={20} aria-hidden="true" />
      </button>
      <input
        value={texto}
        // Campo vazio enquanto a pessoa apaga para digitar outro número: só vira número ao sair.
        onChange={(e) => {
          const t = e.target.value.replace(/\D/g, "").slice(0, 3);
          setTexto(t);
          if (t && Number(t) >= min && Number(t) <= max) aoMudar(Number(t));
        }}
        onBlur={() => (texto ? fixar(Number(texto)) : setTexto(String(valor)))}
        onFocus={(e) => e.target.select()}
        inputMode="numeric"
        aria-label={nome}
        className="numeros h-12 w-16 rounded-[12px] border border-border bg-white text-center text-xl font-semibold"
      />
      <button type="button" onClick={() => fixar(valor + 1)} disabled={valor >= max} className="painel-toque inline-flex h-12 w-12 items-center justify-center rounded-full border border-ink/15 bg-white disabled:opacity-40" aria-label="Mais um">
        <Plus size={20} aria-hidden="true" />
      </button>
    </div>
  );
}

