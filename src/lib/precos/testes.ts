/**
 * O antes e depois de preço e a proposta de teste (cartão 112). Conta pura,
 * sem banco e sem `server-only`: serve à Margem, ao conector e ao teste
 * (`npm run verificar:elasticidade`).
 *
 * DUAS RÉGUAS, porque o retrato diário só começou em 30/11/2026:
 *   - por MÊS, com o preço PAGO nos pedidos (o mediano por peça) e a conversão
 *     do GA4 (peças pagas ÷ visualizações do produto). Vale para o passado;
 *   - por DIA, com o preço do retrato (`precos_do_dia`), que acha a data
 *     exata da troca e compara os 14 dias antes com os dias depois. É a régua
 *     do teste de 14 dias.
 *
 * O antes e depois NÃO separa o efeito da campanha, do anúncio e da época do
 * ano: a tela diz isso. A proposta de teste é premissa nossa, escrita em
 * `REGRAS_DO_TESTE`, e nunca muda preço sozinha: quem muda é uma pessoa, pelo
 * "Editar na loja".
 */

export type MesDeVenda = {
  mes: string; // AAAA-MM
  pecas: number;
  receita: number;
  pedidos: number;
  precoMediano: number | null;
  praticadoMedio: number | null;
  diasComRetrato: number;
  visualizacoes: number | null;
};

export const REGRAS_DO_TESTE = {
  /** De quanto é o passo do teste, para cima ou para baixo. */
  passo: 0.05,
  /** Quantos dias o preço novo fica antes de medir. */
  dias: 14,
  /** A troca de preço que conta como mudança, de um mês para o outro. */
  mudancaMinima: 0.05,
  /** Peças por mês para o mês entrar na comparação. */
  pecasMinimas: 3,
  /** Visualizações por mês para a conversão valer. */
  visualizacoesMinimas: 30,
  /** Dias com retrato no mês para o praticado do retrato valer no lugar do pago. */
  diasDeRetrato: 20,
  /** Queda de conversão (ou de venda, sem conversão) depois de subir que pede voltar. */
  quedaQuePedeVoltar: 0.2,
  /** Margem acima da ideal, em pontos, que conta como "caro" (a mesma faixa do veredito). */
  folgaDoCaro: 0.08,
  /** Subida até a mínima maior que isso vira degraus: o teste começa pelo primeiro passo. */
  saltoMaximo: 0.15,
} as const;

const emReais = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

/** Os dias que contam no mês: o mês inteiro, ou até hoje no mês corrente. */
export function diasDoMes(mes: string, hoje: string): number {
  const [a, m] = mes.split("-").map(Number);
  const total = new Date(Date.UTC(a, m, 0)).getUTCDate();
  return hoje.slice(0, 7) === mes ? Math.max(1, Math.min(total, Number(hoje.slice(8, 10)))) : total;
}

export const precoDoMes = (m: MesDeVenda): number | null =>
  m.praticadoMedio !== null && m.diasComRetrato >= REGRAS_DO_TESTE.diasDeRetrato ? m.praticadoMedio : m.precoMediano;

export const conversaoDoMes = (m: MesDeVenda): number | null =>
  m.visualizacoes !== null && m.visualizacoes >= REGRAS_DO_TESTE.visualizacoesMinimas ? m.pecas / m.visualizacoes : null;

const variacao = (antes: number | null, depois: number | null) => (antes !== null && depois !== null && antes > 0 ? depois / antes - 1 : null);

export type MudancaDePreco = {
  de: string;
  para: string;
  precoAntes: number;
  precoDepois: number;
  variacaoPreco: number;
  pecasPorDiaAntes: number;
  pecasPorDiaDepois: number;
  variacaoVenda: number | null;
  conversaoAntes: number | null;
  conversaoDepois: number | null;
  variacaoConversao: number | null;
};

/**
 * A troca de preço mais recente entre dois meses seguidos, os dois com venda
 * bastante: o preço do mês mudou 5% ou mais. Nula quando não houve troca que
 * dê para medir.
 */
export function ultimaMudancaPorMes(meses: MesDeVenda[], hoje: string): MudancaDePreco | null {
  const ord = [...meses].sort((a, b) => a.mes.localeCompare(b.mes));
  for (let i = ord.length - 1; i > 0; i--) {
    const a = ord[i - 1];
    const b = ord[i];
    const [ay, am] = a.mes.split("-").map(Number);
    const seguido = (am === 12 ? `${ay + 1}-01` : `${ay}-${String(am + 1).padStart(2, "0")}`) === b.mes;
    if (!seguido || a.pecas < REGRAS_DO_TESTE.pecasMinimas || b.pecas < REGRAS_DO_TESTE.pecasMinimas) continue;
    const pa = precoDoMes(a);
    const pb = precoDoMes(b);
    const vp = variacao(pa, pb);
    if (vp === null || Math.abs(vp) < REGRAS_DO_TESTE.mudancaMinima) continue;
    const da = a.pecas / diasDoMes(a.mes, hoje);
    const db = b.pecas / diasDoMes(b.mes, hoje);
    const ca = conversaoDoMes(a);
    const cb = conversaoDoMes(b);
    return {
      de: a.mes,
      para: b.mes,
      precoAntes: pa!,
      precoDepois: pb!,
      variacaoPreco: vp,
      pecasPorDiaAntes: da,
      pecasPorDiaDepois: db,
      variacaoVenda: variacao(da, db),
      conversaoAntes: ca,
      conversaoDepois: cb,
      variacaoConversao: variacao(ca, cb),
    };
  }
  return null;
}

export type DiaDoRetrato = { dia: string; pecas: number; praticado: number | null };

export type TrocaNoRetrato = {
  dia: string;
  precoAntes: number;
  precoDepois: number;
  variacaoPreco: number;
  diasAntes: number;
  diasDepois: number;
  pecasPorDiaAntes: number;
  pecasPorDiaDepois: number;
  variacaoVenda: number | null;
  /** Já passaram os 14 dias do teste. */
  completa: boolean;
};

/**
 * A troca de preço mais recente no retrato diário (o praticado mudou de um
 * dia para o outro), com as peças por dia nos 14 dias antes e nos dias depois
 * (até 14). Nula sem troca, ou sem retrato antes da troca.
 */
export function ultimaTrocaNoRetrato(dias: DiaDoRetrato[], hoje: string): TrocaNoRetrato | null {
  const ord = [...dias].sort((a, b) => a.dia.localeCompare(b.dia));
  const comPreco = ord.filter((d) => d.praticado !== null);
  for (let i = comPreco.length - 1; i > 0; i--) {
    const antes = comPreco[i - 1];
    const depois = comPreco[i];
    if (Math.round((antes.praticado as number) * 100) === Math.round((depois.praticado as number) * 100)) continue;
    const troca = depois.dia;
    const ms = (d: string) => Date.parse(`${d}T12:00:00Z`);
    const dia = 86_400_000;
    const inicioAntes = ms(troca) - REGRAS_DO_TESTE.dias * dia;
    const fimDepois = Math.min(ms(troca) + (REGRAS_DO_TESTE.dias - 1) * dia, ms(hoje));
    const pecasEntre = (de: number, ate: number) => ord.filter((d) => ms(d.dia) >= de && ms(d.dia) <= ate).reduce((s, d) => s + d.pecas, 0);
    const diasAntes = REGRAS_DO_TESTE.dias;
    const diasDepois = Math.max(1, Math.round((fimDepois - ms(troca)) / dia) + 1);
    const pa = pecasEntre(inicioAntes, ms(troca) - dia) / diasAntes;
    const pd = pecasEntre(ms(troca), fimDepois) / diasDepois;
    return {
      dia: troca,
      precoAntes: antes.praticado as number,
      precoDepois: depois.praticado as number,
      variacaoPreco: (depois.praticado as number) / (antes.praticado as number) - 1,
      diasAntes,
      diasDepois,
      pecasPorDiaAntes: pa,
      pecasPorDiaDepois: pd,
      variacaoVenda: variacao(pa, pd),
      completa: diasDepois >= REGRAS_DO_TESTE.dias,
    };
  }
  return null;
}

export type TipoDeProposta = "lancar_custo" | "subir_ate_minima" | "voltar" | "baixar" | "subir";

export type Proposta = {
  tipo: TipoDeProposta;
  /** O preço alvo SEM arredondar (quem mostra arredonda em ,90). Nulo quando não há preço a propor. */
  alvo: number | null;
  porque: string;
};

/**
 * O teste que vale a pena para um produto, nesta ordem: sem custo não se testa
 * (não dá para saber se o preço novo paga a peça); abaixo da mínima, subir até
 * ela (em degraus de 5% quando a subida passa de 15%); subiu e a conversão caiu
 * mais de 20%, testar voltar; caro (8 pontos acima da ideal), testar baixar 5%;
 * no resto, testar subir 5% e medir.
 */
export function propostaDeTeste(e: {
  precoHoje: number | null;
  custo: number | null;
  /** Margem depois do anúncio no preço praticado. */
  margem: number | null;
  minima: number | null;
  ideal: number | null;
  /** O preço que dá a margem mínima, calculado por quem chama. */
  precoDaMinima: number | null;
  mudanca: MudancaDePreco | null;
}): Proposta {
  if (e.custo === null || e.margem === null || e.precoHoje === null) {
    return { tipo: "lancar_custo", alvo: null, porque: "Sem custo não dá para saber se o preço novo paga a peça. Lance o custo antes de testar." };
  }
  if (e.minima !== null && e.margem < e.minima && e.precoDaMinima !== null) {
    const salto = e.precoDaMinima / e.precoHoje - 1;
    if (salto > REGRAS_DO_TESTE.saltoMaximo) {
      return {
        tipo: "subir_ate_minima",
        alvo: e.precoHoje * (1 + REGRAS_DO_TESTE.passo),
        porque: `A margem de hoje está abaixo da mínima, que pede ${emReais(e.precoDaMinima)} (${Math.round(salto * 100)}% a mais). Subir tudo de uma vez derruba a venda sem medir: comece com 5% por 14 dias e siga em degraus.`,
      };
    }
    return { tipo: "subir_ate_minima", alvo: e.precoDaMinima, porque: "A margem de hoje está abaixo da mínima: subir até ela, e medir 14 dias." };
  }
  const m = e.mudanca;
  if (m && m.variacaoPreco >= REGRAS_DO_TESTE.mudancaMinima) {
    const queda = m.variacaoConversao ?? m.variacaoVenda;
    if (queda !== null && queda <= -REGRAS_DO_TESTE.quedaQuePedeVoltar) {
      return {
        tipo: "voltar",
        alvo: Math.max(m.precoAntes, e.precoHoje * (1 - REGRAS_DO_TESTE.passo)),
        porque: `O preço subiu ${Math.round(m.variacaoPreco * 100)}% e a ${m.variacaoConversao !== null ? "conversão" : "venda por dia"} caiu ${Math.round(-queda * 100)}%: testar voltar perto do preço de antes.`,
      };
    }
  }
  const alvoIdeal = e.ideal ?? e.minima;
  if (alvoIdeal !== null && e.margem >= alvoIdeal + REGRAS_DO_TESTE.folgaDoCaro) {
    return { tipo: "baixar", alvo: e.precoHoje * (1 - REGRAS_DO_TESTE.passo), porque: "A margem passa da ideal com folga: testar baixar 5% e ver se a venda cresce mais do que o preço caiu." };
  }
  return { tipo: "subir", alvo: e.precoHoje * (1 + REGRAS_DO_TESTE.passo), porque: "A margem está entre a mínima e a ideal: testar subir 5% e ver se a conversão aguenta." };
}

/**
 * O teste deu certo? Com o que sobra por peça (a margem em reais depois do
 * anúncio, em cada preço), a régua é o que sobra por dia; sem custo, a receita
 * por dia (preço x peças). Subir e perder menos peças do que ganhou é bom;
 * baixar só vale se a venda cresceu mais do que a sobra caiu. Nulo enquanto
 * os 14 dias não passaram.
 */
export function resultadoDaTroca(
  t: TrocaNoRetrato,
  sobraPorPeca?: { antes: number; depois: number } | null,
): { regua: "sobra" | "receita"; antes: number; depois: number; variacao: number | null; veredito: "melhor" | "pior" | "igual" } | null {
  if (!t.completa) return null;
  const regua = sobraPorPeca ? "sobra" : "receita";
  const antes = t.pecasPorDiaAntes * (sobraPorPeca ? sobraPorPeca.antes : t.precoAntes);
  const depois = t.pecasPorDiaDepois * (sobraPorPeca ? sobraPorPeca.depois : t.precoDepois);
  const v = antes > 0 ? depois / antes - 1 : null;
  return { regua, antes, depois, variacao: v, veredito: v === null ? (depois > antes ? "melhor" : "igual") : v > 0.05 ? "melhor" : v < -0.05 ? "pior" : "igual" };
}
