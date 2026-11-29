import Link from "next/link";
import { COR_DO_TOM } from "@/lib/painel/tons";
import type { CpaDaMeta } from "@/lib/custos/medias";

const reais = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const pct = (v: number) => `${(v * 100).toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%`;
const vezes = (v: number) => v.toLocaleString("pt-BR", { maximumFractionDigits: 1 });

/**
 * O CPA da META (cartão 97): a meta de anúncio gravada em Margem virada em
 * dinheiro por venda, com o que sobra da venda média se o anúncio ficar nela.
 * Ao lado, na chave "Hoje", fica o CPA ideal medido nos últimos 30 dias.
 */
export function CartaoDaMeta({ m }: { m: CpaDaMeta }) {
  const acima = m.passou !== null && m.passou > 0;
  const tom = m.passou === null ? "atencao" : acima ? "ruim" : m.parcial ? "atencao" : "bom";
  const cabeNoAlvo = m.alvo === null || m.sobra >= m.alvo;
  const maximo = Math.max(m.cpaMeta, m.cpaReal ?? 0, 1) * 1.15;
  const x = (v: number) => `${Math.max(0, Math.min(100, (v / maximo) * 100))}%`;

  return (
    <section aria-label="CPA da meta" className="glass mt-6 rounded-[18px] p-5">
      <p className="eyebrow">CPA da meta</p>
      <div className="mt-1 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <p className="numeros text-3xl font-semibold text-ink">
          {reais(m.cpaMeta)}
          <span className="ml-2 text-base font-medium text-muted">por venda</span>
        </p>
        <p className="text-sm text-muted">
          ROAS {vezes(m.roasMeta)} · meta de {pct(m.anuncio)} do faturamento
        </p>
      </div>
      <p className="mt-1 text-sm text-muted">
        A meta diz quanto de cada venda pode ir para anúncio. Com o ticket médio de {reais(m.ticket)}, {pct(m.anuncio)} dá{" "}
        {reais(m.cpaMeta)} por venda: é o lance de custo por compra no Meta e no Google, e cada R$ 1 de anúncio precisa trazer{" "}
        {reais(m.roasMeta)} de venda.
      </p>

      {/* A régua: a meta contra o que se gasta hoje. */}
      <div className="relative mt-5 h-3 rounded-full bg-ink/[0.07]" role="img" aria-label={`Meta ${reais(m.cpaMeta)}${m.cpaReal !== null ? `, hoje ${reais(m.cpaReal)}` : ""}`}>
        <span className="absolute inset-y-0 left-0 rounded-full" style={{ width: x(m.cpaMeta), background: "#1b1b1b" }} />
        {m.cpaReal !== null ? (
          <span className="absolute -top-1.5 h-6 w-1 rounded-full" style={{ left: `calc(${x(m.cpaReal)} - 2px)`, background: COR_DO_TOM[tom].texto }} aria-hidden="true" />
        ) : null}
      </div>
      <div className="mt-1 flex justify-between text-[0.68rem] text-muted">
        <span>R$ 0</span>
        <span>meta {reais(m.cpaMeta)}</span>
      </div>

      <dl className="mt-4 grid grid-cols-1 gap-x-8 gap-y-2.5 sm:grid-cols-2">
        <Linha rotulo="Gastando hoje" valor={m.cpaReal !== null ? reais(m.cpaReal) : "sem gasto lançado"} apoio={m.roasReal ? `ROAS ${vezes(m.roasReal)}` : null} dica="o gasto de anúncio dos últimos 30 dias dividido pelas vendas pagas, da loja online e por fora" />
        <Linha
          rotulo={acima ? "Passa da meta em" : "Abaixo da meta em"}
          valor={m.passou !== null ? reais(Math.abs(m.passou)) : "sem número"}
          apoio={m.cpaReal !== null ? `${pct(Math.abs(m.passou ?? 0) / m.cpaMeta)}` : null}
          dica="por venda, comparando o gasto de hoje com o da meta"
          cor={m.passou !== null ? COR_DO_TOM[acima ? "ruim" : "bom"].texto : undefined}
        />
        <Linha
          rotulo="Sobra da venda com a meta"
          valor={reais(m.sobra)}
          apoio={pct(m.fracao)}
          dica={m.alvo !== null ? `antes do custo fixo; o alvo é ${pct(m.alvoFracao ?? 0)} (${reais(m.alvo)})` : "antes do custo fixo"}
          cor={COR_DO_TOM[cabeNoAlvo ? "bom" : "ruim"].texto}
        />
        {m.lucro !== null ? (
          <Linha
            rotulo="Depois do custo fixo"
            valor={reais(m.lucro)}
            apoio={null}
            dica="a sobra menos o custo fixo do mês dividido pelas vendas de hoje: com mais vendas, o fixo por venda cai"
            cor={COR_DO_TOM[m.lucro >= 0 ? "bom" : "ruim"].texto}
          />
        ) : null}
      </dl>

      {m.volume || m.verba ? <VolumeDaMeta m={m} /> : null}

      <p className="mt-4 rounded-[10px] px-3 py-2 text-xs leading-snug" style={{ background: COR_DO_TOM[tom].fundo, color: COR_DO_TOM[tom].texto }}>
        {m.passou === null
          ? "Sem gasto de anúncio lançado nos últimos 30 dias para comparar com a meta."
          : acima
            ? `Hoje cada venda custa ${reais(m.passou)} a mais de anúncio do que a meta. Para chegar nela, o ROAS precisa ir de ${vezes(m.roasReal ?? 0)} para ${vezes(m.roasMeta)}.`
            : "O anúncio está dentro da meta."}
        {m.parcial ? " A sobra ainda não desconta tudo: falta custo na conta (veja a chave Hoje)." : ""}
      </p>
      <p className="mt-3 text-xs leading-relaxed text-muted">
        A meta e a margem ideal se mudam em{" "}
        <Link href="/admin/margem" className="font-semibold text-brand-nav hover:underline">
          Margem
        </Link>
        . O ticket médio, os custos por venda e o gasto de hoje são dos últimos 30 dias.
      </p>
      <ReguaDoCpa />
    </section>
  );
}

function Linha({ rotulo, valor, apoio, dica, cor }: { rotulo: string; valor: string; apoio: string | null; dica: string; cor?: string }) {
  return (
    <div>
      <div className="flex items-baseline justify-between gap-3">
        <dt className="text-sm text-ink">{rotulo}</dt>
        <dd className="numeros text-sm font-semibold" style={{ color: cor ?? "var(--color-ink)" }}>
          {valor}
          {apoio ? <span className="ml-1.5 text-xs font-normal text-muted">{apoio}</span> : null}
        </dd>
      </div>
      <p className="text-[0.68rem] leading-snug text-muted">{dica}</p>
    </div>
  );
}

/** O volume que faz o custo fixo caber com o anúncio na meta, e a verba do mês na meta (cartão 98). */
function VolumeDaMeta({ m }: { m: CpaDaMeta }) {
  const v = m.volume;
  const fecha = v && v.vendasParaOFixo !== null && v.vendasParaOFixo <= v.vendas;
  return (
    <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
      {v ? (
        <div className="rounded-[12px] bg-white/70 p-3.5">
          <p className="text-xs font-semibold uppercase tracking-wider text-muted">Vendas para o custo fixo caber</p>
          {v.vendasParaOFixo !== null ? (
            <>
              <p className="numeros mt-1 text-2xl font-semibold" style={{ color: COR_DO_TOM[fecha ? "bom" : "ruim"].texto }}>
                {v.vendasParaOFixo.toLocaleString("pt-BR")} <span className="text-sm font-medium text-muted">em 30 dias</span>
              </p>
              <p className="mt-1 text-xs leading-snug text-muted">
                Hoje são {v.vendas.toLocaleString("pt-BR")}.{" "}
                {fecha
                  ? "Com o anúncio na meta, o volume de hoje já paga o custo fixo."
                  : `Faltam ${(v.vendasParaOFixo - v.vendas).toLocaleString("pt-BR")} vendas (${reais((v.vendasParaOFixo - v.vendas) * m.ticket)} a mais de faturamento) para os ${reais(v.fixoNoPeriodo)} de custo fixo caberem com o anúncio na meta.`}
              </p>
            </>
          ) : (
            <p className="mt-1 text-sm" style={{ color: COR_DO_TOM.ruim.texto }}>
              Com o anúncio na meta, a venda média não deixa sobra: nenhum volume paga o custo fixo. O caminho é preço ou custo.
            </p>
          )}
        </div>
      ) : null}
      {m.verba ? (
        <div className="rounded-[12px] bg-white/70 p-3.5">
          <p className="text-xs font-semibold uppercase tracking-wider text-muted">Verba de anúncio no mês, na meta</p>
          <p className="numeros mt-1 text-2xl font-semibold text-ink">{reais(m.verba.naMeta)}</p>
          <p className="mt-1 text-xs leading-snug text-muted">
            {pct(m.anuncio)} do faturamento de 30 dias.
            {m.verba.hoje !== null ? ` Nos últimos 30 dias foram ${reais(m.verba.hoje)} de anúncio.` : ""} Se o faturamento crescer, a verba cresce junto.
          </p>
        </div>
      ) : null}
    </div>
  );
}

/** Que régua é esta, e por que ela não é o CPA da campanha no gerenciador. */
export function ReguaDoCpa() {
  return (
    <p className="mt-2 text-xs leading-relaxed text-muted">
      <span className="font-semibold text-ink">Que CPA é este:</span> o gasto total de anúncio dividido por TODAS as vendas pagas, com ou sem
      anúncio, que é a mesma régua da meta (parte do faturamento). O CPA que o Meta e o Google mostram por campanha conta só a venda que eles
      atribuem a si e sai maior. Para comparar campanha com campanha, use a tela de Campanhas.
    </p>
  );
}
