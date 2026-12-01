"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  chaveDoSolitario,
  MATERIAIS_POR_MM,
  MODELOS,
  REGRAS_VAZIAS,
  ROTULO_DO_MATERIAL,
  ROTULO_DO_MODELO,
  TAMANHOS_DE_PEDRA,
  type MaterialPorMm,
  type Modelo,
  type RegrasDeCusto,
  type TipoDePeca,
} from "@/lib/margem/calculo";
import { salvarParametrosDeCusto } from "./actions";
import { lerNumero } from "./PainelDeMargem";

export type GramasMedidas = { material: MaterialPorMm; modelo: Modelo; mediana: number; produtos: number }[];

const mostrar = (n: number | null, casas = 4) => (n === null ? "" : n.toLocaleString("pt-BR", { maximumFractionDigits: casas, useGrouping: false }));
const campo = "h-10 w-full rounded-[10px] border border-border bg-white/80 px-3 text-sm text-ink outline-none focus:border-brand";

type Def = { chave: string; rotulo: string; ajuda?: string; pct?: boolean; max?: number };

const TIPO: Record<TipoDePeca, string> = { alianca: "aliança", anel: "anel" };

/** Cada campo do formulário tem uma chave plana; `paraRegras` remonta o objeto. */
function valoresIniciais(r: RegrasDeCusto): Record<string, string> {
  const v: Record<string, string> = {};
  for (const m of MATERIAIS_POR_MM) for (const t of ["alianca", "anel"] as TipoDePeca[]) v[`g.${m}.${t}`] = mostrar(r.gramasPorMm[m][t]);
  for (const m of MODELOS) v[`f.${m}`] = mostrar(r.fatorDoModelo[m], 3);
  for (const t of TAMANHOS_DE_PEDRA) v[`p.${t}`] = mostrar(r.custoDaPedra[t]);
  v.meia = mostrar(r.pedrasMeiaVolta, 0);
  v.completa = mostrar(r.pedrasVoltaCompleta, 0);
  v.brinde = mostrar(r.brinde, 2);
  v.solLarg = mostrar(r.solitarioLarguraMm, 2);
  v.solPedra = mostrar(r.solitarioPedra, 2);
  v.cravP = mostrar(r.cravacaoPequena, 2);
  v.cravG = mostrar(r.cravacaoGrande, 2);
  v.gravL = mostrar(r.gravacaoLaser, 2);
  v.gravM = mostrar(r.gravacaoManual, 2);
  v.caixinha = mostrar(r.caixinha, 2);
  v.caixinhaEspecial = mostrar(r.caixinhaEspecial, 2);
  v.brindeGratis = mostrar(r.brindeGratis, 2);
  v.folga = r.folga === null ? "" : mostrar(r.folga * 100, 2);
  v.ouro10 = r.margemDoOuro?.ouro_10k == null ? "" : mostrar(r.margemDoOuro.ouro_10k * 100, 2);
  v.ouro18 = r.margemDoOuro?.ouro_18k == null ? "" : mostrar(r.margemDoOuro.ouro_18k * 100, 2);
  return v;
}

/**
 * As regras do custo das peças (cartão 82). O painel lê o nome de cada produto
 * e calcula o custo com estes números; peso gravado no produto e custo fixo
 * continuam vencendo. Campo vazio fica vazio: o produto que precisa dele
 * aparece sem custo, com o motivo, na cobertura.
 */
export function FormRegrasDeCusto({ inicial, medidas = [] }: { inicial: RegrasDeCusto | undefined; medidas?: GramasMedidas }) {
  const router = useRouter();
  const [valores, setValores] = useState(() => valoresIniciais(inicial ?? REGRAS_VAZIAS));
  // Cartão 130: a tabela do solitário pelo nome, uma linha por anel ("Forever 35").
  const [tabela, setTabela] = useState(() =>
    Object.entries((inicial ?? REGRAS_VAZIAS).solitarioPorNome ?? {})
      .map(([nome, valor]) => `${nome.charAt(0).toUpperCase() + nome.slice(1)} ${mostrar(valor, 2)}`)
      .join("\n"),
  );
  const lerTabela = (): { ok: true; t: Record<string, number> } | { ok: false; linha: string } => {
    const t: Record<string, number> = {};
    for (const linha of tabela.split(/\r?\n/).map((l) => l.trim()).filter(Boolean)) {
      const m = /^(.+?)[\s:=-]+([0-9]+(?:[.,][0-9]{1,2})?)$/.exec(linha);
      const nome = m ? chaveDoSolitario(m[1]) : "";
      if (!m || !nome) return { ok: false, linha };
      t[nome] = Number(m[2].replace(",", "."));
    }
    return { ok: true, t };
  };
  const [aviso, setAviso] = useState<{ ok: boolean; texto: string } | null>(null);
  const [salvando, comecar] = useTransition();

  const numero = (k: string) => lerNumero(valores[k] ?? "");
  const invalido = (d: Def) => {
    const n = numero(d.chave);
    return n !== null && (!Number.isFinite(n) || n < 0 || (d.max !== undefined && n > d.max));
  };

  const medida = (material: MaterialPorMm, modelo: Modelo) => medidas.find((m) => m.material === material && m.modelo === modelo);
  const referencia = (material: MaterialPorMm): string | null => {
    const ms = medidas.filter((m) => m.material === material);
    if (!ms.length) return null;
    return `Nos pesos gravados (mediana por peça): ${ms.map((m) => `${ROTULO_DO_MODELO[m.modelo].toLowerCase()} ${mostrar(m.mediana, 3)} g/mm em ${m.produtos} produtos`).join(", ")}. Só referência: não entra na conta sozinha.`;
  };
  const referenciaDoFator = (modelo: (typeof MODELOS)[number]): string | null => {
    for (const material of MATERIAIS_POR_MM) {
      const base = medida(material, "reta");
      const este = medida(material, modelo);
      if (base && este) return `No ${ROTULO_DO_MATERIAL[material].toLowerCase()} gravado: ${mostrar(este.mediana / base.mediana, 2)} (${este.produtos} produtos).`;
    }
    return null;
  };

  const GRAMAS: Def[] = MATERIAIS_POR_MM.flatMap((m) =>
    (["alianca", "anel"] as TipoDePeca[]).map((t) => ({ chave: `g.${m}.${t}`, rotulo: `${ROTULO_DO_MATERIAL[m]}, ${TIPO[t]} (g por mm)`, max: 50 })),
  );
  const FATORES: Def[] = MODELOS.map((m) => ({ chave: `f.${m}`, rotulo: `${ROTULO_DO_MODELO[m]}`, max: 10 }));
  const PEDRAS: Def[] = [
    ...TAMANHOS_DE_PEDRA.map((t) => ({ chave: `p.${t}`, rotulo: `Zircônia de ${t} mm: custo de uma pedra (R$)` })),
    { chave: "meia", rotulo: "Pedras na meia volta", ajuda: "Numa peça. Nome com cravejada sem dizer a volta conta como meia volta." },
    { chave: "completa", rotulo: "Pedras na volta completa", ajuda: "Numa peça." },
  ];
  const OUTROS: Def[] = [
    { chave: "brinde", rotulo: "Anel solitário de brinde (R$)", ajuda: "Entra quando o nome tem \"+ Anel Solitário Brinde\". Também vale para o solitário com nome quando a largura dele estiver vazia." },
    { chave: "solLarg", rotulo: "Solitário com nome: largura do aro (mm)", max: 20, ajuda: "Roma, Diamond, Forever, Maldivas, Queen e os outros custam mais que o de brinde: o painel calcula como peça de prata (largura x gramas por mm do anel, ou da aliança, x preço do grama), mais a pedra central e a fábrica de uma peça." },
    { chave: "solPedra", rotulo: "Solitário com nome: pedra central (R$)", ajuda: "Zircônia maior que as da meia volta. Vazio: não entra, com aviso." },
    { chave: "caixinha", rotulo: "Caixinha de alianças (R$)", ajuda: "Uma por produto de aliança, par ou peça. Preenchida, a caixinha sai da média de embalagem da lista de Custos, para não contar duas vezes." },
    { chave: "caixinhaEspecial", rotulo: "Caixinha especial escolhida pelo cliente (R$)", ajuda: "Vermelha, coração, madeira, couro: a que o cliente escolhe no lugar da padrão, no pedido. Vazio: conta a padrão, com aviso." },
    { chave: "brindeGratis", rotulo: "Brinde grátis no pedido (R$ por peça)", ajuda: "O item que entra no pedido por R$ 0, como o brinco de semijoia que vai de presente. Vazio: conta zero na conta da venda e no CPA, com aviso." },
    { chave: "folga", rotulo: "Folga sobre o custo estimado (%)", pct: true, max: 99, ajuda: "Só no metal calculado pela largura e nas pedras. Não entra no peso gravado nem no brinde e na caixinha. Não é a margem mínima." },
  ];
  const OURO: Def[] = [
    { chave: "ouro10", rotulo: "Margem da fábrica no ouro 10k (%)", pct: true, max: 95, ajuda: "63% leva o custo do grama aos R$ 1.350 de venda." },
    { chave: "ouro18", rotulo: "Margem da fábrica no ouro 18k (%)", pct: true, max: 95, ajuda: "70% leva o custo do grama aos R$ 1.750 de venda." },
  ];
  const CRAVACAO: Def[] = [
    { chave: "cravP", rotulo: "Cravação de pedra pequena, por pedra (R$)", ajuda: "Até 1,5 mm. A fábrica não tem esse custo separado: R$ 1,50 saiu do catálogo (pares da mesma largura com e sem pedra)." },
    { chave: "cravG", rotulo: "Cravação de pedra grande, por pedra (R$)", ajuda: "2 mm ou mais, e a pedra central do solitário." },
    { chave: "gravL", rotulo: "Gravação a laser do modelo, por produto (R$)", ajuda: "Uma vez por produto (o par paga uma vez) com desenho gravado por fora, como as laterais da Chloe. A gravação interna e a do nome não contam." },
    { chave: "gravM", rotulo: "Gravação manual do modelo, por produto (R$)" },
  ];
  const todos = [...GRAMAS, ...FATORES, ...PEDRAS, ...OUTROS, ...OURO, ...CRAVACAO];
  const fracao = (k: string) => (numero(k) === null ? null : (numero(k) as number) / 100);

  const paraRegras = (): RegrasDeCusto => ({
    gramasPorMm: Object.fromEntries(
      MATERIAIS_POR_MM.map((m) => [m, { alianca: numero(`g.${m}.alianca`), anel: numero(`g.${m}.anel`) }]),
    ) as RegrasDeCusto["gramasPorMm"],
    fatorDoModelo: Object.fromEntries(MODELOS.map((m) => [m, numero(`f.${m}`)])) as RegrasDeCusto["fatorDoModelo"],
    custoDaPedra: Object.fromEntries(TAMANHOS_DE_PEDRA.map((t) => [t, numero(`p.${t}`)])) as RegrasDeCusto["custoDaPedra"],
    pedrasMeiaVolta: numero("meia"),
    pedrasVoltaCompleta: numero("completa"),
    brinde: numero("brinde"),
    solitarioLarguraMm: numero("solLarg"),
    solitarioPedra: numero("solPedra"),
    solitarioPorNome: (() => {
      const r = lerTabela();
      return r.ok ? r.t : {};
    })(),
    caixinha: numero("caixinha"),
    caixinhaEspecial: numero("caixinhaEspecial"),
    brindeGratis: numero("brindeGratis"),
    folga: numero("folga") === null ? null : (numero("folga") as number) / 100,
    margemDoOuro: { ouro_10k: fracao("ouro10"), ouro_18k: fracao("ouro18") },
    cravacaoPequena: numero("cravP"),
    cravacaoGrande: numero("cravG"),
    gravacaoLaser: numero("gravL"),
    gravacaoManual: numero("gravM"),
  });

  const salvar = () =>
    comecar(async () => {
      const ruim = todos.find(invalido);
      if (ruim) {
        setAviso({ ok: false, texto: `Valor inválido em "${ruim.rotulo}".` });
        return;
      }
      const t = lerTabela();
      if (!t.ok) {
        setAviso({ ok: false, texto: `Não entendi a linha "${t.linha}" do custo do solitário. Escreva o nome e o valor, como "Forever 35".` });
        return;
      }
      const r = await salvarParametrosDeCusto({ regras: paraRegras() });
      setAviso(r.ok ? { ok: true, texto: "Salvo. Os custos já usam as regras novas." } : { ok: false, texto: r.erro });
      if (r.ok) router.refresh();
    });

  const entrada = (d: Def, extra?: string | null) => (
    <label key={d.chave} className="block min-w-0">
      <span className="text-xs font-semibold text-ink">{d.rotulo}</span>
      <input
        inputMode="decimal"
        value={valores[d.chave] ?? ""}
        onChange={(e) => setValores((v) => ({ ...v, [d.chave]: e.target.value }))}
        aria-invalid={invalido(d)}
        className={`mt-1 ${campo} ${invalido(d) ? "border-wine" : ""}`}
      />
      {d.ajuda ? <span className="mt-0.5 block text-[0.7rem] text-muted">{d.ajuda}</span> : null}
      {extra ? <span className="mt-0.5 block text-[0.7rem] text-brand-strong">{extra}</span> : null}
    </label>
  );

  return (
    <section className="glass mt-6 rounded-[20px] p-5" id="regras">
      <p className="text-sm font-semibold text-ink">Regras de custo das peças</p>
      <p className="mt-1 text-sm text-muted">
        O painel lê o nome de cada produto (largura, par ou peça, aliança ou anel, modelo, pedras e brinde) e calcula o custo
        com estes números. Peso gravado no produto e custo fixo vencem as regras. Campo vazio fica vazio: quem precisa dele
        aparece sem custo, com o motivo, na cobertura acima.
      </p>

      <p className="mt-5 text-xs font-semibold uppercase tracking-wider text-muted">Gramas por milímetro de largura, numa peça</p>
      <p className="mt-1 text-xs text-muted">Par conta duas peças. O peso varia com o aro: este é o médio.</p>
      <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
        {MATERIAIS_POR_MM.map((m) => (
          <div key={m} className="contents">
            {entrada(GRAMAS.find((g) => g.chave === `g.${m}.alianca`)!, referencia(m))}
            {entrada(GRAMAS.find((g) => g.chave === `g.${m}.anel`)!)}
          </div>
        ))}
      </div>

      <p className="mt-6 text-xs font-semibold uppercase tracking-wider text-muted">Peso do modelo, em relação à reta</p>
      <p className="mt-1 text-xs text-muted">Reta é 1. 1,33 pesa 33% mais. Vazio: o modelo conta como reta, e o detalhe do produto diz isso.</p>
      <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">{FATORES.map((f) => entrada(f, referenciaDoFator(f.chave.slice(2) as (typeof MODELOS)[number])))}</div>

      <p className="mt-6 text-xs font-semibold uppercase tracking-wider text-muted">Pedras</p>
      <p className="mt-1 text-xs text-muted">O nome não diz o tamanho da pedra: a conta usa a mais cara preenchida. No par, só uma peça leva pedras.</p>
      <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">{PEDRAS.map((p) => entrada(p))}</div>

      <p className="mt-6 text-xs font-semibold uppercase tracking-wider text-muted">Cravação e gravação do modelo</p>
      <p className="mt-1 text-xs text-muted">
        A pedra custa centavos; o que encarece é cravar. Quantas pedras e se o produto tem gravação por fora no desenho sai da leitura
        da peça (descrição e foto, pela IA), conferida na própria lista de preços. Sem leitura, a meia volta e a volta completa usam
        as quantidades acima.
      </p>
      <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">{CRAVACAO.map((o) => entrada(o))}</div>

      <p className="mt-6 text-xs font-semibold uppercase tracking-wider text-muted">Custo do anel solitário pelo nome</p>
      <p className="mt-1 text-xs text-muted">
        Quanto a fábrica cobra por um anel inteiro. Vale no anel que vai junto do par (&quot;+ Anel Solitário Forever&quot;), na escolha do
        cliente no pedido e no solitário de prata vendido sozinho. Um por linha: nome e valor. O anel de brinde fica no campo de brinde, abaixo.
      </p>
      <label className="mt-3 block">
        <span className="sr-only">Custo do anel solitário pelo nome</span>
        <textarea
          value={tabela}
          onChange={(e) => setTabela(e.target.value)}
          rows={8}
          placeholder={"Forever 35\nRoma 25\nMaldivas 35"}
          className={`${campo} h-auto py-2 font-mono`}
        />
      </label>

      <p className="mt-6 text-xs font-semibold uppercase tracking-wider text-muted">Preço do ouro pelo grama</p>
      <p className="mt-1 text-xs text-muted">
        A peça de ouro se vende pelo peso: preço = custo do metal ÷ (1 − margem da fábrica), em ,90. O preço ideal e o selo das peças de
        ouro saem daqui, e não da margem ideal da loja. O custo do grama continua o do material; quando o ouro mudar, troque só ele.
        Vazio: o ouro segue a régua de todos.
      </p>
      <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">{OURO.map((o) => entrada(o))}</div>

      <p className="mt-6 text-xs font-semibold uppercase tracking-wider text-muted">Brinde, caixinha e folga</p>
      <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">{OUTROS.map((o) => entrada(o))}</div>

      <div className="mt-5 flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={salvar}
          disabled={salvando}
          className="rounded-full bg-brand px-5 py-2 text-sm font-semibold text-ink hover:bg-brand-light disabled:opacity-60"
        >
          {salvando ? "Salvando…" : "Salvar regras"}
        </button>
        {aviso ? (
          <p role="status" className={`text-xs ${aviso.ok ? "text-brand-strong" : "text-wine"}`}>
            {aviso.texto}
          </p>
        ) : null}
      </div>
    </section>
  );
}
