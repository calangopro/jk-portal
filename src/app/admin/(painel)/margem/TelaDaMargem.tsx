import Link from "next/link";
import { AlertTriangle } from "lucide-react";
import type { CoberturaDoCusto, MotivoDaFalta, Parametros } from "@/lib/margem/calculo";
import type { Pendencia } from "@/lib/painel/conta-pendente";
import { ContaPendente } from "../ContaPendente";
import type { FamiliaComProdutos } from "@/lib/margem/dados";
import { FormParametros, ImportarPlanilha, TabelaDeFamilias } from "./PainelDeMargem";
import { FormRegrasDeCusto, type GramasMedidas } from "./RegrasDeCusto";
import { PrecosDoCatalogo, type AcoesDeExemplo, type PrecosParaTela } from "./PrecosDoCatalogo";
import { TestesDePreco } from "./TestesDePreco";
import type { TestesDePreco as DadosDosTestes } from "@/lib/precos/dados";

export type LinhaDaMargem = { codigo: string; nome: string; direita: string };

/** O desenho da tela de Margem. A leitura fica em `page.tsx`, para a tela de exemplo do Como usar poder montar este desenho com dados inventados. */
export function TelaDaMargem({
  parametros, daLista, familias, comCusto, total, hojePassa, abaixo, semCusto, cobertura, medidas, precos, exemplo, pendencias, testes, hoje,
}: {
  /** O antes e depois de preço e o teste proposto dos que mais vendem (cartão 112). */
  testes?: DadosDosTestes | null;
  hoje?: string;
  parametros: Parametros;
  /** O que a lista de Custos daria para os parâmetros vazios (imposto em fração, frete e embalagem em reais). */
  daLista?: { imposto: number | null; frete: number | null; embalagem: number | null; taxa?: { fracao: number; pedidos: number } | null };
  familias: FamiliaComProdutos[];
  comCusto: number;
  total: number;
  hojePassa: { n: number; linhas: LinhaDaMargem[] };
  abaixo: { n: number; linhas: LinhaDaMargem[] };
  semCusto: LinhaDaMargem[];
  /** Quantos produtos o painel calcula pelas regras, quantos têm valor gravado e por que os outros ficam sem custo. */
  cobertura: CoberturaDoCusto;
  /** As gramas por mm que os pesos já gravados dão, como referência para as regras. */
  medidas?: GramasMedidas;
  /** O veredito de preço de cada produto (cartão 85). */
  precos?: PrecosParaTela;
  /** Só na tela de exemplo do Como usar: abre o produto sem servidor. */
  exemplo?: AcoesDeExemplo;
  /** O que falta para fechar a conta (cartão 98): o resumo do topo. */
  pendencias?: Pendencia[] | null;
}) {
  return (
    <div data-painel-largo>
      <header>
        <p className="eyebrow">Diretoria</p>
        <h1 className="font-display mt-2 text-4xl text-ink">Margem</h1>
        <p className="mt-3 max-w-2xl text-muted">
          Quanto sobra de cada venda, se o preço de cada produto está bom e até quanto dá para dar de desconto. Só administradores veem esta tela.
        </p>
      </header>

      {pendencias ? <ContaPendente itens={pendencias} /> : null}

      <ComoLer margemMinima={parametros.margemMinima} margemIdeal={parametros.margemIdeal ?? null} />

      <section className="mt-8 grid gap-4 sm:grid-cols-3">
        <Numero rotulo="Produtos com custo" valor={`${comCusto} de ${total}`} />
        <Numero rotulo="Promoção de hoje abaixo da margem mínima" valor={String(hojePassa.n)} alerta={hojePassa.n > 0} />
        <Numero rotulo="Abaixo da margem mínima no preço cheio" valor={String(abaixo.n)} alerta={abaixo.n > 0} />
      </section>

      <Cobertura c={cobertura} />

      {precos ? <PrecosDoCatalogo dados={precos} exemplo={exemplo} /> : null}

      {testes && hoje ? <TestesDePreco dados={testes} hoje={hoje} /> : null}

      {parametros.margemMinima === null ? (
        <p className="mt-4 rounded-[12px] bg-brand/10 px-4 py-3 text-sm text-brand-strong">
          Ainda não há margem mínima. Enquanto isso, só aparece como abaixo do limite o produto que não paga nem o anúncio, e o preço de
          cada produto é comparado com a sugestão do painel, logo abaixo.
        </p>
      ) : null}

      {hojePassa.n ? (
        <Lista
          titulo="Promoção de hoje abaixo da margem mínima"
          explica="A promoção que está valendo na loja deixa menos do que a margem mínima. Vale rever antes da Black."
          linhas={hojePassa.linhas}
          resto={hojePassa.n - hojePassa.linhas.length}
        />
      ) : null}

      {abaixo.n ? (
        <Lista
          titulo="Abaixo da margem mínima no preço cheio"
          explica="Mesmo sem desconto, a peça deixa menos que a margem mínima. Ou o custo está errado, ou o preço precisa subir."
          linhas={abaixo.linhas}
          resto={abaixo.n - abaixo.linhas.length}
        />
      ) : null}

      <section className="mt-8 grid gap-5 xl:grid-cols-2">
        <FormParametros inicial={parametros} daLista={daLista} />
        <ImportarPlanilha />
      </section>

      <FormRegrasDeCusto inicial={parametros.regras} medidas={medidas} />

      <TabelaDeFamilias familias={familias} parametros={parametros} />

      {semCusto.length ? (
        <Lista
          titulo="Mais vendidos ainda sem custo"
          explica="O custo se preenche na planilha do dono ou na gaveta do produto, em Produtos."
          linhas={semCusto}
        />
      ) : null}
    </div>
  );
}

/** As quatro palavras da tela, em linguagem de gente, com um exemplo de conta. */
function ComoLer({ margemMinima, margemIdeal }: { margemMinima: number | null; margemIdeal: number | null }) {
  const itens: { termo: string; texto: React.ReactNode }[] = [
    {
      termo: "Margem",
      texto: (
        <>
          De cada venda, quanto sobra depois de pagar <strong>tudo o que aquela venda gasta</strong>: a peça (metal, pedras, brinde e
          caixinha), a taxa do cartão ou do Pix, o imposto, o frete, a embalagem e o anúncio. Em porcentagem do preço. Ex.: vendeu por R$
          400 e sobraram R$ 140, a margem é 35%. É esse dinheiro que paga o custo fixo e vira lucro.
        </>
      ),
    },
    {
      termo: "Custo fixo",
      texto: "O que a loja gasta todo mês, vendendo ou não: pessoas, sistemas, estrutura. Não entra na conta de cada peça, porque não muda com uma venda a mais ou a menos. É pago pela soma das margens.",
    },
    {
      termo: "Margem mínima",
      texto: (
        <>
          O PISO: a menor margem que a JK aceita numa venda. Abaixo dela não se dá desconto, e a campanha que passar disso precisa de
          justificativa.
          {margemMinima === null ? " Ainda não foi definida." : ` Hoje está em ${Math.round(margemMinima * 100)}%.`}
        </>
      ),
    },
    {
      termo: "Margem ideal",
      texto: (
        <>
          O ALVO: a margem que se quer em cada produto. É com ela que cada produto sai como barato, bom, ideal ou caro, e que sai o
          preço ideal. Fica acima da mínima: a mínima protege, a ideal é onde se quer chegar.
          {margemIdeal === null ? " Ainda não foi definida: a tela usa a sugestão do painel." : ` Hoje está em ${Math.round(margemIdeal * 100)}%.`}
        </>
      ),
    },
    {
      termo: "Preço ideal",
      texto: "O preço que faz a conta de margem do produto terminar na margem ideal, arredondado para ,90. Conta a peça, a taxa, o imposto, o frete, a embalagem e o anúncio. Toque em qualquer produto lá embaixo para ver a conta linha por linha.",
    },
  ];
  return (
    <section className="glass mt-6 rounded-[20px] p-5" aria-labelledby="como-ler-titulo">
      <h2 id="como-ler-titulo" className="text-sm font-semibold text-ink">
        Como ler esta tela
      </h2>
      <dl className="mt-3 grid grid-cols-1 gap-4 md:grid-cols-2">
        {itens.map((i) => (
          <div key={i.termo} className="min-w-0">
            <dt className="text-sm font-semibold text-ink">{i.termo}</dt>
            <dd className="mt-0.5 text-sm text-muted">{i.texto}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

function Numero({ rotulo, valor, alerta = false }: { rotulo: string; valor: string; alerta?: boolean }) {
  return (
    <div className={`glass rounded-[18px] p-5 ${alerta ? "ring-1 ring-wine/40" : ""}`}>
      <p className={`font-display text-3xl ${alerta ? "text-wine" : "text-ink"}`}>{valor}</p>
      <p className="mt-1 text-sm text-muted">{rotulo}</p>
    </div>
  );
}

function Lista({
  titulo,
  explica,
  linhas,
  resto = 0,
}: {
  titulo: string;
  explica: string;
  linhas: { codigo: string; nome: string; direita: string }[];
  resto?: number;
}) {
  return (
    <section className="glass mt-6 rounded-[20px] p-5">
      <p className="flex items-center gap-2 text-sm font-semibold text-ink">
        <AlertTriangle size={15} className="text-wine" /> {titulo}
      </p>
      <p className="mt-1 text-sm text-muted">{explica}</p>
      <ul className="mt-3 divide-y divide-border/60">
        {linhas.map((l) => (
          <li key={l.codigo} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 py-2 text-sm">
            <Link href={`/admin/produtos?p=${l.codigo}`} className="min-w-0 flex-1 break-words text-ink hover:text-brand-nav hover:underline">
              {l.nome}
            </Link>
            <span className="text-xs text-muted">{l.direita}</span>
          </li>
        ))}
      </ul>
      {resto > 0 ? <p className="mt-2 text-xs text-muted">E mais {resto}. Veja todos em Produtos, com o filtro de margem.</p> : null}
    </section>
  );
}

/** Os motivos que se resolvem nas regras desta tela: o link leva até elas. */
const NAS_REGRAS = new Set<MotivoDaFalta>(["falta_gramas_por_mm", "falta_preco_do_grama"]);

const qtd = (n: number) => n.toLocaleString("pt-BR");

/** Quanto do catálogo tem custo, de onde ele vem, e o que falta para o resto. */
function Cobertura({ c }: { c: CoberturaDoCusto }) {
  const vendidosTotal = c.porOrigem.regras.vendidos + c.porOrigem.gravado.vendidos + c.porOrigem.fixo.vendidos + c.semCusto.vendidos;
  const parte = (v: number) => (vendidosTotal > 0 ? `${Math.round((v / vendidosTotal) * 100)}% das peças vendidas` : null);
  const grupos = [
    { rotulo: "Calculado pelas regras", n: c.porOrigem.regras, tom: "text-ink" },
    { rotulo: "Peso ou custo gravado no produto", n: { produtos: c.porOrigem.gravado.produtos + c.porOrigem.fixo.produtos, vendidos: c.porOrigem.gravado.vendidos + c.porOrigem.fixo.vendidos }, tom: "text-ink" },
    { rotulo: "Sem custo", n: c.semCusto, tom: c.semCusto.produtos ? "text-wine" : "text-ink" },
  ];
  return (
    <section id="cobertura" className="glass mt-6 scroll-mt-24 rounded-[20px] p-5" aria-labelledby="cobertura-titulo">
      <p id="cobertura-titulo" className="text-sm font-semibold text-ink">
        Cobertura do custo
      </p>
      <p className="mt-1 text-sm text-muted">
        Dos {qtd(c.total)} produtos à venda, quantos o painel calcula sozinho e por que os outros ficam de fora. As peças vendidas são
        as pagas nos últimos 90 dias, para mostrar o que pesa no faturamento hoje.
      </p>
      <dl className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
        {grupos.map((g) => (
          <div key={g.rotulo} className="min-w-0 rounded-[14px] border border-border bg-white/70 p-4">
            <dt className="text-xs text-muted">{g.rotulo}</dt>
            <dd className={`font-display mt-1 text-2xl ${g.tom}`}>{qtd(g.n.produtos)} produtos</dd>
            {parte(g.n.vendidos) ? <dd className="text-xs text-muted">{parte(g.n.vendidos)}</dd> : null}
          </div>
        ))}
      </dl>
      {c.faltas.length ? (
        <ul className="mt-4 divide-y divide-border/60">
          {c.faltas.map((f) => (
            <li key={f.motivo} className="py-2.5 text-sm">
              <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                <span className="min-w-0 flex-1 basis-48 break-words font-semibold text-ink">
                  {f.rotulo}
                  {NAS_REGRAS.has(f.motivo) ? (
                    <a href="#regras" className="ml-2 text-xs font-semibold text-brand-nav hover:underline">
                      Preencher
                    </a>
                  ) : null}
                </span>
                <span className="text-xs text-muted">
                  {qtd(f.produtos)} produtos{parte(f.vendidos) ? `, ${parte(f.vendidos)}` : ""}
                </span>
              </div>
              {f.exemplos.length ? <p className="mt-0.5 break-words text-xs text-muted [overflow-wrap:anywhere]">Ex.: {f.exemplos.join("; ")}</p> : null}
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}
