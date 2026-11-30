"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { CalendarRange } from "lucide-react";
import {
  DIAS_NO_PERSONALIZADO, PERIODOS, hojeEmSaoPaulo, lerPersonalizado, rotuloDoPeriodo, somarDias, type ChaveDePeriodo,
} from "@/lib/vendas/periodo";

/**
 * Seletor de período das telas de resultado (vendas, vendedores, tráfego).
 *
 * Hoje, ontem, os períodos fixos e o personalizado, que abre duas datas logo
 * abaixo da faixa (dentro da faixa ele seria cortado pela rolagem lateral). No
 * celular os rótulos não quebram linha: se faltar largura, a faixa rola de
 * lado sozinha, sem empurrar a página.
 */
export function SeletorDePeriodo({
  atual, extra = "", periodos = PERIODOS,
}: {
  atual: ChaveDePeriodo | string;
  extra?: string;
  /** Os períodos fixos da tela. A fila da fábrica usa os dela (15, 30 e 60 dias, cartão 123). */
  periodos?: readonly { chave: string; rotulo: string }[];
}) {
  const router = useRouter();
  const personalizado = lerPersonalizado(atual);
  const hoje = hojeEmSaoPaulo();
  const [aberto, setAberto] = useState(false);
  const [de, setDe] = useState(personalizado?.de ?? somarDias(hoje, -13));
  const [ate, setAte] = useState(personalizado?.ate ?? hoje);
  const valido = !!lerPersonalizado(`${de}_${ate}`) && de <= ate && ate <= hoje;

  const pilula = (ativo: boolean) =>
    "shrink-0 whitespace-nowrap rounded-full px-3 py-1.5 text-xs font-semibold sm:px-3.5 " +
    (ativo ? "painel-aba-ativa" : "text-muted hover:text-ink");

  return (
    <div className="flex max-w-full flex-col items-stretch gap-2 sm:items-end">
      <nav aria-label="Período" className="flex max-w-full gap-1 overflow-x-auto rounded-full border border-border bg-surface/60 p-1">
        {periodos.map((p) => (
          <Link
            key={p.chave}
            href={`?periodo=${p.chave}${extra}`}
            scroll={false}
            aria-current={p.chave === atual ? "page" : undefined}
            className={pilula(p.chave === atual)}
          >
            {p.rotulo}
          </Link>
        ))}
        <button
          type="button"
          onClick={() => setAberto((a) => !a)}
          aria-expanded={aberto}
          aria-current={personalizado ? "page" : undefined}
          className={pilula(!!personalizado) + " inline-flex items-center gap-1"}
        >
          <CalendarRange className="h-3.5 w-3.5" aria-hidden />
          {personalizado ? rotuloDoPeriodo(atual as ChaveDePeriodo) : "Personalizado"}
        </button>
      </nav>

      {aberto && (
        <form
          className="flex flex-wrap items-end gap-2 rounded-2xl border border-border bg-surface p-3 text-xs"
          onSubmit={(e) => {
            e.preventDefault();
            if (!valido) return;
            setAberto(false);
            router.push(`?periodo=${de}_${ate}${extra}`, { scroll: false });
          }}
        >
          <label className="flex flex-col gap-1 font-semibold text-muted">
            De
            <input type="date" value={de} max={hoje} onChange={(e) => setDe(e.target.value)} className="rounded-lg border border-border bg-white px-2 py-1.5 text-sm text-ink" required />
          </label>
          <label className="flex flex-col gap-1 font-semibold text-muted">
            Até
            <input type="date" value={ate} max={hoje} onChange={(e) => setAte(e.target.value)} className="rounded-lg border border-border bg-white px-2 py-1.5 text-sm text-ink" required />
          </label>
          <button type="submit" disabled={!valido} className="painel-aba-ativa rounded-full px-4 py-2 font-semibold disabled:opacity-50">
            Ver
          </button>
          {!valido && de && ate && (
            <p className="basis-full text-[0.7rem] text-muted">
              A data final vem depois da inicial, não passa de hoje, e o período vai até {DIAS_NO_PERSONALIZADO} dias.
            </p>
          )}
        </form>
      )}
    </div>
  );
}
