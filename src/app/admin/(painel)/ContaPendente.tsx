import Link from "next/link";
import { ArrowRight, CircleAlert, CircleCheck, ClipboardList, TriangleAlert } from "lucide-react";
import { COR_DO_TOM } from "@/lib/painel/tons";
import type { Pendencia } from "@/lib/painel/conta-pendente";

/**
 * "O que falta para fechar a conta" (cartão 98): os dados vazios ou estimados
 * que mudam a margem, o CPA e o resultado do mês, do que pesa mais para o que
 * pesa menos, cada um com o lugar onde se preenche. Fica na Visão geral da
 * diretoria e no topo da Margem. Lista vazia vira a confirmação de conta fechada.
 */
export function ContaPendente({ itens, titulo = "O que falta para fechar a conta" }: { itens: Pendencia[]; titulo?: string }) {
  if (!itens.length) {
    return (
      <section aria-label={titulo} className="glass mt-6 flex items-start gap-2.5 rounded-[18px] p-4 text-sm" style={{ color: COR_DO_TOM.bom.texto }}>
        <CircleCheck size={16} className="mt-0.5 shrink-0" aria-hidden />
        <span>
          <span className="font-semibold">Conta fechada.</span> Nenhum dado de custo ou de meta está faltando.
        </span>
      </section>
    );
  }
  const altas = itens.filter((i) => i.gravidade === "alta").length;
  return (
    <section aria-label={titulo} className="glass mt-6 rounded-[18px] p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
        <p className="eyebrow flex items-center gap-1.5">
          <ClipboardList size={14} aria-hidden /> {titulo}
        </p>
        <p className="text-xs text-muted">
          {itens.length} {itens.length === 1 ? "item" : "itens"}
          {altas ? `, ${altas} ${altas === 1 ? "muda" : "mudam"} muito a conta` : ""}
        </p>
      </div>
      <p className="mt-1 max-w-3xl text-sm text-muted">
        Enquanto estes dados faltam, a margem, o CPA e o resultado do mês são estimativa. Os primeiros pesam mais.
      </p>
      <ul className="mt-4 grid grid-cols-1 gap-3 lg:grid-cols-2">
        {itens.map((i) => {
          const tom = i.gravidade === "alta" ? COR_DO_TOM.ruim : COR_DO_TOM.atencao;
          const Icone = i.gravidade === "alta" ? CircleAlert : TriangleAlert;
          return (
            <li key={i.chave} className="relative min-w-0 overflow-hidden rounded-[14px] bg-white/70 p-4 pl-5">
              <span className="absolute inset-y-0 left-0 w-1" style={{ background: tom.texto }} aria-hidden />
              <p className="flex items-start gap-1.5 text-sm font-semibold" style={{ color: tom.texto }}>
                <Icone size={15} className="mt-0.5 shrink-0" aria-hidden />
                <span className="min-w-0 break-words">
                  <span className="sr-only">{i.gravidade === "alta" ? "Muda muito a conta: " : "Atenção: "}</span>
                  {i.titulo}
                </span>
              </p>
              <p className="mt-1 break-words text-xs leading-relaxed text-muted">{i.texto}</p>
              <Link href={i.link.href} className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-brand-nav hover:underline">
                {i.link.rotulo} <ArrowRight size={12} aria-hidden />
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
