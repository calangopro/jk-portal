"use client";

import { comCentavos, valorNaTela } from "@/lib/balcao/pecas";

/**
 * Dinheiro do jeito que a loja fala (cartão 131): digita "1299" ou "1.299,90",
 * e ao sair do campo o valor aparece com os centavos ("1.299,00"). Os botões
 * de centavos trocam só o fim, porque preço de joia termina em ,00, ,90 ou ,99
 * e no teclado do celular a vírgula é onde a pessoa mais erra.
 */
export function CampoDeValor({
  id, valor, aoMudar, rotulo, grande = false, centavos = true,
}: {
  id: string;
  valor: string;
  aoMudar: (v: string) => void;
  rotulo: string;
  grande?: boolean;
  centavos?: boolean;
}) {
  return (
    <div>
      <div className="relative">
        <span className={`pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 font-semibold text-muted ${grande ? "text-lg" : "text-base"}`}>R$</span>
        <input
          id={id}
          value={valor}
          aria-label={rotulo}
          onChange={(e) => aoMudar(e.target.value.replace(/[^\d.,]/g, "").slice(0, 13))}
          onBlur={() => valor && aoMudar(valorNaTela(valor))}
          inputMode="decimal"
          autoComplete="off"
          placeholder="0,00"
          className={`numeros w-full rounded-[12px] border border-border bg-white pl-11 pr-3 font-semibold text-ink ${grande ? "min-h-14 text-xl" : "min-h-12 text-lg"}`}
        />
      </div>
      {centavos ? (
        <div className="mt-2 flex flex-wrap gap-2" aria-label="Centavos">
          {[",00", ",90", ",99"].map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => aoMudar(comCentavos(valor, c))}
              className="painel-toque numeros inline-flex min-h-11 min-w-16 items-center justify-center rounded-full border border-ink/12 bg-white px-4 text-base font-semibold text-ink"
            >
              {c}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}
