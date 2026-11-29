import { CalendarDays, Factory, FileText, Package, Paperclip, Receipt, ShoppingBag, Wallet } from "lucide-react";
import {
  CATEGORIAS,
  NOME_DA_CATEGORIA,
  somarDespesas,
  type Categoria,
  type Despesa,
} from "@/lib/custos/dados";
import { contaDoMes } from "@/lib/custos/conta";
import { NOME_DO_SETOR, doEcommerce, vigenteEm, type CustoDeFabrica, type Setor } from "@/lib/custos/fabrica";
import type { ProducaoLida } from "@/lib/custos/dados";
import { nomeDoMes } from "@/lib/vendas/periodo";
import { Cartao, Dinheiro, reais } from "../vendas/PainelDeVendas";
import { BotaoDeAcao } from "../recuperacao/BotaoDeAcao";
import { AnexarComprovante } from "./AnexarComprovante";

/**
 * A parte da tela de custos que só desenha. Sem `acoes` (na prévia de
 * desenvolvimento) não aparecem formulário nem botão de anexar.
 *
 * O custo do mês até hoje é uma conta simples e dita na tela (`contaDoMes`):
 * os custos mensais na proporção dos dias que já passaram, mais o custo por
 * pedido vezes os pedidos pagos, mais o anúncio. O anúncio entra pelo gasto de
 * verdade lançado em Tráfego quando ele existe, no lugar da estimativa da
 * lista, e a tela mostra os dois lado a lado. A conta NÃO inclui o custo das
 * peças, e a tela repete isso ao lado do número, para ninguém ler "sobra" onde
 * só existe uma parte da conta.
 */

type Acao = (formData: FormData) => Promise<void>;
export type AcoesDeCustos = { salvar: Acao; ligar: Acao; producao?: Acao };

const MESES_CURTOS = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
/** "2026-12-01" vira "dez/2026". */
const mesCurto = (m: string) => `${MESES_CURTOS[Number(m.slice(5, 7)) - 1]}/${m.slice(0, 4)}`;

/** O texto da vigência, quando há: "até dez/2026", "a partir de jan/2027", "de jan a dez/2027". */
function textoDaVigencia(d: Despesa): string | null {
  if (d.vigenteDe && d.vigenteAte) return `de ${mesCurto(d.vigenteDe)} a ${mesCurto(d.vigenteAte)}`;
  if (d.vigenteAte) return `até ${mesCurto(d.vigenteAte)}`;
  if (d.vigenteDe) return `a partir de ${mesCurto(d.vigenteDe)}`;
  return null;
}
export type MesDaLoja = {
  hoje: string;
  diasNoMes: number;
  pedidosPagos: number;
  faturamento: number;
  porFora: number;
  /** Gasto de anúncio lançado em Tráfego do dia 1 até hoje, e em quantos dias. */
  anuncio?: { gasto: number; dias: number } | null;
  /** A taxa medida na Appmax, em fração do que a loja vendeu (cartão 98). Presente, substitui a linha de taxa da lista na conta do mês. */
  taxaMedida?: number | null;
};

const campo = "w-full rounded-[8px] border border-border bg-white px-2.5 py-1.5 text-sm text-ink";
const rotulo = "block text-[0.68rem] font-semibold uppercase tracking-wider text-muted";
const pilula =
  "inline-block cursor-pointer list-none rounded-full border border-ink/15 bg-white/60 px-3 py-1.5 text-xs font-semibold text-ink hover:border-brand/60 hover:text-brand-nav";

function Formulario({ d, acao, setor }: { d?: Despesa; acao: Acao; setor?: Setor }) {
  const id = d?.id ?? `novo-${setor ?? "x"}`;
  return (
    <form action={acao} className="mt-3 grid gap-3 sm:grid-cols-2">
      {d ? <input type="hidden" name="id" value={d.id} /> : null}
      <div className="sm:col-span-2">
        <label className={rotulo} htmlFor={`nome-${id}`}>O que é</label>
        <input id={`nome-${id}`} name="nome" required minLength={2} maxLength={120} defaultValue={d?.nome} className={campo} />
      </div>
      <div>
        <label className={rotulo} htmlFor={`valor-${id}`}>Valor em reais</label>
        <input
          id={`valor-${id}`}
          name="valor"
          required
          inputMode="decimal"
          pattern="[0-9.,]+"
          placeholder="0,00"
          defaultValue={d ? d.valor.toLocaleString("pt-BR", { minimumFractionDigits: 2 }) : undefined}
          className={`${campo} numeros`}
        />
      </div>
      <div>
        <label className={rotulo} htmlFor={`tipo-${id}`}>Quando se paga</label>
        <select id={`tipo-${id}`} name="tipo" defaultValue={d?.tipo ?? "mensal"} className={campo}>
          <option value="mensal">Todo mês</option>
          <option value="por_pedido">A cada pedido enviado</option>
        </select>
      </div>
      <div>
        <label className={rotulo} htmlFor={`setor-${id}`}>Setor</label>
        <select id={`setor-${id}`} name="setor" defaultValue={d?.setor ?? setor ?? "ecommerce"} className={campo}>
          <option value="ecommerce">E-commerce (custo fixo da loja online)</option>
          <option value="fabrica">Fábrica (dividido pelas peças de todas as lojas)</option>
        </select>
      </div>
      <div>
        <label className={rotulo} htmlFor={`rateio-${id}`}>Na fábrica, como se divide</label>
        <select id={`rateio-${id}`} name="rateio" defaultValue={d?.rateio ?? "peca"} className={campo}>
          <option value="peca">Por peça (produção, aluguel): entra no custo de cada produto</option>
          <option value="proporcional">Proporcional (expedição, escritório): o site paga a parte dele no custo fixo</option>
        </select>
      </div>
      <div>
        <label className={rotulo} htmlFor={`categoria-${id}`}>Grupo</label>
        <select id={`categoria-${id}`} name="categoria" defaultValue={d?.categoria ?? "outros"} className={campo}>
          {CATEGORIAS.map((c) => <option key={c.chave} value={c.chave}>{c.nome}</option>)}
        </select>
      </div>
      <div className="flex items-end">
        <label className="flex items-center gap-2 text-sm text-ink">
          <input type="checkbox" name="confirmado" defaultChecked={d?.confirmado} className="h-4 w-4 accent-[var(--color-brand-strong)]" />
          Valor exato, com comprovante
        </label>
      </div>
      <div>
        <label className={rotulo} htmlFor={`de-${id}`}>Vale a partir de (opcional)</label>
        <input id={`de-${id}`} type="month" name="vigente_de" defaultValue={d?.vigenteDe?.slice(0, 7)} className={campo} />
      </div>
      <div>
        <label className={rotulo} htmlFor={`ate-${id}`}>Vale até (opcional, inclusive)</label>
        <input id={`ate-${id}`} type="month" name="vigente_ate" defaultValue={d?.vigenteAte?.slice(0, 7)} className={campo} />
      </div>
      <div className="sm:col-span-2">
        <label className={rotulo} htmlFor={`fonte-${id}`}>De onde veio o número</label>
        <input id={`fonte-${id}`} name="fonte" maxLength={300} defaultValue={d?.fonte ?? undefined} placeholder="Boleto de novembro, orçamento da gráfica, extrato" className={campo} />
      </div>
      <div className="sm:col-span-2">
        <label className={rotulo} htmlFor={`obs-${id}`}>Observação</label>
        <input id={`obs-${id}`} name="observacao" maxLength={500} defaultValue={d?.observacao ?? undefined} className={campo} />
      </div>
      <div className="sm:col-span-2">
        <BotaoDeAcao forte>{d ? "Salvar" : "Adicionar custo"}</BotaoDeAcao>
      </div>
    </form>
  );
}

function Linha({ d, acoes, unidade }: { d: Despesa; acoes?: AcoesDeCustos; unidade: string }) {
  return (
    <li className="py-3.5">
      <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
        <p className="min-w-0 text-sm font-semibold text-ink">{d.nome}</p>
        <p className="numeros text-sm text-ink">
          {reais(d.valor)} <span className="text-xs text-muted">{unidade}</span>
        </p>
      </div>
      <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
        <span
          className={`rounded-full px-2 py-0.5 text-[0.68rem] font-semibold ${
            d.confirmado ? "bg-emerald-100 text-emerald-800" : "bg-brand/15 text-brand-strong"
          }`}
        >
          {d.confirmado ? "Valor exato" : "Estimativa"}
        </span>
        {d.setor === "fabrica" ? (
          <span className="rounded-full bg-ink/[0.06] px-2 py-0.5 text-[0.68rem] font-semibold text-ink">
            {d.rateio === "proporcional" ? "Proporcional ao site" : "Por peça"}
          </span>
        ) : null}
        {textoDaVigencia(d) ? (
          <span className="rounded-full bg-ink/[0.06] px-2 py-0.5 text-[0.68rem] font-semibold text-ink">{textoDaVigencia(d)}</span>
        ) : null}
        {d.fonte ? <span>{d.fonte}</span> : null}
      </p>
      {d.observacao ? <p className="mt-1 text-xs text-ink/80">{d.observacao}</p> : null}

      {d.anexos.length > 0 ? (
        <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1">
          {d.anexos.map((a) => (
            <li key={a.id}>
              {a.link ? (
                <a href={a.link} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-xs font-semibold text-brand-nav hover:underline">
                  <Paperclip size={12} aria-hidden /> {a.nome}
                </a>
              ) : (
                <span className="inline-flex items-center gap-1 text-xs text-muted"><Paperclip size={12} aria-hidden /> {a.nome}</span>
              )}
            </li>
          ))}
        </ul>
      ) : null}

      {acoes ? (
        <div className="mt-2.5 flex flex-wrap items-start gap-2">
          <AnexarComprovante despesaId={d.id} />
          <details>
            <summary className={pilula}>Alterar</summary>
            <Formulario d={d} acao={acoes.salvar} />
          </details>
          <form action={acoes.ligar}>
            <input type="hidden" name="id" value={d.id} />
            <input type="hidden" name="ativo" value={d.ativo ? "nao" : "sim"} />
            <BotaoDeAcao>{d.ativo ? "Desativar" : "Reativar"}</BotaoDeAcao>
          </form>
        </div>
      ) : null}
    </li>
  );
}

/** Os custos mensais de um setor, agrupados por tipo, do maior para o menor. */
function GruposDoMes({ itens, acoes, total }: { itens: Despesa[]; acoes?: AcoesDeCustos; total: number }) {
  const grupos = CATEGORIAS.map((c) => {
    const lista = itens.filter((d) => d.categoria === c.chave);
    return { chave: c.chave as Categoria, itens: lista, total: lista.reduce((s, d) => s + d.valor, 0) };
  })
    .filter((g) => g.itens.length > 0)
    .sort((a, b) => b.total - a.total);
  if (grupos.length === 0) return <p className="glass mt-4 rounded-[16px] p-5 text-sm text-muted">Nenhum custo mensal cadastrado.</p>;
  return (
    <>
      {grupos.map((g) => (
        <div key={g.chave} className="glass mt-4 rounded-[16px] px-4 pb-1 pt-4 sm:px-5">
          <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 border-b border-border pb-2">
            <p className="eyebrow">{NOME_DA_CATEGORIA[g.chave]}</p>
            <p className="numeros text-xs text-muted">
              {reais(g.total)} · {total > 0 ? Math.round((g.total / total) * 100) : 0}% do setor
            </p>
          </div>
          <ul className="divide-y divide-border/60">
            {g.itens.map((d) => <Linha key={d.id} d={d} acoes={acoes} unidade="por mês" />)}
          </ul>
        </div>
      ))}
    </>
  );
}

export function PainelDeCustos({
  despesas, mes, acoes, fabrica = null, producao = null,
}: {
  despesas: Despesa[] | null;
  mes: MesDaLoja | null;
  acoes?: AcoesDeCustos;
  /** O custo de fábrica por peça de hoje (cartão 93). */
  fabrica?: CustoDeFabrica | null;
  /** As peças produzidas por mês, do mais novo para o mais antigo. */
  producao?: ProducaoLida[] | null;
}) {
  const todas = despesas ?? [];
  const hoje = mes?.hoje ?? new Date().toISOString().slice(0, 10);
  const mesDeHoje = hoje.slice(0, 7);
  // O e-commerce é a conta da loja online: só o setor dele, e só o que vale neste mês.
  const doSite = doEcommerce(todas, mesDeHoje);
  // A parte do site na operação compartilhada da fábrica entra no custo fixo do e-commerce (cartão 94).
  const operacaoDoSite = fabrica?.doSiteNoMes ?? 0;
  const t0 = somarDespesas(doSite);
  const t = { ...t0, mensal: Math.round((t0.mensal + operacaoDoSite) * 100) / 100 };
  const mensais = doSite.filter((d) => d.tipo === "mensal");
  const porPedido = doSite.filter((d) => d.tipo === "por_pedido");
  const daFabrica = todas.filter((d) => d.setor === "fabrica" && d.tipo === "mensal" && vigenteEm(d, mesDeHoje));
  const totalFabrica = daFabrica.reduce((s, d) => s + d.valor, 0);
  // Fora do mês: desativados e os que ainda não começaram ou já terminaram.
  const foraDoMes = todas.filter((d) => !vigenteEm(d, mesDeHoje));

  const dia = mes ? Number(mes.hoje.slice(8, 10)) : 0;
  const conta = mes
    ? contaDoMes({ despesas: [...doSite, ...(operacaoDoSite ? [{ tipo: "mensal" as const, categoria: "pessoal", valor: operacaoDoSite, ativo: true }] : [])], hoje: mes.hoje, diasNoMes: mes.diasNoMes, pedidosPagos: mes.pedidosPagos, anuncioReal: mes.anuncio, taxaMedida: mes.taxaMedida != null ? { fracao: mes.taxaMedida, vendidoNaLoja: mes.faturamento } : null })
    : null;
  const embalagemAteHoje = conta?.porPedidoAteHoje ?? 0;
  const custoAteHoje = conta?.total ?? 0;
  const comGastoReal = !!conta && conta.diasComGastoReal > 0;
  const vendido = mes ? mes.faturamento + mes.porFora : 0;
  const fatia = mes && vendido > 0 ? Math.round((custoAteHoje / vendido) * 100) : null;
  const sobra = vendido - custoAteHoje;

  return (
    <div data-painel-largo>
      <header>
        <p className="eyebrow">Diretoria</p>
        <h1 className="font-display mt-2 text-4xl text-ink">Custos da empresa</h1>
        <p className="mt-3 max-w-3xl text-muted">
          O que a JK gasta para funcionar, em dois setores. <strong className="text-ink">E-commerce</strong> é o custo fixo da loja online.{" "}
          <strong className="text-ink">Fábrica</strong> é a operação que atende todas as lojas: ela não entra inteira no e-commerce, vira custo
          por peça, e cada produto vendido carrega o das peças dele. Só administrador vê esta tela e os arquivos.
        </p>
      </header>

      {despesas === null ? (
        <p className="glass mt-8 rounded-[18px] p-6 text-sm text-muted">
          <span className="font-semibold text-ink">Não deu para ler os custos agora.</span> Recarregue a página em alguns
          segundos. Se continuar, avise quem cuida do painel.
        </p>
      ) : (
        <>
          {acoes ? (
            <details className="glass mt-6 rounded-[16px] p-4 sm:p-5">
              <summary className="cursor-pointer text-sm font-semibold text-ink">Adicionar um custo</summary>
              <Formulario acao={acoes.salvar} />
            </details>
          ) : null}

          {/* ------------------------------------------------ E-commerce */}
          <section className="mt-10" aria-labelledby="setor-ecommerce">
            <h2 id="setor-ecommerce" className="font-display flex items-center gap-2 text-2xl text-ink">
              <ShoppingBag size={18} className="text-brand-nav" aria-hidden /> {NOME_DO_SETOR.ecommerce}
            </h2>
            <p className="mt-1 max-w-3xl text-xs text-muted">O custo fixo da loja online: o que ela paga todo mês, vendendo ou não, mais a embalagem de cada pedido.</p>

            <div className="mt-4 grid grid-cols-2 gap-3 sm:gap-5 xl:grid-cols-4">
              <Cartao Icone={Wallet} rotulo="Todo mês" apoio={operacaoDoSite ? `${mensais.length} custos mais ${reais(operacaoDoSite)} da operação compartilhada` : `${mensais.length} custos, ${reais(t.mensal / 30)} por dia`}>
                <Dinheiro valor={t.mensal} />
              </Cartao>
              <Cartao Icone={Package} rotulo="A cada pedido" apoio={`${porPedido.length} itens de embalagem e garantia`}>
                <Dinheiro valor={t.porPedido} />
              </Cartao>
              {mes ? (
                <>
                  <Cartao
                    Icone={CalendarDays}
                    rotulo={`${nomeDoMes(mes.hoje)} até hoje`}
                    tom={custoAteHoje > vendido ? "ruim" : "neutro"}
                    aviso="Passou do que foi vendido"
                    apoio={`${dia} de ${mes.diasNoMes} dias dos custos mensais, a embalagem de ${mes.pedidosPagos} pedidos e ${comGastoReal ? "o anúncio de verdade" : "a estimativa de anúncio"}`}
                  >
                    <Dinheiro valor={custoAteHoje} />
                  </Cartao>
                  <Cartao Icone={Receipt} rotulo="Vendido no mesmo período" apoio={`${reais(mes.faturamento)} na loja e ${reais(mes.porFora)} por fora`}>
                    <Dinheiro valor={vendido} />
                  </Cartao>
                </>
              ) : null}
            </div>

            <p className="mt-3 max-w-3xl text-xs text-muted">
              {fatia !== null
                ? `Até hoje, o custo fixo do e-commerce equivale a ${fatia}% do que foi vendido no mês, e ${
                    sobra >= 0 ? `sobram ${reais(sobra)}` : `faltam ${reais(-sobra)}`
                  } antes do custo das peças. `
                : ""}
              O custo das peças (com a parte da fábrica) fica em Margem. Venda por fora só entra se foi registrada.{" "}
              {t.confirmados} de {t.itens} custos têm valor exato, os outros são estimativa.
            </p>

            {conta && comGastoReal ? (
              <p className="glass mt-4 max-w-3xl rounded-[14px] p-4 text-xs leading-relaxed text-muted">
                <span className="font-semibold text-ink">Anúncio no mês: {reais(conta.anuncioAteHoje)}.</span> São{" "}
                {reais(conta.anuncioReal)} de gasto lançado em Tráfego (com o imposto da fatura do Meta), em {conta.diasComGastoReal}{" "}
                {conta.diasComGastoReal === 1 ? "dia" : "dias"}
                {conta.diasSoNaEstimativa > 0
                  ? `, mais a estimativa para ${conta.diasSoNaEstimativa} ${conta.diasSoNaEstimativa === 1 ? "dia que ainda não foi lançado" : "dias que ainda não foram lançados"}`
                  : ""}
                . Pela estimativa da lista seriam {reais(conta.anuncioEstimado)} no mesmo período. A conta usa o gasto de verdade, e a estimativa
                não é somada junto.
              </p>
            ) : null}

            {conta && conta.taxaAteHoje !== null ? (
              <p className="glass mt-4 max-w-3xl rounded-[14px] p-4 text-xs leading-relaxed text-muted">
                <span className="font-semibold text-ink">Taxa do cartão e do Pix no mês: {reais(conta.taxaAteHoje)}.</span> É o que a Appmax
                descontou, medido venda a venda. A linha de taxa da lista daria {reais(conta.taxaDaListaAteHoje)} no mesmo período: a conta usa a
                medida e não soma a da lista. Se a diferença for antecipação, preencha a antecipação em Margem.
              </p>
            ) : null}

            <h3 className="mt-6 flex items-center gap-2 text-sm font-semibold text-ink">
              <FileText size={15} className="text-brand-nav" aria-hidden /> Todo mês
            </h3>
            <GruposDoMes itens={mensais} acoes={acoes} total={t.mensal} />

            <h3 className="mt-6 flex items-center gap-2 text-sm font-semibold text-ink">
              <Package size={15} className="text-brand-nav" aria-hidden /> A cada pedido
            </h3>
            <p className="mt-1 max-w-3xl text-xs text-muted">
              O que vai dentro de cada envio.
              {mes ? ` Com ${mes.pedidosPagos} pedidos pagos no mês, já são ${reais(embalagemAteHoje)}.` : ""}
            </p>
            {porPedido.length === 0 ? (
              <p className="glass mt-4 rounded-[16px] p-5 text-sm text-muted">Nenhum custo por pedido cadastrado.</p>
            ) : (
              <div className="glass mt-4 rounded-[16px] px-4 py-1 sm:px-5">
                <ul className="divide-y divide-border/60">
                  {porPedido.map((d) => <Linha key={d.id} d={d} acoes={acoes} unidade="por pedido" />)}
                </ul>
              </div>
            )}
          </section>

          {/* ------------------------------------------------ Fábrica */}
          <section className="mt-12" aria-labelledby="setor-fabrica">
            <h2 id="setor-fabrica" className="font-display flex items-center gap-2 text-2xl text-ink">
              <Factory size={18} className="text-brand-nav" aria-hidden /> {NOME_DO_SETOR.fabrica}
            </h2>
            <p className="mt-1 max-w-3xl text-xs text-muted">
              A operação que atende todas as lojas. Produção e aluguel são divididos pelas peças que a fábrica produz (média dos últimos meses
              fechados), e cada produto carrega o das peças dele. Expedição, motoboy e escritório não são peça: o e-commerce paga a parte dele
              (a fração das peças do site) no custo fixo.
            </p>

            <div className="mt-4 grid grid-cols-2 gap-3 sm:gap-5 xl:grid-cols-4">
              <Cartao Icone={Wallet} rotulo="Custo da fábrica por mês" apoio={`${daFabrica.length} custos`}>
                <Dinheiro valor={totalFabrica} />
              </Cartao>
              <Cartao Icone={Factory} rotulo="Peças por mês" apoio={fabrica?.meses.length ? `média de ${fabrica.meses.map(mesCurto).join(", ").replace(/\/\d{4}/g, "")}` : "falta lançar a produção"}>
                <span className="numeros text-3xl font-semibold text-ink">{fabrica?.pecasMes?.toLocaleString("pt-BR") ?? "sem dado"}</span>
              </Cartao>
              <Cartao Icone={Package} rotulo="Custo de fábrica por peça" apoio={fabrica ? `produção e aluguel (${reais(fabrica.custoDePeca)} por mês), vezes as peças de cada produto` : "entra no custo de cada produto, vezes as peças dele"}>
                {fabrica?.porPeca != null ? <Dinheiro valor={fabrica.porPeca} /> : <span className="text-sm text-muted">sem dado</span>}
              </Cartao>
              <Cartao
                Icone={ShoppingBag}
                rotulo="Parte do site na operação"
                apoio={fabrica?.parteDoSite != null ? `${Math.round(fabrica.parteDoSite * 100)}% de ${reais(fabrica.custoProporcional)} (expedição, escritório), no custo fixo do e-commerce` : "falta lançar a produção"}
              >
                {fabrica?.doSiteNoMes != null ? <Dinheiro valor={fabrica.doSiteNoMes} /> : <span className="text-sm text-muted">sem dado</span>}
              </Cartao>
            </div>

            {acoes ? (
              <details className="glass mt-4 rounded-[16px] p-4 sm:p-5">
                <summary className="cursor-pointer text-sm font-semibold text-ink">Adicionar um custo da fábrica</summary>
                <Formulario acao={acoes.salvar} setor="fabrica" />
              </details>
            ) : null}

            <h3 className="mt-6 flex items-center gap-2 text-sm font-semibold text-ink">
              <FileText size={15} className="text-brand-nav" aria-hidden /> Todo mês
            </h3>
            <GruposDoMes itens={daFabrica} acoes={acoes} total={totalFabrica} />

            <h3 className="mt-6 flex items-center gap-2 text-sm font-semibold text-ink">
              <Factory size={15} className="text-brand-nav" aria-hidden /> Peças produzidas
            </h3>
            <p className="mt-1 max-w-3xl text-xs text-muted">
              O divisor do custo por peça. Um par são duas peças. O site é o que a fábrica fez para pedidos da loja online, incluindo os lotes de
              pronta entrega.
            </p>
            <div className="glass mt-4 overflow-x-auto rounded-[16px] px-4 py-3 sm:px-5">
              {producao && producao.length > 0 ? (
                <table className="w-full min-w-0 text-sm">
                  <caption className="sr-only">Peças produzidas por mês</caption>
                  <thead>
                    <tr className="text-left text-[0.68rem] uppercase tracking-wider text-muted">
                      <th scope="col" className="py-1.5 font-semibold">Mês</th>
                      <th scope="col" className="py-1.5 text-right font-semibold">Lojas</th>
                      <th scope="col" className="py-1.5 text-right font-semibold">Site</th>
                      <th scope="col" className="py-1.5 text-right font-semibold">Total</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/60">
                    {producao.slice(0, 12).map((p) => {
                      const total = p.pecasLojas + p.pecasSite;
                      return (
                        <tr key={p.mes}>
                          <th scope="row" className="py-1.5 text-left font-normal text-ink">{mesCurto(p.mes)}</th>
                          <td className="numeros py-1.5 text-right text-ink">{p.pecasLojas.toLocaleString("pt-BR")}</td>
                          <td className="numeros py-1.5 text-right text-ink">
                            {p.pecasSite.toLocaleString("pt-BR")}{" "}
                            <span className="text-xs text-muted">{total > 0 ? `${Math.round((p.pecasSite / total) * 100)}%` : ""}</span>
                          </td>
                          <td className="numeros py-1.5 text-right font-semibold text-ink">{total.toLocaleString("pt-BR")}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              ) : (
                <p className="text-sm text-muted">Nenhum mês lançado ainda.</p>
              )}
              {acoes?.producao ? (
                <details className="mt-3">
                  <summary className={pilula}>Lançar a produção de um mês</summary>
                  <form action={acoes.producao} className="mt-3 grid gap-3 sm:grid-cols-4">
                    <div>
                      <label className={rotulo} htmlFor="prod-mes">Mês</label>
                      <input id="prod-mes" type="month" name="mes" required className={campo} />
                    </div>
                    <div>
                      <label className={rotulo} htmlFor="prod-lojas">Peças das lojas</label>
                      <input id="prod-lojas" name="pecas_lojas" required inputMode="numeric" pattern="[0-9.]+" className={`${campo} numeros`} />
                    </div>
                    <div>
                      <label className={rotulo} htmlFor="prod-site">Peças do site</label>
                      <input id="prod-site" name="pecas_site" required inputMode="numeric" pattern="[0-9.]+" className={`${campo} numeros`} />
                    </div>
                    <div>
                      <label className={rotulo} htmlFor="prod-fonte">De onde veio</label>
                      <input id="prod-fonte" name="fonte" maxLength={300} placeholder="Planilhas da fábrica" className={campo} />
                    </div>
                    <div className="sm:col-span-4">
                      <BotaoDeAcao forte>Salvar o mês</BotaoDeAcao>
                    </div>
                  </form>
                </details>
              ) : null}
            </div>
          </section>

          {foraDoMes.length > 0 ? (
            <details className="glass mt-10 rounded-[16px] px-4 py-4 sm:px-5">
              <summary className="cursor-pointer text-sm font-semibold text-ink">
                Fora deste mês <span className="numeros font-normal text-muted">({foraDoMes.length}: desativados, que já terminaram ou que ainda vão começar)</span>
              </summary>
              <ul className="mt-2 divide-y divide-border/60">
                {foraDoMes.map((d) => (
                  <Linha key={d.id} d={d} acoes={acoes} unidade={`${d.tipo === "mensal" ? "por mês" : "por pedido"} · ${NOME_DO_SETOR[d.setor]}`} />
                ))}
              </ul>
            </details>
          ) : null}
        </>
      )}
    </div>
  );
}
