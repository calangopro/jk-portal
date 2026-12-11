import { Calculator, Factory, FileText, Gem, Megaphone, Package } from "lucide-react";
import {
  GRUPOS,
  NOME_DO_GRUPO,
  SETORES,
  contaDaProducao,
  custoMensalDoGasto,
  fatorDeEncargos,
  type Encargos,
  type Setor,
} from "@/lib/custo-de-producao/conta";
import type { Gasto, ParametrosDaProducao, ProdutoDaProducao, ProdutosDaProducao } from "@/lib/custo-de-producao/dados";
import { Cartao, Dinheiro, reais } from "../vendas/PainelDeVendas";
import { BotaoDeAcao } from "../recuperacao/BotaoDeAcao";

/**
 * A parte da tela de custo de produção que só desenha. Sem `acoes` (na prévia
 * de desenvolvimento) não aparecem formulário nem botão.
 *
 * A conta inteira é feita aqui, a partir do que veio do banco, por
 * `contaDaProducao`: a tela nunca guarda um total. Mudou um gasto, o custo por
 * peça e o custo de cada produto mudam juntos na próxima leitura.
 *
 * Três coisas a tela repete em palavra, para o número não ser lido errado:
 * marketing e administrativo ficam FORA do custo de fabricação, o rateio é
 * igual por peça, e sem as peças por mês não existe custo por peça (a tela
 * diz que falta, em vez de dividir por um número inventado).
 */

type Acao = (formData: FormData) => Promise<void>;
export type AcoesDaProducao = { salvar: Acao; ligar: Acao; parametros: Acao };

/** Quantos produtos a lista mostra. O resto do catálogo segue a mesma conta. */
const PRODUTOS_NA_LISTA = 30;

const campo = "w-full rounded-[8px] border border-border bg-white px-2.5 py-1.5 text-sm text-ink";
const rotulo = "block text-[0.68rem] font-semibold uppercase tracking-wider text-muted";
const dica = "mt-1 text-[0.7rem] leading-snug text-muted";
const pilula =
  "inline-block cursor-pointer list-none rounded-full border border-ink/15 bg-white/60 px-3 py-1.5 text-xs font-semibold text-ink hover:border-brand/60 hover:text-brand-nav";

const emReais = (v: number) => v.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const emPorcento = (f: number | null) => (f === null ? undefined : (f * 100).toLocaleString("pt-BR", { maximumFractionDigits: 2 }));
const inteiro = (v: number) => v.toLocaleString("pt-BR", { maximumFractionDigits: 2 });
/** "29%", "4,9%": porcentagem para ler no meio da frase, sem zero sobrando. */
const pc = (f: number) => `${(f * 100).toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%`;

/** O gasto por mês como se estivesse ativo: a lista de desativados também mostra quanto ele pesava. */
const pesoNoMes = (g: Gasto, e: Encargos) => custoMensalDoGasto({ ...g, ativo: true }, e);

function Formulario({ g, acao }: { g?: Gasto; acao: Acao }) {
  const id = g?.id ?? "novo";
  return (
    <form action={acao} className="mt-3 grid gap-3 sm:grid-cols-2">
      {g ? <input type="hidden" name="id" value={g.id} /> : null}
      <div className="sm:col-span-2">
        <label className={rotulo} htmlFor={`nome-${id}`}>O que é</label>
        <input id={`nome-${id}`} name="nome" required minLength={2} maxLength={120} defaultValue={g?.nome} placeholder="Torneiro, aluguel do galpão, conta de energia" className={campo} />
      </div>
      <div>
        <label className={rotulo} htmlFor={`setor-${id}`}>Setor</label>
        <select id={`setor-${id}`} name="setor" defaultValue={g?.setor ?? "fabrica"} className={campo}>
          {SETORES.map((s) => <option key={s.chave} value={s.chave}>{s.nome}</option>)}
        </select>
        <p className={dica}>Só a Fábrica entra no custo de fabricação.</p>
      </div>
      <div>
        <label className={rotulo} htmlFor={`grupo-${id}`}>Grupo</label>
        <select id={`grupo-${id}`} name="grupo" defaultValue={g?.grupo ?? "pessoas"} className={campo}>
          {GRUPOS.map((gr) => <option key={gr.chave} value={gr.chave}>{gr.nome}</option>)}
        </select>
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
          defaultValue={g ? emReais(g.valor) : undefined}
          className={`${campo} numeros`}
        />
        <p className={dica}>Para pessoa, o salário bruto do mês com os adicionais fixos.</p>
      </div>
      <div>
        <label className={rotulo} htmlFor={`tipo-${id}`}>Quando se paga</label>
        <select id={`tipo-${id}`} name="tipo" defaultValue={g?.tipo ?? "mensal"} className={campo}>
          <option value="mensal">Todo mês</option>
          <option value="por_peca">A cada peça fabricada</option>
        </select>
        <p className={dica}>A cada peça: solda, banho, pedra. Vale só para a Fábrica.</p>
      </div>
      <div>
        <label className={rotulo} htmlFor={`beneficios-${id}`}>Benefícios por mês</label>
        <input
          id={`beneficios-${id}`}
          name="beneficios"
          inputMode="decimal"
          pattern="[0-9.,]*"
          placeholder="0,00"
          defaultValue={g && g.beneficios > 0 ? emReais(g.beneficios) : undefined}
          className={`${campo} numeros`}
        />
        <p className={dica}>Vale-transporte já sem o desconto, vale-refeição, plano de saúde.</p>
      </div>
      <div>
        <label className={rotulo} htmlFor={`parte-${id}`}>Quanto deste valor é do setor (%)</label>
        <input
          id={`parte-${id}`}
          name="parte"
          inputMode="decimal"
          pattern="[0-9.,]*"
          placeholder="100"
          defaultValue={g && g.parte < 1 ? emPorcento(g.parte) : undefined}
          className={`${campo} numeros`}
        />
        <p className={dica}>Aluguel dividido com o escritório: ponha só a parte da fábrica.</p>
      </div>
      <div className="flex items-start">
        <label className="flex items-start gap-2 text-sm text-ink">
          <input type="checkbox" name="com_encargos" defaultChecked={g ? g.comEncargos : true} className="mt-0.5 h-4 w-4 accent-[var(--color-brand-strong)]" />
          <span>
            Pessoa registrada
            <span className="block text-[0.7rem] text-muted">Soma FGTS, 13º e férias. Só vale no grupo Pessoas.</span>
          </span>
        </label>
      </div>
      <div className="flex items-start">
        <label className="flex items-center gap-2 text-sm text-ink">
          <input type="checkbox" name="confirmado" defaultChecked={g?.confirmado} className="h-4 w-4 accent-[var(--color-brand-strong)]" />
          Valor exato, com comprovante
        </label>
      </div>
      <div className="sm:col-span-2">
        <label className={rotulo} htmlFor={`fonte-${id}`}>De onde veio o número</label>
        <input id={`fonte-${id}`} name="fonte" maxLength={300} defaultValue={g?.fonte ?? undefined} placeholder="Folha de outubro, conta de novembro, contrato do aluguel" className={campo} />
      </div>
      <div className="sm:col-span-2">
        <label className={rotulo} htmlFor={`obs-${id}`}>Observação</label>
        <input id={`obs-${id}`} name="observacao" maxLength={500} defaultValue={g?.observacao ?? undefined} className={campo} />
      </div>
      <div className="sm:col-span-2">
        <BotaoDeAcao forte>{g ? "Salvar" : "Adicionar gasto"}</BotaoDeAcao>
      </div>
    </form>
  );
}

/** De onde sai o valor da linha, quando ele não é só o que foi digitado. */
function composicao(g: Gasto, e: Encargos): string | null {
  if (g.tipo !== "mensal") return null;
  const partes: string[] = [];
  if (g.comEncargos) partes.push(`salário de ${reais(g.valor)}`, `${reais(g.valor * fatorDeEncargos(e))} de encargos`);
  if (g.beneficios > 0) partes.push(`${reais(g.beneficios)} de benefícios`);
  if (partes.length > 0 && !g.comEncargos) partes.unshift(`valor de ${reais(g.valor)}`);
  if (g.parte < 1) partes.push(`${pc(g.parte)} de${reais(g.valor + (g.comEncargos ? g.valor * fatorDeEncargos(e) : 0) + g.beneficios)} é do setor`);
  return partes.length > 0 ? partes.join(", ") : null;
}

function Linha({ g, encargos, acoes }: { g: Gasto; encargos: Encargos; acoes?: AcoesDaProducao }) {
  const detalhe = composicao(g, encargos);
  return (
    <li className="py-3.5">
      <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
        <p className="min-w-0 break-words text-sm font-semibold text-ink">{g.nome}</p>
        <p className="numeros text-sm text-ink">
          {reais(g.tipo === "mensal" ? pesoNoMes(g, encargos) : g.valor)}{" "}
          <span className="text-xs text-muted">{g.tipo === "mensal" ? "por mês" : "por peça"}</span>
        </p>
      </div>
      <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
        <span
          className={`rounded-full px-2 py-0.5 text-[0.68rem] font-semibold ${
            g.confirmado ? "bg-emerald-100 text-emerald-800" : "bg-brand/15 text-brand-strong"
          }`}
        >
          {g.confirmado ? "Valor exato" : "Estimativa"}
        </span>
        {g.fonte ? <span>{g.fonte}</span> : null}
      </p>
      {detalhe ? <p className="numeros mt-1 text-xs text-ink/80">{detalhe.charAt(0).toUpperCase() + detalhe.slice(1)}.</p> : null}
      {g.observacao ? <p className="mt-1 text-xs text-ink/80">{g.observacao}</p> : null}

      {acoes ? (
        <div className="mt-2.5 flex flex-wrap items-start gap-2">
          <details>
            <summary className={pilula}>Alterar</summary>
            <Formulario g={g} acao={acoes.salvar} />
          </details>
          <form action={acoes.ligar}>
            <input type="hidden" name="id" value={g.id} />
            <input type="hidden" name="ativo" value={g.ativo ? "nao" : "sim"} />
            <BotaoDeAcao>{g.ativo ? "Desativar" : "Reativar"}</BotaoDeAcao>
          </form>
        </div>
      ) : null}
    </li>
  );
}

/** Os gastos mensais de um setor, agrupados, do grupo maior para o menor. */
function GruposDoSetor({ gastos, encargos, acoes, vazio }: { gastos: Gasto[]; encargos: Encargos; acoes?: AcoesDaProducao; vazio: string }) {
  const total = gastos.reduce((s, g) => s + pesoNoMes(g, encargos), 0);
  const grupos = GRUPOS.map((gr) => {
    const itens = gastos.filter((g) => g.grupo === gr.chave).sort((a, b) => pesoNoMes(b, encargos) - pesoNoMes(a, encargos));
    return { chave: gr.chave, itens, total: itens.reduce((s, g) => s + pesoNoMes(g, encargos), 0) };
  })
    .filter((g) => g.itens.length > 0)
    .sort((a, b) => b.total - a.total);

  if (grupos.length === 0) return <p className="glass mt-4 rounded-[16px] p-5 text-sm text-muted">{vazio}</p>;
  return grupos.map((g) => (
    <div key={g.chave} className="glass mt-4 rounded-[16px] px-4 pb-1 pt-4 sm:px-5">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 border-b border-border pb-2">
        <p className="eyebrow">{NOME_DO_GRUPO[g.chave]}</p>
        <p className="numeros text-xs text-muted">
          {reais(g.total)} · {total > 0 ? Math.round((g.total / total) * 100) : 0}% do setor
        </p>
      </div>
      <ul className="divide-y divide-border/60">
        {g.itens.map((i) => <Linha key={i.id} g={i} encargos={encargos} acoes={acoes} />)}
      </ul>
    </div>
  ));
}

function FormParametros({ p, acao }: { p: ParametrosDaProducao; acao: Acao }) {
  const porcentagem = (nome: string, texto: string, valor: number | null, ajuda: string) => (
    <div>
      <label className={rotulo} htmlFor={nome}>{texto}</label>
      <input id={nome} name={nome} inputMode="decimal" pattern="[0-9.,]*" placeholder="0" defaultValue={emPorcento(valor)} className={`${campo} numeros`} />
      <p className={dica}>{ajuda}</p>
    </div>
  );
  return (
    <form action={acao} className="mt-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
      <div>
        <label className={rotulo} htmlFor="pecas_por_mes">Peças fabricadas por mês</label>
        <input
          id="pecas_por_mes"
          name="pecas_por_mes"
          inputMode="decimal"
          pattern="[0-9.,]*"
          placeholder="0"
          defaultValue={p.pecasPorMes === null ? undefined : inteiro(p.pecasPorMes)}
          className={`${campo} numeros`}
        />
        <p className={dica}>A média dos últimos meses. Par de alianças conta duas peças.</p>
      </div>
      {porcentagem("perda_de_metal", "Perda de metal (%)", p.perdaDeMetal, "O que vira limalha e não volta do refino.")}
      {porcentagem("encargo_fgts", "FGTS (%)", p.encargos.fgts, "A lei manda 8% sobre o salário.")}
      {porcentagem("encargo_decimo_terceiro", "13º (%)", p.encargos.decimoTerceiro, "Um salário por ano: 8,33% por mês.")}
      {porcentagem("encargo_ferias", "Férias com um terço (%)", p.encargos.ferias, "Um salário e um terço por ano: 11,11% por mês.")}
      {porcentagem("encargo_outros", "Outros encargos (%)", p.encargos.outros, "Provisão de rescisão, ou INSS da empresa fora do Simples.")}
      <div className="sm:col-span-2 xl:col-span-3">
        <BotaoDeAcao forte>Salvar a conta</BotaoDeAcao>
      </div>
    </form>
  );
}

function Numero({ rotulo: nome, valor, forte = false }: { rotulo: string; valor: string; forte?: boolean }) {
  return (
    <div className="min-w-0">
      <dt className="text-[0.62rem] font-semibold uppercase tracking-wider text-muted">{nome}</dt>
      <dd className={`numeros mt-0.5 text-sm ${forte ? "font-semibold text-ink" : "text-ink/85"}`}>{valor}</dd>
    </div>
  );
}

function LinhaDoProduto({ p }: { p: ProdutoDaProducao }) {
  const diferenca = p.producao ? Math.round((p.producao.fabricacao - p.restoNaMargem) * 100) / 100 : null;
  return (
    <li className="py-3.5">
      <p className="min-w-0 break-words text-sm font-semibold text-ink">
        {p.nome} <span className="numeros text-xs font-normal text-muted">cód. {p.codigo}</span>
      </p>
      <dl className="mt-2 grid grid-cols-2 gap-x-4 gap-y-2 sm:grid-cols-4">
        <Numero rotulo="Metal" valor={reais(p.producao?.metal ?? p.metal)} />
        <Numero rotulo={p.pecas === 2 ? "Fabricação, 2 peças" : "Fabricação"} valor={p.producao ? reais(p.producao.fabricacao) : "A calcular"} />
        <Numero rotulo="Custo de produção" valor={p.producao ? reais(p.producao.total) : "A calcular"} forte />
        <Numero rotulo="Resto na Margem hoje" valor={reais(p.restoNaMargem)} />
      </dl>
      {diferenca !== null && diferenca !== 0 ? (
        <p className="numeros mt-1.5 text-xs text-muted">
          A fabricação calculada dá {reais(Math.abs(diferenca))} {diferenca > 0 ? "a mais" : "a menos"} que o resto que a Margem usa nesta peça.
        </p>
      ) : null}
    </li>
  );
}

export function PainelDeCustoDeProducao({
  gastos, parametros, produtos, acoes,
}: {
  gastos: Gasto[] | null;
  parametros: ParametrosDaProducao | null;
  /** `null` quando a Margem não pôde ser lida: a tela mostra os gastos e avisa que a lista de produtos falhou. */
  produtos: ProdutosDaProducao | null;
  acoes?: AcoesDaProducao;
}) {
  const cabecalho = (
    <header>
      <p className="eyebrow">Diretoria</p>
      <h1 className="font-display mt-2 text-4xl text-ink">Custo de produção</h1>
      <p className="mt-3 max-w-3xl text-muted">
        Quanto custa fabricar cada aliança: a folha da fábrica com os encargos, o aluguel, a energia, a água, a
        internet e os insumos, divididos pelas peças que saem no mês. O metal vem da Margem. Só administrador vê
        esta tela.
      </p>
    </header>
  );

  if (gastos === null || parametros === null) {
    return (
      <div data-painel-largo>
        {cabecalho}
        <p className="glass mt-8 rounded-[18px] p-6 text-sm text-muted">
          <span className="font-semibold text-ink">Não deu para ler o custo de produção agora.</span> Recarregue a
          página em alguns segundos. Se continuar, avise quem cuida do painel.
        </p>
      </div>
    );
  }

  const { encargos } = parametros;
  const conta = contaDaProducao({ gastos, encargos, pecasPorMes: parametros.pecasPorMes });
  const ativos = gastos.filter((g) => g.ativo);
  const desativados = gastos.filter((g) => !g.ativo);
  const mensaisDo = (setor: Setor) => ativos.filter((g) => g.setor === setor && g.tipo === "mensal");
  const daFabrica = mensaisDo("fabrica");
  const porPeca = ativos.filter((g) => g.tipo === "por_peca");
  const confirmados = ativos.filter((g) => g.confirmado).length;
  const foraDaFabrica = conta.marketingPorMes + conta.administrativoPorMes;
  const semPecas = conta.pecasPorMes === 0;
  const fator = fatorDeEncargos(encargos);

  return (
    <div data-painel-largo>
      {cabecalho}

      <div id="resumo" className="mt-8 grid grid-cols-2 gap-3 sm:gap-5 xl:grid-cols-4">
        <Cartao Icone={Factory} rotulo="Fábrica por mês" apoio={`${daFabrica.length} gastos, com ${reais(conta.encargosDaFabrica)} de encargos`}>
          <Dinheiro valor={conta.fabricaPorMes} />
        </Cartao>
        <Cartao
          Icone={Package}
          rotulo="Peças por mês"
          tom={semPecas ? "atencao" : "neutro"}
          aviso="Falta informar"
          apoio={semPecas ? "Sem esse número não existe custo por peça" : "Par de alianças conta duas"}
        >
          {semPecas ? "A informar" : <span className="numeros">{inteiro(conta.pecasPorMes)}</span>}
        </Cartao>
        <Cartao
          Icone={Calculator}
          rotulo="Custo por peça"
          apoio={
            conta.rateioPorPeca === null
              ? "Aparece quando houver peças por mês"
              : `${reais(conta.rateioPorPeca)} de rateio e ${reais(conta.diretoPorPeca)} de insumo`
          }
        >
          {conta.fabricacaoPorPeca === null ? "A calcular" : <Dinheiro valor={conta.fabricacaoPorPeca} />}
        </Cartao>
        <Cartao
          Icone={Megaphone}
          rotulo="Fora da fábrica"
          apoio={`Por mês: ${reais(conta.marketingPorMes)} de marketing e ${reais(conta.administrativoPorMes)} de administrativo`}
        >
          <Dinheiro valor={foraDaFabrica} />
        </Cartao>
      </div>

      <p id="a-conta" className="glass mt-4 max-w-3xl rounded-[14px] p-4 text-xs leading-relaxed text-muted">
        <span className="font-semibold text-ink">A conta. </span>
        {conta.rateioPorPeca === null ? (
          <>
            A fábrica custa {reais(conta.fabricaPorMes)} por mês. Falta dizer quantas peças ela faz no mês para a tela
            dividir esse valor. Abra Peças por mês e encargos, logo abaixo.
          </>
        ) : (
          <>
            {reais(conta.fabricaPorMes)} da fábrica divididos por {inteiro(conta.pecasPorMes)} peças dão{" "}
            {reais(conta.rateioPorPeca)} por peça.
            {conta.diretoPorPeca > 0 ? ` Com ${reais(conta.diretoPorPeca)} de insumo a cada peça, ` : " Sem insumo lançado a cada peça, "}
            fabricar uma peça custa {reais(conta.fabricacaoPorPeca ?? 0)}. Toda peça leva a mesma fatia, fina ou larga.
          </>
        )}{" "}
        Marketing e administrativo ficam fora: entram no preço, não no custo de fabricar
        {conta.foraDaFabricaPorPeca !== null && foraDaFabrica > 0 ? ` (seriam ${reais(conta.foraDaFabricaPorPeca)} por peça)` : ""}.{" "}
        {confirmados} de {conta.itens} gastos têm valor exato, os outros são estimativa.
      </p>

      {acoes ? (
        <>
          <details id="parametros" className="glass mt-6 rounded-[16px] p-4 sm:p-5">
            <summary className="cursor-pointer text-sm font-semibold text-ink">Peças por mês e encargos</summary>
            <p className="mt-2 max-w-3xl text-xs text-muted">
              Hoje cada real de salário de pessoa registrada custa {pc(fator)} a mais para a empresa. INSS e
              imposto de renda descontados do funcionário não entram: já estão dentro do salário bruto.
            </p>
            <FormParametros p={parametros} acao={acoes.parametros} />
          </details>

          <details id="adicionar" className="glass mt-4 rounded-[16px] p-4 sm:p-5">
            <summary className="cursor-pointer text-sm font-semibold text-ink">Adicionar um gasto</summary>
            <Formulario acao={acoes.salvar} />
          </details>
        </>
      ) : null}

      <section className="mt-10" aria-labelledby="fabrica">
        <h2 id="fabrica" className="font-display flex items-center gap-2 text-2xl text-ink">
          <Factory size={18} className="text-brand-nav" aria-hidden /> Fábrica, todo mês
        </h2>
        <p className="mt-1 max-w-3xl text-xs text-muted">
          O que entra no custo de fabricação: quem trabalha na fábrica e o que ela gasta para funcionar.
        </p>
        <GruposDoSetor gastos={daFabrica} encargos={encargos} acoes={acoes} vazio="Nenhum gasto da fábrica cadastrado." />
      </section>

      <section className="mt-10" aria-labelledby="cada-peca">
        <h2 id="cada-peca" className="font-display flex items-center gap-2 text-2xl text-ink">
          <Gem size={18} className="text-brand-nav" aria-hidden /> A cada peça
        </h2>
        <p className="mt-1 max-w-3xl text-xs text-muted">
          O insumo que vai dentro de cada peça fabricada, fora o metal: solda, banho, pedra.
          {porPeca.length > 0 ? ` Soma ${reais(conta.diretoPorPeca)} por peça.` : ""}
        </p>
        {porPeca.length === 0 ? (
          <p className="glass mt-4 rounded-[16px] p-5 text-sm text-muted">Nenhum gasto por peça cadastrado.</p>
        ) : (
          <div className="glass mt-4 rounded-[16px] px-4 py-1 sm:px-5">
            <ul className="divide-y divide-border/60">
              {porPeca.map((g) => <Linha key={g.id} g={g} encargos={encargos} acoes={acoes} />)}
            </ul>
          </div>
        )}
      </section>

      <section className="mt-10" aria-labelledby="fora-da-fabrica">
        <h2 id="fora-da-fabrica" className="font-display flex items-center gap-2 text-2xl text-ink">
          <Megaphone size={18} className="text-brand-nav" aria-hidden /> Fora da fábrica
        </h2>
        <p className="mt-1 max-w-3xl text-xs text-muted">
          Marketing, administrativo e comercial. Ficam registrados aqui para a folha fechar, mas não entram no custo de
          fabricar a peça.
        </p>
        {(["marketing", "administrativo"] as const).map((setor) => {
          const itens = mensaisDo(setor);
          const total = setor === "marketing" ? conta.marketingPorMes : conta.administrativoPorMes;
          return (
            <div key={setor} className="mt-6">
              <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                <h3 className="text-sm font-semibold text-ink">{SETORES.find((s) => s.chave === setor)?.nome}</h3>
                <p className="numeros text-xs text-muted">{reais(total)} por mês</p>
              </div>
              <GruposDoSetor
                gastos={itens}
                encargos={encargos}
                acoes={acoes}
                vazio={setor === "marketing" ? "Nenhum gasto de marketing cadastrado." : "Nenhum gasto administrativo cadastrado."}
              />
            </div>
          );
        })}
      </section>

      <section className="mt-10" aria-labelledby="por-produto">
        <h2 id="por-produto" className="font-display flex items-center gap-2 text-2xl text-ink">
          <FileText size={18} className="text-brand-nav" aria-hidden /> Custo por produto
        </h2>
        <p className="mt-1 max-w-3xl text-xs text-muted">
          O metal é o peso vezes o preço do grama que estão em Margem
          {parametros.perdaDeMetal ? `, com ${pc(parametros.perdaDeMetal)} de perda` : ""}. A fabricação é a desta
          tela, uma para cada peça. Ao lado fica o resto que a Margem usa hoje, para comparar.
        </p>
        {produtos === null ? (
          <p className="glass mt-4 rounded-[16px] p-5 text-sm text-muted">
            <span className="font-semibold text-ink">Não deu para ler os produtos agora.</span> Os gastos acima estão
            certos. Recarregue a página para ver o custo por produto.
          </p>
        ) : produtos.linhas.length === 0 ? (
          <p className="glass mt-4 rounded-[16px] p-5 text-sm text-muted">
            Nenhum produto tem peso e preço do grama em Margem ainda. Preencha lá para o custo aparecer aqui.
          </p>
        ) : (
          <>
            <div className="glass mt-4 rounded-[16px] px-4 py-1 sm:px-5">
              <ul className="divide-y divide-border/60">
                {produtos.linhas.slice(0, PRODUTOS_NA_LISTA).map((p) => <LinhaDoProduto key={p.codigo} p={p} />)}
              </ul>
            </div>
            <p className="mt-3 max-w-3xl text-xs text-muted">
              {produtos.linhas.length > PRODUTOS_NA_LISTA
                ? `Aparecem os ${PRODUTOS_NA_LISTA} mais vendidos de ${produtos.linhas.length} produtos com metal calculado. `
                : `São ${produtos.linhas.length} produtos com metal calculado. `}
              {produtos.comCustoFixo > 0
                ? `${produtos.comCustoFixo} ${produtos.comCustoFixo === 1 ? "produto tem" : "produtos têm"} custo fixo em Margem e ${produtos.comCustoFixo === 1 ? "fica" : "ficam"} de fora, porque não há peso de metal para separar. `
                : ""}
              {produtos.semMetal > 0
                ? `${produtos.semMetal} ${produtos.semMetal === 1 ? "ainda está" : "ainda estão"} sem peso ou sem preço do grama.`
                : ""}
            </p>
          </>
        )}
      </section>

      {desativados.length > 0 ? (
        <details className="glass mt-10 rounded-[16px] px-4 py-4 sm:px-5">
          <summary className="cursor-pointer text-sm font-semibold text-ink">
            Desativados <span className="numeros font-normal text-muted">({desativados.length})</span>
          </summary>
          <ul className="mt-2 divide-y divide-border/60">
            {desativados.map((g) => <Linha key={g.id} g={g} encargos={encargos} acoes={acoes} />)}
          </ul>
        </details>
      ) : null}
    </div>
  );
}
