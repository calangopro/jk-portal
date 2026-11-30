import { CircleCheck, Info, Sunrise, TriangleAlert } from "lucide-react";
import { LinkRapido } from "@/components/ui/LinkRapido";
import type { FraseDoResumo, ResumoDaManha as Resumo } from "@/lib/painel/resumo-da-manha";
import { COR_DO_TOM } from "@/lib/painel/tons";

/**
 * O resumo da manhã no alto da Visão geral (cartão 110): três frases sobre
 * ontem, cada uma com o link de onde agir. A mesma conta vai por push às 8h
 * para a diretoria. A cor diz bom, atenção ou ruim, sempre com ícone e palavra.
 */
const ICONE = { bom: CircleCheck, atencao: TriangleAlert, ruim: TriangleAlert, neutro: Info } as const;

function Linha({ f }: { f: FraseDoResumo }) {
  const Icone = ICONE[f.tom];
  const cor = f.tom === "neutro" ? undefined : COR_DO_TOM[f.tom].texto;
  return (
    <li className="flex items-start gap-2.5">
      <Icone size={15} className="mt-0.5 shrink-0" style={cor ? { color: cor } : undefined} aria-hidden="true" />
      <p className="min-w-0 text-sm leading-relaxed text-ink">
        {f.texto}
        {f.link ? (
          <>
            {" "}
            <LinkRapido href={f.link.href} className="font-semibold text-brand-nav underline decoration-ink/20 underline-offset-4 hover:decoration-[var(--setor)]">
              {f.link.rotulo}
            </LinkRapido>
          </>
        ) : null}
      </p>
    </li>
  );
}

export function ResumoDaManha({ r }: { r: Resumo }) {
  const [a, m, d] = r.dia.split("-");
  return (
    <section className="glass mt-6 rounded-[18px] p-5" aria-label="Resumo da manhã">
      <p className="eyebrow flex items-center gap-1.5">
        <Sunrise size={13} aria-hidden="true" /> Resumo da manhã, sobre {d}/{m}/{a}
      </p>
      <ul className="mt-3 space-y-2.5">
        {r.frases.map((f, i) => (
          <Linha key={i} f={f} />
        ))}
      </ul>
      <p className="mt-3 text-[0.7rem] text-muted">
        Regra escrita, sem inteligência artificial: o normal é a mediana do mesmo dia da semana nas oito semanas anteriores, e os limites de
        &quot;fora do normal&quot; são ponto de partida nosso.
      </p>
    </section>
  );
}
