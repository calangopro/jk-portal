"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Check, FileUp, Loader2 } from "lucide-react";
import { antecipacaoDoGateway, cotacaoDo, GATEWAY_VAZIO, porcento, reais, ROTULO_DO_MATERIAL, taxaEfetiva, VENDAS_PARA_A_TAXA_MEDIDA, type Parametros, type TaxasDoGateway } from "@/lib/margem/calculo";
import type { FamiliaComProdutos } from "@/lib/margem/dados";
import { lerXlsx } from "@/lib/margem/ler-xlsx";
import { ehPlanilhaDePesos, lerPlanilhaDePesos, lerPlanilhaDoDono, type ImportacaoDeCustos } from "@/lib/margem/planilha-do-dono";
import { importarPlanilhaDeCustos, salvarFamiliaDeOuro, salvarParametrosDeCusto } from "./actions";

/** "4,5" e "4.5" viram 4,5; vazio vira nulo; lixo vira NaN (e o formulário avisa). */
export function lerNumero(s: string): number | null {
  const t = s.trim().replace(/R\$|\s|%/g, "");
  if (!t) return null;
  return Number(t.includes(",") ? t.replace(/\./g, "").replace(",", ".") : t);
}

const mostrar = (n: number | null, casas = 2) =>
  n === null ? "" : n.toLocaleString("pt-BR", { maximumFractionDigits: casas, useGrouping: false });

const campo =
  "h-10 w-full rounded-[10px] border border-border bg-white/80 px-3 text-sm text-ink outline-none focus:border-brand";

// ------------------------------------------------------------------ parâmetros

type Campo = { chave: string; rotulo: string; pct: boolean; ajuda: string };

const PARAMETROS: (Campo & { chave: Exclude<keyof Parametros, "gateway" | "taxa" | "regras" | "prataGramasPorMm"> })[] = [
  { chave: "cotacao18k", rotulo: "Preço do grama do ouro 18k (R$)", pct: false, ajuda: "Quanto a JK paga hoje." },
  { chave: "cotacao10k", rotulo: "Preço do grama do ouro 10k (R$)", pct: false, ajuda: "Idem, ouro 10k." },
  { chave: "cotacaoPrata", rotulo: "Preço médio do grama da prata 950 (R$)", pct: false, ajuda: "Média do que a JK paga." },
  { chave: "prataResto", rotulo: "Prata: outro custo por produto (R$)", pct: false, ajuda: "O que não é prata, fora o brinde e a caixinha (que estão nas regras). Vazio se não houver." },
  { chave: "imposto", rotulo: "Imposto sobre a venda (%)", pct: true, ajuda: "Sobre o valor vendido." },
  { chave: "frete", rotulo: "Frete médio que a JK paga por pedido (R$)", pct: false, ajuda: "A média de todos os pedidos, contando os de frete grátis. 0 se o cliente paga." },
  { chave: "embalagem", rotulo: "Embalagem do pedido (R$)", pct: false, ajuda: "Caixa de envio, papel, cartão. A caixinha das alianças e o anel de brinde estão nas regras de custo." },
  { chave: "anuncioMeta", rotulo: "Meta de anúncio (% do faturamento)", pct: true, ajuda: "Quanto se aceita gastar com anúncio para vender. A conta do preço usa a meta, e não o gasto real do mês, que aparece ao lado para comparar. Vazio: usa o real dos últimos 30 dias." },
  { chave: "margemMinima", rotulo: "Margem mínima (%)", pct: true, ajuda: "O piso: a menor margem aceita numa venda, depois de peça, taxa, imposto, frete, embalagem e anúncio. Abaixo disso, fica vermelho e a campanha pede justificativa." },
  { chave: "margemIdeal", rotulo: "Margem ideal (%)", pct: true, ajuda: "O alvo: a margem que se quer em cada produto. É com ela que sai o veredito (barato, bom, ideal ou caro) e o preço ideal. Vazia: a sugestão do painel." },
];

const GATEWAY: (Campo & { chave: keyof TaxasDoGateway })[] = [
  { chave: "cartao", rotulo: "Cartão de crédito: taxa (%)", pct: true, ajuda: "Sobre o total do pedido, frete incluso. Na Appmax: 3,49% com repasse em 30 dias." },
  { chave: "pix", rotulo: "Pix: taxa (%)", pct: true, ajuda: "Sobre a venda no Pix. Na Appmax: 0,89%, e o R$ 0,99 vai na tarifa fixa." },
  { chave: "antecipacaoAoMes", rotulo: "Antecipação: taxa ao mês (%)", pct: true, ajuda: "Proporcional aos dias. Na Appmax: 2,49% ao mês." },
  { chave: "fracaoAntecipada", rotulo: "Antecipação: parte das vendas no cartão que é antecipada (%)", pct: true, ajuda: "100 se toda venda é antecipada, 0 se nenhuma." },
  { chave: "prazoMeses", rotulo: "Antecipação: prazo médio adiantado (meses)", pct: false, ajuda: "Quanto o dinheiro vem antes, em média. Venda em 10x costuma ficar perto de 5,5." },
  { chave: "proporcaoCartao", rotulo: "Vendas no cartão (%)", pct: true, ajuda: "O resto é Pix. Vazio conta tudo como cartão." },
];

const paraTela = (v: number | null | undefined, pct: boolean) => mostrar(v === null || v === undefined ? null : pct ? v * 100 : v, 4);

export function FormParametros({
  inicial, daLista,
}: {
  inicial: Parametros;
  daLista?: { imposto: number | null; frete: number | null; embalagem: number | null; taxa?: { fracao: number; pedidos: number } | null };
}) {
  const router = useRouter();
  const gatewayInicial = inicial.gateway ?? GATEWAY_VAZIO;
  const [valores, setValores] = useState<Record<string, string>>(() => ({
    ...Object.fromEntries(PARAMETROS.map((p) => [p.chave, paraTela(inicial[p.chave], p.pct)])),
    tarifaFixa: paraTela(inicial.tarifaFixa, false),
    ...Object.fromEntries(GATEWAY.map((g) => [g.chave, paraTela(gatewayInicial[g.chave], g.pct)])),
  }));
  const [aviso, setAviso] = useState<{ ok: boolean; texto: string } | null>(null);
  const [salvando, comecar] = useTransition();

  const ler = (d: Campo): number | null => {
    const n = lerNumero(valores[d.chave] ?? "");
    return n === null ? null : d.pct ? n / 100 : n;
  };
  const invalido = (d: Campo) => {
    const n = lerNumero(valores[d.chave] ?? "");
    if (n === null) return false;
    if (!Number.isFinite(n) || n < 0) return true;
    if (d.chave === "prazoMeses") return n > 24;
    if (!d.pct) return false;
    return GATEWAY.some((g) => g.chave === d.chave) ? n > 100 : n >= 100;
  };

  const gatewayAgora = (): TaxasDoGateway =>
    Object.fromEntries(GATEWAY.map((g) => [g.chave, ler(g)])) as TaxasDoGateway;
  const efetiva = taxaEfetiva(
    Object.fromEntries(GATEWAY.map((g) => [g.chave, invalido(g) ? null : ler(g)])) as TaxasDoGateway,
  );

  const salvar = () =>
    comecar(async () => {
      const todos = [...PARAMETROS, { chave: "tarifaFixa", rotulo: "Tarifa fixa por venda (R$)", pct: false, ajuda: "" }, ...GATEWAY];
      const ruim = todos.find(invalido);
      if (ruim) {
        setAviso({ ok: false, texto: `Valor inválido em "${ruim.rotulo}".` });
        return;
      }
      const p: Partial<Parametros> = { gateway: gatewayAgora() };
      for (const d of PARAMETROS) p[d.chave] = ler(d);
      p.tarifaFixa = lerNumero(valores.tarifaFixa ?? "");
      const r = await salvarParametrosDeCusto(p);
      setAviso(r.ok ? { ok: true, texto: "Salvo. As margens já usam os valores novos." } : { ok: false, texto: r.erro });
      if (r.ok) router.refresh();
    });

  /** O que a lista de Custos daria quando o campo está vazio: a conta usa isso, e o campo preenchido passa na frente. */
  const doCustos = (chave: string): string | null => {
    if ((valores[chave] ?? "").trim() !== "" || !daLista) return null;
    if (chave === "imposto" && daLista.imposto !== null) return `${(daLista.imposto * 100).toLocaleString("pt-BR", { maximumFractionDigits: 2 })}% (o imposto do mês na lista de Custos sobre o faturamento)`;
    if (chave === "frete" && daLista.frete !== null) return `${reais(daLista.frete)} (o frete do mês na lista de Custos menos o que os clientes pagam, por venda)`;
    if (chave === "embalagem" && daLista.embalagem !== null) return `${reais(daLista.embalagem)} (o por pedido da lista de Custos mais a parte mensal dividida pelas vendas)`;
    return null;
  };

  const entrada = (d: Campo) => (
    <label key={d.chave} className="block">
      <span className="text-xs font-semibold text-ink">{d.rotulo}</span>
      <input
        inputMode="decimal"
        value={valores[d.chave] ?? ""}
        onChange={(e) => setValores((v) => ({ ...v, [d.chave]: e.target.value }))}
        className={`mt-1 ${campo}`}
      />
      <span className="mt-0.5 block text-[0.7rem] text-muted">{d.ajuda}</span>
      {doCustos(d.chave) ? <span className="mt-0.5 block text-[0.7rem] font-semibold text-brand-strong">Vazio: a conta usa {doCustos(d.chave)}.</span> : null}
    </label>
  );

  return (
    <div className="glass rounded-[20px] p-5">
      <p className="text-sm font-semibold text-ink">Parâmetros</p>
      <p className="mt-1 text-sm text-muted">Quando o ouro ou a prata mudar, troque só o preço do grama: todas as margens se recalculam. O peso de cada peça sai das regras de custo, logo abaixo.</p>
      <div className="mt-4 grid gap-3 sm:grid-cols-2">{PARAMETROS.map(entrada)}</div>

      <p className="mt-6 text-sm font-semibold text-ink">Taxas do gateway (Appmax)</p>
      <p className="mt-1 text-sm text-muted">
        A taxa que a margem desconta de cada venda é a soma destas partes. Campo vazio conta zero, então a margem só fica
        mais honesta à medida que você preenche. Com todas vazias, vale a taxa única de antes.
      </p>
      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        {entrada({ chave: "tarifaFixa", rotulo: "Tarifa fixa por venda (R$)", pct: false, ajuda: "Em reais, não em %. Na Appmax: R$ 0,99 por venda aprovada, no cartão e no Pix (um valor só, não soma)." })}
        {GATEWAY.map(entrada)}
      </div>
      <p className="mt-3 text-sm text-ink" aria-live="polite">
        {efetiva === null
          ? inicial.taxa === null
            ? "Taxa efetiva: ainda não preenchida, conta como zero."
            : `Taxa efetiva: ${porcento(inicial.taxa, 2)} (a taxa única de antes; preencha as partes para trocar).`
          : `Taxa efetiva: ${porcento(efetiva, 2)} do preço, mais a tarifa fixa por venda.`}
      </p>
      {/* Cartão 103: uma taxa só em todas as contas. Com vendas lidas na Appmax, a conta usa a medida mais a antecipação. */}
      {daLista?.taxa && daLista.taxa.pedidos >= VENDAS_PARA_A_TAXA_MEDIDA ? (
        <p className="mt-2 rounded-[10px] bg-[var(--setor)]/10 px-3 py-2 text-sm text-ink">
          <span className="font-semibold">A conta usa a taxa medida na Appmax:</span> {porcento(daLista.taxa.fracao, 2)} do que se vendeu em{" "}
          {daLista.taxa.pedidos} vendas dos últimos 30 dias, com a tarifa fixa dentro
          {antecipacaoDoGateway(gatewayAgora()) > 0
            ? `, mais ${porcento(antecipacaoDoGateway(gatewayAgora()), 2)} de antecipação pelas partes acima`
            : ", mais a antecipação quando a fração antecipada e o prazo estiverem preenchidos"}
          . As partes daqui valem quando a Appmax não tiver leitura.
        </p>
      ) : null}

      <div className="mt-4 flex items-center gap-3">
        <button
          type="button"
          onClick={salvar}
          disabled={salvando}
          className="rounded-full bg-brand px-5 py-2 text-sm font-semibold text-ink hover:bg-brand-light disabled:opacity-60"
        >
          {salvando ? "Salvando…" : "Salvar parâmetros"}
        </button>
        {aviso ? <p className={`text-xs ${aviso.ok ? "text-brand-strong" : "text-wine"}`}>{aviso.texto}</p> : null}
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ importar

export function ImportarPlanilha() {
  const router = useRouter();
  const entrada = useRef<HTMLInputElement>(null);
  const [lida, setLida] = useState<ImportacaoDeCustos | null>(null);
  const [nome, setNome] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const [resultado, setResultado] = useState<string | null>(null);
  const [trabalhando, comecar] = useTransition();

  const ler = async (arquivo: File | undefined) => {
    if (!arquivo) return;
    setErro(null);
    setResultado(null);
    setLida(null);
    try {
      const pasta = await lerXlsx(new Uint8Array(await arquivo.arrayBuffer()));
      // A planilha do dono (parâmetros, famílias e exceções) ou a de pesos por
      // produto do Carlos ("Peso e Valores Ouro18k/10k"): o formato decide.
      setLida(ehPlanilhaDePesos(pasta) ? lerPlanilhaDePesos(pasta) : lerPlanilhaDoDono(pasta));
      setNome(arquivo.name);
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Não consegui ler a planilha.");
    } finally {
      if (entrada.current) entrada.current.value = "";
    }
  };

  const importar = () =>
    comecar(async () => {
      if (!lida) return;
      const r = await importarPlanilhaDeCustos(lida);
      if (!r.ok) {
        setErro(r.erro);
        return;
      }
      setLida(null);
      setResultado(
        `Importado: ${r.parametros} parâmetros, ${r.familias} famílias, ${r.ouro} exceções de ouro e ${r.fixos} custos fixos.` +
          (r.naoAchados.length ? ` ${r.naoAchados.length} códigos não estão no catálogo (${r.naoAchados.slice(0, 6).join(", ")}).` : ""),
      );
      router.refresh();
    });

  const total = lida ? Object.keys(lida.parametros).length + lida.familias.length + lida.ouro.length + lida.fixos.length : 0;

  return (
    <div className="glass rounded-[20px] p-5">
      <p className="text-sm font-semibold text-ink">Importar a planilha do dono</p>
      <p className="mt-1 text-sm text-muted">
        A planilha “custos-jk-para-o-dono.xlsx”, preenchida. Só as células com valor entram: vazio nunca apaga o que já está
        aqui. Também vale exportada do Google Planilhas ou do Numbers, em .xlsx.
      </p>
      <label className="mt-4 inline-flex cursor-pointer items-center gap-2 rounded-full bg-ink px-4 py-2 text-sm font-semibold text-white hover:bg-charcoal">
        <FileUp size={14} /> Escolher a planilha
        <input
          ref={entrada}
          type="file"
          accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
          className="sr-only"
          onChange={(e) => ler(e.target.files?.[0])}
        />
      </label>

      {erro ? (
        <p role="alert" className="mt-3 text-xs text-wine">
          {erro}
        </p>
      ) : null}

      {lida ? (
        <div className="mt-4 rounded-[12px] border border-border bg-white/70 p-4 text-sm" aria-live="polite">
          <p className="font-semibold text-ink">{nome}</p>
          <ul className="mt-2 space-y-0.5 text-muted">
            <li>{Object.keys(lida.parametros).length} parâmetros preenchidos</li>
            <li>{lida.familias.length} famílias de ouro com peso ou resto</li>
            <li>{lida.ouro.length} produtos de ouro com valor próprio</li>
            <li>{lida.fixos.length} produtos de prata e semijoia com custo</li>
          </ul>
          {lida.avisos.length ? (
            <ul className="mt-2 space-y-0.5 text-xs text-wine">
              {lida.avisos.slice(0, 5).map((a) => (
                <li key={a}>{a}</li>
              ))}
            </ul>
          ) : null}
          <button
            type="button"
            onClick={importar}
            disabled={trabalhando || total === 0}
            className="mt-3 inline-flex items-center gap-2 rounded-full bg-brand px-5 py-2 text-sm font-semibold text-ink hover:bg-brand-light disabled:opacity-50"
          >
            {trabalhando ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} />}
            {total === 0 ? "A planilha está vazia" : "Importar"}
          </button>
        </div>
      ) : null}

      {resultado ? <p className="mt-3 text-xs text-brand-strong">{resultado}</p> : null}
    </div>
  );
}

// ------------------------------------------------------------------ famílias

export function TabelaDeFamilias({ familias, parametros }: { familias: FamiliaComProdutos[]; parametros: Parametros }) {
  return (
    <section className="glass mt-6 overflow-hidden rounded-[20px]">
      <div className="p-5">
        <p className="text-sm font-semibold text-ink">Ouro por família</p>
        <p className="mt-1 text-sm text-muted">
          O mesmo modelo pesa igual, então o peso se escreve uma vez por família. Gramas: o ouro do par (ou da peça) no
          tamanho que mais vende. Resto: tudo que não é ouro (feitio, pedras, prata, caixinha); vazio, pedras, brinde e
          caixinha saem das regras de custo. Produto que pesar diferente se corrige na gaveta dele, em Produtos.
        </p>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[54rem] text-left text-sm">
          <thead>
            <tr className="border-y border-border/70 text-xs uppercase tracking-wider text-muted">
              <th className="px-4 py-3 font-semibold">Família</th>
              <th className="px-4 py-3 font-semibold">Peça</th>
              <th className="px-4 py-3 font-semibold">Produtos</th>
              <th className="px-4 py-3 font-semibold">Gramas</th>
              <th className="px-4 py-3 font-semibold">Aros de referência</th>
              <th className="px-4 py-3 font-semibold">Resto (R$)</th>
              <th className="px-4 py-3 font-semibold">Custo</th>
              <th className="px-4 py-3" />
            </tr>
          </thead>
          <tbody>
            {familias.map((f) => (
              <LinhaDaFamilia key={f.codigo} f={f} parametros={parametros} />
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function LinhaDaFamilia({ f, parametros }: { f: FamiliaComProdutos; parametros: Parametros }) {
  const router = useRouter();
  const [gramas, setGramas] = useState(mostrar(f.gramas, 3));
  const [aros, setAros] = useState(f.arosReferencia ?? "");
  const [resto, setResto] = useState(mostrar(f.resto));
  const [estado, setEstado] = useState<"" | "salvo" | string>("");
  const [salvando, comecar] = useTransition();

  const g = lerNumero(gramas);
  const r = lerNumero(resto);
  const cot = cotacaoDo(f.material, parametros);
  const custo = g === null && r === null ? null : (g ?? 0) * (cot ?? 0) + (r ?? 0);
  const mudou = gramas !== mostrar(f.gramas, 3) || aros !== (f.arosReferencia ?? "") || resto !== mostrar(f.resto);

  const salvar = () =>
    comecar(async () => {
      if ((g !== null && (!Number.isFinite(g) || g <= 0)) || (r !== null && (!Number.isFinite(r) || r < 0))) {
        setEstado("Número inválido");
        return;
      }
      const res = await salvarFamiliaDeOuro(f.codigo, { gramas: g, arosReferencia: aros || null, resto: r });
      setEstado(res.ok ? "salvo" : res.erro);
      if (res.ok) router.refresh();
    });

  const pequeno = "h-9 w-24 rounded-[8px] border border-border bg-white/80 px-2 text-sm outline-none focus:border-brand";
  return (
    <tr className="border-b border-border/40 last:border-0">
      <td className="px-4 py-2 font-semibold text-ink">{f.codigo}</td>
      <td className="px-4 py-2">
        <span className="text-ink">{ROTULO_DO_MATERIAL[f.material]}</span>{" "}
        <span className="text-muted">
          · {f.tipo} · {f.largura} · {f.perfil}
        </span>
      </td>
      <td className="px-4 py-2 text-muted">{f.produtos}</td>
      <td className="px-4 py-2">
        <input inputMode="decimal" value={gramas} onChange={(e) => setGramas(e.target.value)} className={pequeno} aria-label={`Gramas da ${f.codigo}`} />
      </td>
      <td className="px-4 py-2">
        <input value={aros} onChange={(e) => setAros(e.target.value)} maxLength={60} className={`${pequeno} w-28`} aria-label={`Aros de referência da ${f.codigo}`} />
      </td>
      <td className="px-4 py-2">
        <input inputMode="decimal" value={resto} onChange={(e) => setResto(e.target.value)} className={pequeno} aria-label={`Resto da peça da ${f.codigo}`} />
      </td>
      <td className="px-4 py-2 text-ink">
        {custo !== null && Number.isFinite(custo) ? reais(custo) : <span className="text-muted">sem peso</span>}
        {g !== null && !cot ? <span className="block text-[0.7rem] text-wine">falta o preço do grama</span> : null}
      </td>
      <td className="px-4 py-2 text-right">
        {mudou ? (
          <button
            type="button"
            onClick={salvar}
            disabled={salvando}
            className="rounded-full bg-brand px-3 py-1.5 text-xs font-semibold text-ink hover:bg-brand-light disabled:opacity-60"
          >
            {salvando ? "…" : "Salvar"}
          </button>
        ) : estado === "salvo" ? (
          <Check size={15} className="ml-auto text-brand-strong" aria-label="Salvo" />
        ) : estado ? (
          <span className="text-xs text-wine">{estado}</span>
        ) : null}
      </td>
    </tr>
  );
}
