/**
 * Conciliação do balcão (cartão 131): conferir que o dinheiro que a loja
 * anotou no pedido entrou de verdade. É a regra pura; as tabelas são da 0253
 * (`loja_recebimentos`, `loja_maquininhas`, `loja_caixa`) e a estratégia por
 * meio de pagamento está em `docs/conciliacao-das-lojas.md`.
 *
 * DO MAIS CERTO PARA O MENOS CERTO, E NUNCA NO CHUTE:
 * 1. Código de autorização (ou NSU) igual e mesmo valor: é a mesma transação.
 * 2. Sem código: mesmo valor, forma que combina, mesma loja (quando as duas
 *    pontas dizem a loja) e hora perto. Só casa quando há UM candidato dos
 *    dois lados; dois pagamentos de R$ 500 no mesmo minuto viram dúvida, para
 *    uma pessoa decidir.
 * 3. Dinheiro não tem extrato por venda: confere-se o dia, somando o que o
 *    painel diz que entrou em dinheiro contra o que a loja contou no caixa.
 *
 * Arquivo puro (teste em `scripts/teste-balcao.mts`).
 */

export type PagamentoParaConciliar = {
  id: string;
  loja: string;
  forma: "pix" | "credito" | "debito" | "dinheiro" | "link" | "outro";
  valor: number;
  /** Quando a loja anotou (ISO). */
  criadoEm: string;
  autorizacao: string | null;
  parcelas: number;
  estornado: boolean;
};

export type RecebimentoParaConciliar = {
  id: string;
  fonte: "maquininha" | "pix" | "boleto" | "dinheiro";
  loja: string | null;
  forma: "credito" | "debito" | "pix" | "boleto" | "dinheiro" | "voucher" | "outro" | null;
  /** Quando a transação aconteceu (ISO). */
  quando: string;
  valor: number;
  autorizacao: string | null;
  parcelas: number | null;
  situacao: "aprovada" | "cancelada" | "estornada" | "contestada";
};

export type Par = { pagamento: string; recebimento: string; como: "autorizacao" | "valor_e_hora" };

export type ResultadoDaConciliacao = {
  pares: Par[];
  /** Anotado no balcão e sem nada no extrato: o dinheiro pode não ter entrado. */
  pagamentosSemPar: string[];
  /** No extrato e sem pedido no balcão: venda que não foi anotada (ou de outro canal). */
  recebimentosSemPar: string[];
  /** Mais de um candidato possível: uma pessoa decide. */
  duvidas: { pagamento: string; candidatos: string[] }[];
};

/** Quanto tempo entre anotar no balcão e a transação, para ainda casar por valor. Premissa. */
export const JANELA_MINUTOS = 180;
/** O Pix pode cair no extrato depois da anotação (ou antes, se a loja anotou depois). Premissa. */
export const JANELA_MINUTOS_PIX = 24 * 60;

const limpa = (s: string | null | undefined) => String(s ?? "").toUpperCase().replace(/[^0-9A-Z]/g, "");
const centavos = (v: number) => Math.round(v * 100);

/** A forma anotada combina com a forma do extrato? Link de pagamento cai como crédito ou Pix; "outro" combina com tudo. */
export function formaCombina(p: PagamentoParaConciliar["forma"], r: RecebimentoParaConciliar["forma"]): boolean {
  if (!r || p === "outro" || r === "outro") return true;
  if (p === "link") return r === "credito" || r === "pix";
  if (p === "credito") return r === "credito";
  if (p === "debito") return r === "debito" || r === "voucher";
  return p === r;
}

/**
 * O código de autorização do comprovante às vezes vem com zeros à esquerda
 * num lado só ("012345" no papel, "12345" no extrato). Compara sem eles.
 */
export function mesmoCodigo(a: string | null | undefined, b: string | null | undefined): boolean {
  const x = limpa(a).replace(/^0+/, "");
  const y = limpa(b).replace(/^0+/, "");
  return x.length >= 4 && x === y;
}

export function conciliar(pagamentos: PagamentoParaConciliar[], recebimentos: RecebimentoParaConciliar[]): ResultadoDaConciliacao {
  const pags = pagamentos.filter((p) => !p.estornado && p.forma !== "dinheiro");
  const recs = recebimentos.filter((r) => r.situacao === "aprovada" && r.fonte !== "dinheiro");
  const pares: Par[] = [];
  const pagUsado = new Set<string>();
  const recUsado = new Set<string>();

  // 1. Pelo código de autorização.
  for (const p of pags) {
    if (!p.autorizacao) continue;
    const r = recs.find((x) => !recUsado.has(x.id) && mesmoCodigo(p.autorizacao, x.autorizacao) && centavos(x.valor) === centavos(p.valor));
    if (r) {
      pares.push({ pagamento: p.id, recebimento: r.id, como: "autorizacao" });
      pagUsado.add(p.id);
      recUsado.add(r.id);
    }
  }

  // 2. Por valor, forma, loja e hora, só quando é único dos dois lados.
  const candidatos = (p: PagamentoParaConciliar) => {
    const janela = (p.forma === "pix" || p.forma === "link" ? JANELA_MINUTOS_PIX : JANELA_MINUTOS) * 60_000;
    const t = Date.parse(p.criadoEm);
    return recs.filter(
      (r) =>
        !recUsado.has(r.id) &&
        centavos(r.valor) === centavos(p.valor) &&
        formaCombina(p.forma, r.forma) &&
        (!r.loja || r.loja === p.loja) &&
        Math.abs(Date.parse(r.quando) - t) <= janela,
    );
  };
  const duvidas: ResultadoDaConciliacao["duvidas"] = [];
  const restantes = pags.filter((p) => !pagUsado.has(p.id));
  for (const p of restantes) {
    const c = candidatos(p);
    if (c.length === 1) {
      // O recebimento também precisa ter um só pagamento possível.
      const rivais = restantes.filter((q) => q.id !== p.id && !pagUsado.has(q.id) && candidatos(q).some((x) => x.id === c[0].id));
      if (!rivais.length) {
        pares.push({ pagamento: p.id, recebimento: c[0].id, como: "valor_e_hora" });
        pagUsado.add(p.id);
        recUsado.add(c[0].id);
        continue;
      }
    }
    if (c.length) duvidas.push({ pagamento: p.id, candidatos: c.map((x) => x.id) });
  }

  const emDuvida = new Set(duvidas.map((d) => d.pagamento));
  return {
    pares,
    pagamentosSemPar: pags.filter((p) => !pagUsado.has(p.id) && !emDuvida.has(p.id)).map((p) => p.id),
    recebimentosSemPar: recs.filter((r) => !recUsado.has(r.id) && !duvidas.some((d) => d.candidatos.includes(r.id))).map((r) => r.id),
    duvidas,
  };
}

export type FechamentoDoCaixa = { anotado: number; contado: number; diferenca: number; tom: "bom" | "atencao" | "ruim" };

/** Diferença tolerada no caixa do dia, em reais (troco, moeda). Premissa. */
export const FOLGA_DO_CAIXA = 5;

/** O caixa em dinheiro do dia: o que o painel diz que entrou contra o que foi contado. */
export function fecharCaixa(pagamentosDoDia: Pick<PagamentoParaConciliar, "forma" | "valor" | "estornado">[], contado: number): FechamentoDoCaixa {
  const anotado = pagamentosDoDia.filter((p) => p.forma === "dinheiro" && !p.estornado).reduce((s, p) => s + centavos(p.valor), 0) / 100;
  const diferenca = Math.round((contado - anotado) * 100) / 100;
  const tom = Math.abs(diferenca) <= FOLGA_DO_CAIXA ? "bom" : diferenca < 0 ? "ruim" : "atencao";
  return { anotado, contado, diferenca, tom };
}
