/**
 * A conta de custo e margem, igual à da planilha do dono.
 *
 *   custo        = custo fixo do produto, se houver
 *                = gramas gravadas x preço do grama + resto  (peso do Carlos, família)
 *                = pelas REGRAS, lendo o nome do produto:   (o resto do catálogo, cartão 82)
 *                  largura x gramas por mm x fator do modelo x peças x preço do grama
 *                  + pedras + folga sobre o estimado + brinde + caixinha
 *   líquido      = preço x (1 - taxa - imposto)
 *   margem (R$)  = líquido - tarifa fixa - custo - frete - embalagem
 *   margem (%)   = margem / preço
 *   desconto máx = 1 - (custo + frete + embalagem + tarifa fixa) / (preço cheio x (1 - taxa - imposto - margem mínima))
 *
 * A taxa é a efetiva do gateway (`taxaEfetiva`): a soma das partes do cartão
 * (taxa, mais a antecipação paga), do Pix e da proporção entre os dois. A
 * tarifa fixa por venda (R$ 0,99 da Appmax) sai em reais, não em %.
 *
 * E o limite de anúncio, que é a mesma margem vista pelo lado de quem compra
 * mídia: quanto a venda aguenta pagar de anúncio.
 *   CPA de empate = margem (R$) no preço de venda: pagou isso, lucro zero
 *   CPA máximo    = CPA de empate - margem mínima x preço: pagou isso, sobra a mínima
 *   ROAS mínimo   = preço / CPA máximo: o retorno sobre o anúncio que mantém a mínima
 *
 * Parâmetro vazio conta como zero, como o N() da planilha: dá para ver margem
 * antes de saber o imposto, e ela só melhora de precisão.
 *
 * Função pura, sem `server-only` e sem atalho `@/`: roda no servidor, no
 * navegador e no teste `npm run verificar:margem`.
 */

export const MATERIAIS = ["ouro_18k", "ouro_10k", "prata_com_ouro", "prata_950"] as const;
export type Material = (typeof MATERIAIS)[number];

export const ROTULO_DO_MATERIAL: Record<Material, string> = {
  ouro_18k: "Ouro 18k",
  ouro_10k: "Ouro 10k",
  prata_com_ouro: "Prata com ouro",
  prata_950: "Prata 950",
};

/**
 * As partes da taxa do gateway, em frações (0,0349 = 3,49%). Tudo vazio = o
 * painel usa a `taxa` única de antes.
 */
export type TaxasDoGateway = {
  /** Taxa do cartão de crédito sobre a venda. */
  cartao: number | null;
  /** Taxa do Pix sobre a venda. */
  pix: number | null;
  /** Taxa de antecipação por mês (2,49% = 0,0249), proporcional aos dias. */
  antecipacaoAoMes: number | null;
  /** Que fração das vendas no cartão é antecipada (0 a 1). */
  fracaoAntecipada: number | null;
  /** Prazo médio, em meses, que a antecipação adianta o dinheiro. */
  prazoMeses: number | null;
  /** Que fração das vendas é no cartão (o resto é Pix). Vazio: tudo cartão. */
  proporcaoCartao: number | null;
};

export const GATEWAY_VAZIO: TaxasDoGateway = {
  cartao: null,
  pix: null,
  antecipacaoAoMes: null,
  fracaoAntecipada: null,
  prazoMeses: null,
  proporcaoCartao: null,
};

export type Parametros = {
  cotacao18k: number | null;
  cotacao10k: number | null;
  /** Preço médio do grama da prata 950 que a JK paga. */
  cotacaoPrata: number | null;
  /** Gramas de prata por milímetro de largura, numa peça (uma aliança). Média, não aro a aro. */
  prataGramasPorMm: number | null;
  /** Resto da peça de prata, por produto: o que não é prata, fora o brinde e a caixinha (que estão nas regras). */
  prataResto: number | null;
  /** As regras do custo das peças (cartão 82). Ausente: tudo vazio. */
  regras?: RegrasDeCusto;
  /**
   * Fração: 0,05 = 5%. É a taxa que a conta usa: sai das partes do gateway
   * quando alguma está preenchida, senão é a taxa única gravada antes.
   */
  taxa: number | null;
  /** As partes do gateway, como estão gravadas (para a tela). */
  gateway?: TaxasDoGateway;
  /** Tarifa fixa por venda, em reais (gateway e antifraude). */
  tarifaFixa?: number | null;
  imposto: number | null;
  /** Frete médio que a JK paga por pedido, em reais, já diluindo o frete grátis. */
  frete: number | null;
  embalagem: number | null;
  /**
   * A parte do preço que vai para anúncio, em fração (0,23 = 23%). Não se grava:
   * sai do gasto de anúncio dos últimos 30 dias dividido pelo faturamento pago
   * (`parametrosComMedias`). Ausente ou nula: a conta segue sem anúncio.
   */
  anuncio?: number | null;
  /**
   * A META de anúncio, em fração do faturamento (cartão 94). Gravada pela
   * diretoria. Quando existe, `parametrosComMedias` usa ela como `anuncio` (a
   * conta do preço não pode depender de um mês ruim de anúncio).
   */
  anuncioMeta?: number | null;
  /** O anúncio real dos últimos 30 dias, só para a tela comparar com a meta. Nunca gravado. */
  anuncioMedido?: number | null;
  /**
   * A MENOR MARGEM que a diretoria aceita numa venda, em fração. É sempre a
   * margem DEPOIS do anúncio (ver `margemDepoisDoAnuncio`): o que sobra para
   * pagar o custo fixo e virar lucro. Vale igual na Margem, no desconto máximo
   * das campanhas, no limite de anúncio e no CPA ideal.
   */
  margemMinima: number | null;
  /**
   * A margem que a JK quer em cada produto (o alvo do veredito de preço e do
   * preço ideal), também depois do anúncio. Separada da mínima: a mínima é o
   * piso, a ideal é onde se quer chegar (cartão 90). Vazia: a sugestão do catálogo.
   */
  margemIdeal?: number | null;
  /**
   * Custo de FÁBRICA por peça, em reais (cartão 93): o custo mensal do setor
   * fábrica dividido pelas peças produzidas por todas as lojas. Não se grava:
   * sai de `custoDeFabrica` (lib/custos/fabrica.ts). Entra no custo de todo
   * produto de metal, vezes as peças dele. Ausente: a conta segue sem fábrica.
   */
  fabricaPorPeca?: number | null;
};

export type Familia = {
  codigo: string;
  material: Material;
  tipo: string;
  largura: string;
  perfil: string;
  gramas: number | null;
  arosReferencia: string | null;
  resto: number | null;
};

/** A linha de `produto_custos`. Sem linha = produto de custo fixo ainda sem custo. */
export type CustoGravado = {
  material: Material | null;
  familia: string | null;
  gramas: number | null;
  resto: number | null;
  custoFixo: number | null;
};

export type Custo =
  | { valor: number; detalhe: string; falta: null; origem?: OrigemDoCusto; /** Só o metal (gramas x preço do grama), para o preço do ouro pelo grama (cartão 134). */ metal?: number }
  | { valor: null; detalhe: null; falta: string; motivo?: MotivoDaFalta };

export type Margem = {
  custo: number;
  /** Na base do preço CHEIO, ANTES do anúncio (é o que o limite de anúncio usa). */
  reais: number;
  fracao: number;
  /** Na base do preço cheio, DEPOIS do anúncio médio: a margem que a tela chama de margem. */
  depois: { reais: number; fracao: number };
  /** Depois do anúncio, no preço de hoje, quando há promoção. */
  depoisHoje: { reais: number; fracao: number } | null;
  descontoMaximo: number;
  abaixoDoMinimo: boolean;
  /** Promoção valendo hoje: o desconto dela e a margem que sobra. */
  descontoHoje: number | null;
  fracaoHoje: number | null;
  /** A promoção de hoje passa do desconto máximo. */
  hojePassa: boolean;
  /** Quanto a venda aguenta de anúncio, no preço de HOJE (com a promoção, se houver). */
  anuncio: LimiteDeAnuncio;
  /**
   * Cartão 103: a margem depois do anúncio no preço PRATICADO (o da promoção
   * quando há; sem promoção, o cheio). É a que toda tela mostra primeiro, com
   * a do cheio ao lado, para "abaixo da mínima" sair igual em toda parte.
   */
  praticado: { preco: number; reais: number; fracao: number };
  abaixoNoPraticado: boolean;
};

export type LimiteDeAnuncio = {
  /** O preço em que a conta foi feita. */
  preco: number;
  /** O máximo por venda que ainda deixa a margem mínima. Zero ou negativo: não aguenta anúncio. */
  cpaMaximo: number;
  /** O máximo por venda para empatar (lucro zero). */
  cpaEmpate: number;
  /** Retorno mínimo sobre o anúncio para manter a margem mínima (5 = R$ 5 vendidos por R$ 1 de anúncio). */
  roasMinimo: number | null;
  /** Retorno mínimo para não ter prejuízo. */
  roasEmpate: number | null;
};

const n = (v: number | null | undefined) => (typeof v === "number" && Number.isFinite(v) ? v : 0);

export const reais = (v: number) =>
  v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

export const porcento = (f: number, casas = 1) =>
  `${(f * 100).toLocaleString("pt-BR", { minimumFractionDigits: casas, maximumFractionDigits: casas })}%`;

const gramasTexto = (g: number) => `${g.toLocaleString("pt-BR", { maximumFractionDigits: 3 })} g`;

/**
 * A taxa efetiva do gateway, como fração do preço. Nula quando nenhuma parte
 * foi preenchida (aí vale a taxa única).
 *   cartão efetivo = taxa do cartão + fração antecipada x taxa ao mês x prazo
 *   taxa           = proporção no cartão x cartão efetivo + (1 - proporção) x Pix
 */
export function taxaEfetiva(t: TaxasDoGateway | null | undefined): number | null {
  if (!t || (t.cartao === null && t.pix === null)) return null;
  const cartao = n(t.cartao) + n(t.fracaoAntecipada) * n(t.antecipacaoAoMes) * n(t.prazoMeses);
  const noCartao = t.proporcaoCartao ?? (t.cartao !== null ? 1 : 0);
  return noCartao * cartao + (1 - noCartao) * n(t.pix);
}

/**
 * A antecipação, em fração do preço: a parte das vendas no cartão que se
 * antecipa, vezes a taxa ao mês, vezes o prazo. Zero quando falta alguma parte.
 * É a única parte da taxa que a API da Appmax não devolve por pedido.
 */
export function antecipacaoDoGateway(t: TaxasDoGateway | null | undefined): number {
  if (!t) return 0;
  const noCartao = t.proporcaoCartao ?? (t.cartao !== null ? 1 : 0);
  return noCartao * n(t.fracaoAntecipada) * n(t.antecipacaoAoMes) * n(t.prazoMeses);
}

/**
 * Cartão 103: com pelo menos tantas vendas lidas na Appmax em 30 dias, a taxa
 * que a conta usa é a MEDIDA (que já inclui a tarifa fixa) mais a antecipação.
 * Abaixo disso, a taxa gravada na Margem. PREMISSA.
 */
export const VENDAS_PARA_A_TAXA_MEDIDA = 20;

export function cotacaoDo(material: Material, p: Parametros): number | null {
  if (material === "prata_950") return p.cotacaoPrata;
  return material === "ouro_10k" ? p.cotacao10k : p.cotacao18k;
}

/** A largura escrita no nome ("Prata 950 3,5mm" dá 3,5). Sem "mm" no nome, nulo. */
export function larguraDoNome(nome: string): number | null {
  const m = nome.toLowerCase().match(/(\d+(?:[.,]\d+)?)\s*mm/);
  if (!m) return null;
  const v = Number(m[1].replace(",", "."));
  return Number.isFinite(v) && v > 0 && v <= 20 ? v : null;
}

/** Par de alianças tem duas peças; o resto, uma. A mesma leitura de `chaveDaFamilia`. */
export function pecasDoNome(nome: string): 1 | 2 {
  const t = ` ${nome.toLowerCase()}`;
  return t.includes(" par ") || t.includes("alianças") || t.includes("aliancas") ? 2 : 1;
}

const mmTexto = (v: number) => `${v.toLocaleString("pt-BR", { maximumFractionDigits: 2 })} mm`;
const numTexto = (v: number, casas = 4) => v.toLocaleString("pt-BR", { maximumFractionDigits: casas });
const centavos = (v: number) => Math.round(v * 100) / 100;

// ------------------------------------------------------------------ regras de custo (cartão 82)

/**
 * O custo das peças por REGRAS, para o catálogo inteiro ter custo sem ninguém
 * preencher produto por produto. O painel lê o nome do produto (largura, par ou
 * peça, aliança ou anel, modelo, pedras, brinde) e calcula:
 *
 *   metal   = largura x gramas por mm (do material e do tipo) x fator do modelo x peças x preço do grama
 *   pedras  = pedras da meia volta ou da volta completa x custo da pedra (numa peça só do par)
 *   folga   = % sobre o que é ESTIMADO (metal pelas regras e pedras), nunca sobre o peso gravado
 *   brinde  = anel solitário que vem junto ("+ Anel Solitário ...")
 *   caixinha= uma por produto de aliança
 *
 * Peso gravado no produto (planilha do Carlos) e custo fixo vencem as regras.
 * Regra vazia NÃO vira zero escondido: falta o número, o produto fica sem custo
 * e diz o que falta; parte pequena vazia (pedras, brinde) sai no detalhe.
 */

export const TIPOS_DE_PECA = ["alianca", "anel"] as const;
export type TipoDePeca = (typeof TIPOS_DE_PECA)[number];

/** Os modelos que mudam o peso. "Reta" é a base: fator 1, sempre. */
export const MODELOS = ["anatomica", "chanfrada", "abaulada", "fio_de_ouro", "torcida"] as const;
export type Modelo = (typeof MODELOS)[number] | "reta";

export const ROTULO_DO_MODELO: Record<Modelo, string> = {
  reta: "Reta",
  torcida: "Torcida",
  anatomica: "Anatômica",
  chanfrada: "Chanfrada",
  abaulada: "Abaulada",
  fio_de_ouro: "Com fio de ouro",
};

/** Os tamanhos de zircônia que a JK compra, em mm. */
export const TAMANHOS_DE_PEDRA = ["1,00", "1,25", "1,50"] as const;
export type TamanhoDePedra = (typeof TAMANHOS_DE_PEDRA)[number];

/** Os materiais que as gramas por mm atendem (prata com ouro não: a parte de ouro não sai da largura). */
export const MATERIAIS_POR_MM = ["prata_950", "ouro_18k", "ouro_10k"] as const;
export type MaterialPorMm = (typeof MATERIAIS_POR_MM)[number];

export type RegrasDeCusto = {
  /** Gramas por milímetro de largura, numa peça (uma aliança, um anel). */
  gramasPorMm: Record<MaterialPorMm, Record<TipoDePeca, number | null>>;
  /** Quanto o modelo pesa em relação à reta (1,33 = 33% mais). Vazio: conta como reta. */
  fatorDoModelo: Record<(typeof MODELOS)[number], number | null>;
  /** Custo de UMA pedra de zircônia, por tamanho. */
  custoDaPedra: Record<TamanhoDePedra, number | null>;
  pedrasMeiaVolta: number | null;
  pedrasVoltaCompleta: number | null;
  /** O anel solitário que vai junto ("+ Anel Solitário Brinde"), preço da unidade. */
  brinde: number | null;
  /**
   * O solitário COM NOME ("+ Anel Solitário Roma", Diamond, Forever, Maldivas,
   * Queen...) custa mais que o de brinde (cartão 95). Ele é calculado como uma
   * peça de prata fina: largura (normalmente 2 mm) x gramas por mm do anel (ou da
   * aliança) x preço do grama, mais a pedra central, mais a fábrica de uma peça.
   * Sem a largura, o solitário com nome conta como brinde, com aviso.
   */
  solitarioLarguraMm: number | null;
  /** Custo da pedra central do solitário com nome (zircônia maior que as da meia volta). */
  solitarioPedra: number | null;
  /**
   * O custo de fábrica do anel solitário PELO NOME (cartão 130): quanto a fábrica cobra por um anel
   * inteiro, como o dono passou (Forever 35, Roma 25...). Chave sem acento e minúscula. Quando o
   * nome está aqui, vale este valor no lugar da conta de prata, pedra e fábrica, tanto no anel que
   * acompanha o par quanto no solitário de prata vendido sozinho.
   */
  solitarioPorNome: Record<string, number>;
  /**
   * Cartão 135: a mão de obra de cravar UMA pedra. A pedra em si custa centavos; o que encarece é cravar.
   * A fábrica não tem esse custo separado, então o valor saiu do próprio catálogo (pares de prata da
   * mesma largura com e sem pedra: cerca de R$ 3 a mais no preço por pedra, metade disso de custo).
   * Pequena é até 1,5 mm; grande, 2 mm ou mais.
   */
  cravacaoPequena: number | null;
  cravacaoGrande: number | null;
  /** Gravação que faz parte do MODELO (desenho gravado na peça), por PEÇA que tem essa gravação, não por posição: laser e manual. */
  gravacaoLaser: number | null;
  gravacaoManual: number | null;
  /** A caixinha das alianças, uma por produto de aliança. */
  caixinha: number | null;
  /**
   * A caixinha que o cliente escolhe no lugar da padrão (vermelha, coração,
   * madeira, couro...), custo de uma (cartão 102). Vazia: conta a padrão, com aviso.
   */
  caixinhaEspecial: number | null;
  /**
   * O brinde que vai DE GRAÇA no pedido, como item de R$ 0 (o brinco de semijoia
   * infantil que sai em quase todo pedido). Custo de uma peça. Vazio: o item
   * conta zero na conta da venda, com aviso (cartão 97).
   */
  brindeGratis: number | null;
  /** Folga sobre o custo estimado, em fração (0,05 = 5%). */
  folga: number | null;
  /**
   * A margem fixa da fábrica no OURO (cartão 134): a peça de ouro se vende pelo peso, a um preço
   * do grama que é o custo do material dividido por (1 menos esta margem). 10k a 63% e 18k a 70%
   * deram os R$ 1.350 e R$ 1.750 do grama. Com ela, o preço ideal e o selo das peças de ouro saem
   * do peso, e não da margem ideal da loja. Vazia: o ouro segue a régua de todos.
   */
  margemDoOuro: Record<"ouro_10k" | "ouro_18k", number | null>;
};

const doTipo = (): Record<TipoDePeca, number | null> => ({ alianca: null, anel: null });

export const REGRAS_VAZIAS: RegrasDeCusto = {
  gramasPorMm: { prata_950: doTipo(), ouro_18k: doTipo(), ouro_10k: doTipo() },
  fatorDoModelo: { anatomica: null, chanfrada: null, abaulada: null, fio_de_ouro: null, torcida: null },
  custoDaPedra: { "1,00": null, "1,25": null, "1,50": null },
  pedrasMeiaVolta: null,
  pedrasVoltaCompleta: null,
  brinde: null,
  solitarioLarguraMm: null,
  solitarioPedra: null,
  solitarioPorNome: {},
  cravacaoPequena: null,
  cravacaoGrande: null,
  gravacaoLaser: null,
  gravacaoManual: null,
  caixinha: null,
  caixinhaEspecial: null,
  brindeGratis: null,
  folga: null,
  margemDoOuro: { ouro_10k: null, ouro_18k: null },
};

/**
 * Lê as regras do jeito que vierem (do banco ou do formulário) e devolve só o
 * que é número válido. O que não reconhece fica vazio, nunca vira zero.
 */
export function lerRegras(cru: unknown): RegrasDeCusto {
  const o = (v: unknown): Record<string, unknown> => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
  const num = (v: unknown, max = Infinity): number | null =>
    typeof v === "number" && Number.isFinite(v) && v >= 0 && v <= max ? v : null;
  const r = o(cru);
  const g = o(r.gramasPorMm);
  const f = o(r.fatorDoModelo);
  const p = o(r.custoDaPedra);
  const folga = num(r.folga, 0.99);
  return {
    gramasPorMm: Object.fromEntries(
      MATERIAIS_POR_MM.map((m) => [m, Object.fromEntries(TIPOS_DE_PECA.map((t) => [t, num(o(g[m])[t], 50) || null]))]),
    ) as RegrasDeCusto["gramasPorMm"],
    fatorDoModelo: Object.fromEntries(MODELOS.map((m) => [m, num(f[m], 10) || null])) as RegrasDeCusto["fatorDoModelo"],
    custoDaPedra: Object.fromEntries(TAMANHOS_DE_PEDRA.map((t) => [t, num(p[t], 10000)])) as RegrasDeCusto["custoDaPedra"],
    pedrasMeiaVolta: num(r.pedrasMeiaVolta, 1000),
    pedrasVoltaCompleta: num(r.pedrasVoltaCompleta, 1000),
    brinde: num(r.brinde, 100000),
    solitarioLarguraMm: num(r.solitarioLarguraMm, 20) || null,
    solitarioPedra: num(r.solitarioPedra, 10000),
    solitarioPorNome: Object.fromEntries(
      Object.entries(o(r.solitarioPorNome))
        .map(([k, v]) => [chaveDoSolitario(k), num(v, 100000)] as const)
        .filter((x): x is readonly [string, number] => Boolean(x[0]) && x[1] !== null),
    ),
    cravacaoPequena: num(r.cravacaoPequena, 1000),
    cravacaoGrande: num(r.cravacaoGrande, 1000),
    gravacaoLaser: num(r.gravacaoLaser, 10000),
    gravacaoManual: num(r.gravacaoManual, 10000),
    caixinha: num(r.caixinha, 100000),
    caixinhaEspecial: num(r.caixinhaEspecial, 100000),
    brindeGratis: num(r.brindeGratis, 100000),
    folga,
    margemDoOuro: { ouro_10k: num(o(r.margemDoOuro).ouro_10k, 0.95) || null, ouro_18k: num(o(r.margemDoOuro).ouro_18k, 0.95) || null },
  };
}

/** A chave da tabela do solitário: o nome sem acento, minúsculo, só letras ("Mônaco" vira "monaco"). */
export function chaveDoSolitario(nome: string): string {
  return nome.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z]/g, "").slice(0, 30);
}

/** O solitário da tabela que aparece no texto (como palavra), com o valor; o primeiro que casar. */
export function solitarioDaTabela(texto: string, r: RegrasDeCusto): { nome: string; valor: number } | null {
  const t = ` ${texto.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z]+/g, " ")} `;
  for (const [nome, valor] of Object.entries(r.solitarioPorNome)) if (t.includes(` ${nome} `)) return { nome, valor };
  return null;
}

/** O que o NOME do produto diz, para a conta das regras. Função pura, com teste. */
export type LeituraDoNome = {
  material: Material | null;
  semijoia: boolean;
  tipo: TipoDePeca | null;
  largura: number | null;
  pecas: 1 | 2;
  modelo: Modelo;
  /** O modelo veio escrito no nome (sem ele, conta como reta e o detalhe não comenta). */
  modeloNoNome: boolean;
  pedras: "meia_volta" | "volta_completa" | null;
  /** "+ Anel Solitário ...": o anel que vai junto do par. */
  comBrinde: boolean;
  /** Uma pedra só na aliança (lida da descrição: "uma pedra de zircônia"). */
  pedraUnica: boolean;
  /** A pedra única é a central de um anel solitário (cartão 103): custa a pedra do solitário, não a da meia volta. */
  pedraCentral: boolean;
  /** As pedras vieram da descrição da loja, e não do nome (cartão 96). */
  pedrasDaDescricao: boolean;
  /** O nome do solitário que vai junto ("roma", "diamond"); nulo quando é o de brinde ou não há. */
  solitarioNome: string | null;
  /** Quantos solitários vão junto ("+ 2 Anéis Solitário Forever" são dois). */
  solitarios: number;
  /** O anel que o cliente escolheu como opção do item, como veio ("Anel Semijoia Love"); nulo sem escolha (cartão 102). */
  anelEscolhido: string | null;
  /** O cliente escolheu "Não quero anel". */
  semAnel: boolean;
  /** A caixinha escolhida, quando não é a padrão ("Caixinha de Madeira"). */
  caixinhaEscolhida: string | null;
};

export function lerNome(nome: string): LeituraDoNome {
  const t = ` ${nome.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "")} `;
  const semijoia = /banhad|semijoia/.test(t);
  // O que vem depois do primeiro "+" é o que acompanha; o tipo e o modelo saem do que vem antes.
  const mais = t.indexOf("+");
  const antes = mais >= 0 ? t.slice(0, mais) : t;
  const depois = mais >= 0 ? t.slice(mais) : "";
  const tipo: TipoDePeca | null = /alianc/.test(antes) ? "alianca" : /\banel\b|\baneis\b/.test(antes) ? "anel" : null;
  const modelo: Modelo = /fio de ouro/.test(antes)
    ? "fio_de_ouro"
    : /torcid/.test(antes)
      ? "torcida"
    : /anat/.test(antes)
      ? "anatomica"
      : /chanfrad/.test(antes)
        ? "chanfrada"
        : /abaulad/.test(antes)
          ? "abaulada"
          : "reta";
  // Anel solitário com zircônia é UMA pedra, a central (cartão 103): "cravejado com zircônia" num solitário
  // não é meia volta. Só vira volta quando o nome diz a volta por extenso.
  const solitario = tipo === "anel" && /solitari/.test(antes);
  const voltaPorExtenso = /volta completa|volta inteira|eternity|meia volta|meia-volta/.test(antes);
  const pedraCentral = solitario && !voltaPorExtenso && /zirconia|cravejad|pedra/.test(antes);
  const pedras = pedraCentral
    ? null
    : /volta completa|volta inteira|eternity/.test(antes)
      ? "volta_completa"
      : /meia volta|meia-volta|cravejad|zirconia/.test(antes)
        ? "meia_volta"
        : null;
  return {
    material: materialPeloNome(nome),
    semijoia,
    tipo,
    largura: larguraDoNome(antes),
    pecas: pecasDoNome(nome),
    modelo,
    modeloNoNome: modelo !== "reta" || /\breta\b/.test(antes),
    pedras,
    comBrinde: /\banel\b|\baneis\b/.test(depois),
    pedraUnica: pedraCentral,
    pedraCentral,
    pedrasDaDescricao: false,
    ...solitarioDoNome(depois),
    anelEscolhido: null,
    semAnel: false,
    caixinhaEscolhida: null,
  };
}

/**
 * As opções que o cliente escolheu no item do pedido (cartão 102). A loja manda
 * tudo num texto só, uma escolha por linha separada por `<br />`:
 * "Escolha seu Anel: 4. Anel Forever", "Escolha seu Anel: 1. Não quero Anel",
 * "Escolha a sua caixinha: 7. Caixinha de Madeira". O número da opção sai.
 * Desde agosto, cerca de 95 pares levaram um solitário com nome por opção e
 * eram custeados como brinde; 9 pediram "Não quero anel" e o brinde contava.
 */
export type OpcoesDoItem = {
  /** "nenhum" (não quer anel), "brinde" (Ivy, semijoia, banhado) ou o nome do solitário ("forever"); nulo sem a escolha. */
  anel: "nenhum" | "brinde" | { nome: string } | null;
  /** O texto do anel escolhido, sem o número da opção. */
  anelTexto: string | null;
  /** O nome da caixinha quando não é a padrão; nulo na padrão ou sem a escolha. */
  caixinhaEspecial: string | null;
};

export function lerOpcoesDoItem(info: string | null | undefined): OpcoesDoItem {
  const vazio: OpcoesDoItem = { anel: null, anelTexto: null, caixinhaEspecial: null };
  if (!info) return vazio;
  const linhas = info.split(/<br\s*\/?>|\n/i).map((l) => l.trim()).filter(Boolean);
  const valor = (re: RegExp) => {
    const l = linhas.find((x) => re.test(x));
    return l ? l.slice(l.indexOf(":") + 1).trim().replace(/^\d+\.\s*/, "") : null;
  };
  const anelTexto = valor(/^escolha seu anel\s*:/i);
  const caixa = valor(/^escolha a sua caixinha\s*:/i);
  let anel: OpcoesDoItem["anel"] = null;
  if (anelTexto) {
    const t = anelTexto.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
    if (/nao quero/.test(t)) anel = "nenhum";
    else if (/brinde|semijoia|banhad/.test(t)) anel = "brinde";
    else {
      const nome = t.match(/\banel\s+(?:solitario\s+)?([a-z]+)/)?.[1] ?? null;
      anel = nome ? { nome } : "brinde";
    }
  }
  const especial = caixa && !/padr[aã]o/i.test(caixa) ? caixa : null;
  return { anel, anelTexto, caixinhaEspecial: especial };
}

/** Aplica as opções escolhidas à leitura do nome: a escolha do cliente vence o nome do produto. */
export function comOpcoesDoItem(l: LeituraDoNome, o: OpcoesDoItem | null): LeituraDoNome {
  if (!o) return l;
  let r: LeituraDoNome = { ...l, caixinhaEscolhida: o.caixinhaEspecial };
  if (o.anel === "nenhum") r = { ...r, comBrinde: false, solitarioNome: null, solitarios: 0, semAnel: true, anelEscolhido: o.anelTexto };
  else if (o.anel === "brinde") r = { ...r, comBrinde: true, solitarioNome: null, solitarios: Math.max(1, l.solitarios), anelEscolhido: o.anelTexto };
  else if (o.anel) r = { ...r, comBrinde: true, solitarioNome: o.anel.nome, solitarios: Math.max(1, l.solitarios), anelEscolhido: o.anelTexto };
  return r;
}

/** O que a descrição da loja diz das pedras da aliança (coluna gerada `catalogo_detalhes.pedras_lidas`). */
export type PedrasLidas = "meia_volta" | "volta_completa" | "uma" | null;

/** Completa a leitura do nome com as pedras da descrição, quando o nome não diz nenhuma. O nome sempre vence. */
export function comPedrasDaDescricao(l: LeituraDoNome, pedras: PedrasLidas): LeituraDoNome {
  if (!pedras || l.pedras || l.pedraUnica) return l;
  if (pedras === "uma") return { ...l, pedraUnica: true, pedrasDaDescricao: true };
  return { ...l, pedras, pedrasDaDescricao: true };
}

/** O solitário que acompanha: com nome ou de brinde, e quantos. */
function solitarioDoNome(depois: string): { solitarioNome: string | null; solitarios: number } {
  if (!/\banel\b|\baneis\b/.test(depois)) return { solitarioNome: null, solitarios: 0 };
  const qtd = Number(depois.match(/\b(\d)\s+aneis\b/)?.[1] ?? 1) || 1;
  const nome = depois.match(/\b(?:anel|aneis)\s+(?:solitarios?\s+)?([a-z]+)/)?.[1] ?? null;
  // "Brinde" é o de brinde; o resto é nome de modelo. "Personalizado" também tem custo próprio.
  return { solitarioNome: nome && nome !== "brinde" && nome !== "solitario" ? nome : null, solitarios: qtd };
}

/** Os extras que o nome pede, somados ao custo do metal: pedras (estimado), brinde e caixinha (preço da unidade). */
type Extras = { estimado: number; fixo: number; partes: string[]; avisos: string[] };

/** O que o solitário com nome precisa do resto dos parâmetros (o preço da prata e a fábrica). */
type ParaSolitario = { cotacaoPrata: number | null; prataGramasPorMm?: number | null; fabricaPorPeca?: number | null };

/**
 * O que a leitura da peça (pela IA, ou corrigida por uma pessoa) diz da cravação e da gravação de
 * modelo (cartão 135). Números do produto inteiro: num par, as pedras das duas peças somadas.
 */
export type CravacaoLida = {
  pequenas: number;
  grandes: number;
  /** Quantas PEÇAS do produto têm gravação a laser e manual no desenho (num par, 0, 1 ou 2). Não é a gravação do nome. */
  laser: number;
  manual: number;
  torcida: boolean;
  /** Uma pessoa conferiu; sem isso, o detalhe diz "lido pela IA, a confirmar". */
  confirmada: boolean;
};

/** A mão de obra de cravar, somada ao estimado. Sem valor nas regras, avisa. */
function somarCravacao(e: Extras, qtd: number, grande: boolean, r: RegrasDeCusto, origem: string) {
  if (!qtd) return;
  const v = grande ? r.cravacaoGrande : r.cravacaoPequena;
  if (v === null) {
    e.avisos.push(`cravação ${grande ? "de pedra grande" : "de pedra pequena"} sem valor nas regras, não entrou`);
    return;
  }
  e.estimado += qtd * v;
  e.partes.push(`cravação de ${qtd} ${qtd === 1 ? "pedra" : "pedras"}${grande ? " grandes" : ""} x ${reais(v)}${origem}`);
}

function extrasDaCravacao(e: Extras, c: CravacaoLida, r: RegrasDeCusto) {
  const origem = c.confirmada ? "" : " (lido pela IA, a confirmar)";
  const custo = TAMANHOS_DE_PEDRA.map((k) => r.custoDaPedra[k]).filter((v): v is number => v !== null);
  const total = c.pequenas + c.grandes;
  if (total && custo.length) {
    const unidade = Math.max(...custo);
    e.estimado += total * unidade;
    e.partes.push(`${total} ${total === 1 ? "pedra" : "pedras"} x ${reais(unidade)}${origem}`);
  } else if (total) e.avisos.push("pedras sem custo nas regras, não entraram");
  somarCravacao(e, c.pequenas, false, r, origem);
  somarCravacao(e, c.grandes, true, r, origem);
  for (const [qtd, v, nome] of [[c.laser, r.gravacaoLaser, "a laser"], [c.manual, r.gravacaoManual, "manual"]] as const) {
    if (!qtd) continue;
    if (v === null) {
      e.avisos.push(`gravação ${nome} sem valor nas regras, não entrou`);
      continue;
    }
    e.fixo += qtd * v;
    e.partes.push(`gravação ${nome} do modelo em ${qtd} ${qtd === 1 ? "peça" : "peças"} x ${reais(v)}${origem}`);
  }
}

function extrasDoNome(l: LeituraDoNome, r: RegrasDeCusto, p?: ParaSolitario, cravacao?: CravacaoLida | null): Extras {
  const e: Extras = { estimado: 0, fixo: 0, partes: [], avisos: [] };
  if (cravacao) extrasDaCravacao(e, cravacao, r);
  if (l.pedraUnica) {
    const custo = TAMANHOS_DE_PEDRA.map((k) => r.custoDaPedra[k]).filter((v): v is number => v !== null);
    if (l.pedraCentral && r.solitarioPedra !== null) {
      e.estimado += r.solitarioPedra;
      e.partes.push(`pedra central do solitário ${reais(r.solitarioPedra)}`);
    } else if (custo.length) {
      e.estimado += Math.max(...custo);
      e.partes.push(`1 pedra x ${reais(Math.max(...custo))}${l.pedraCentral ? " (pedra central, sem o valor da pedra do solitário nas regras)" : " (pela descrição)"}`);
    }
    somarCravacao(e, 1, l.pedraCentral, r, "");
  }
  if (l.pedras) {
    const qtd = l.pedras === "volta_completa" ? r.pedrasVoltaCompleta : r.pedrasMeiaVolta;
    // O nome não diz o tamanho da pedra: vale a mais cara que estiver preenchida.
    const custo = TAMANHOS_DE_PEDRA.map((k) => r.custoDaPedra[k]).filter((v): v is number => v !== null);
    const nomeDaVolta = l.pedras === "volta_completa" ? "volta completa" : "meia volta";
    if (qtd && custo.length) {
      const unidade = Math.max(...custo);
      e.estimado += qtd * unidade;
      e.partes.push(`${qtd} pedras da ${nomeDaVolta} x ${reais(unidade)}${l.pecas === 2 ? " (numa peça do par)" : ""}${l.pedrasDaDescricao ? " (pela descrição)" : ""}`);
      somarCravacao(e, qtd, false, r, "");
    } else {
      e.avisos.push(`pedras da ${nomeDaVolta} sem ${qtd ? "custo da pedra" : "quantidade"} nas regras, não entraram`);
    }
  }
  const daTabela = l.comBrinde && l.solitarioNome ? solitarioDaTabela(l.solitarioNome, r) : null;
  if (daTabela) {
    // Cartão 130: o custo de fábrica do anel pelo nome vale no lugar da conta de prata e pedra.
    const nomeBonito = daTabela.nome.charAt(0).toUpperCase() + daTabela.nome.slice(1);
    e.fixo += l.solitarios * daTabela.valor;
    e.partes.push(`${reais(l.solitarios * daTabela.valor)} do ${l.solitarios > 1 ? `${l.solitarios} solitários` : "solitário"} ${nomeBonito} (custo da fábrica)`);
  } else if (l.comBrinde && l.solitarioNome) {
    // Solitário com nome: peça de prata fina, mais a pedra central e a fábrica de uma peça (cartão 95).
    const gmm = r.gramasPorMm.prata_950.anel ?? r.gramasPorMm.prata_950.alianca ?? p?.prataGramasPorMm ?? null;
    const larg = r.solitarioLarguraMm;
    const cot = p?.cotacaoPrata ?? null;
    const nomeBonito = l.solitarioNome.charAt(0).toUpperCase() + l.solitarioNome.slice(1);
    if (larg && gmm && cot) {
      const prata = larg * gmm * cot;
      const pedra = r.solitarioPedra ?? 0;
      const fab = p?.fabricaPorPeca ?? 0;
      e.estimado += l.solitarios * (prata + pedra);
      e.fixo += l.solitarios * fab;
      e.partes.push(
        `${l.solitarios > 1 ? `${l.solitarios} solitários` : "solitário"} ${nomeBonito} (${mmTexto(larg)} x ${numTexto(gmm)} g/mm x ${reais(cot)}` +
          `${pedra ? ` + pedra ${reais(pedra)}` : ""}${fab ? ` + fábrica ${reais(fab)}` : ""})`,
      );
      if (r.solitarioPedra === null) e.avisos.push("pedra central do solitário sem valor nas regras, não entrou");
    } else if (r.brinde !== null) {
      e.fixo += l.solitarios * r.brinde;
      e.partes.push(`${reais(l.solitarios * r.brinde)} do solitário ${nomeBonito}, contado como brinde`);
      e.avisos.push(`solitário ${nomeBonito} sem ${!larg ? "largura" : !gmm ? "gramas por mm da prata" : "preço do grama da prata"} nas regras: contou como brinde`);
    } else e.avisos.push("anel solitário sem valor nas regras, não entrou");
  } else if (l.comBrinde) {
    const qual = l.anelEscolhido && !/brinde/i.test(l.anelEscolhido) ? `${l.anelEscolhido.toLowerCase()} (custo do brinde)` : "anel de brinde";
    if (r.brinde !== null) {
      e.fixo += l.solitarios * r.brinde;
      e.partes.push(`${reais(l.solitarios * r.brinde)} do ${qual}`);
    } else e.avisos.push("anel de brinde sem valor nas regras, não entrou");
  }
  if (l.semAnel) e.partes.push("sem anel, por escolha do cliente");
  if (l.tipo === "alianca") {
    if (l.caixinhaEscolhida && r.caixinhaEspecial !== null) {
      e.fixo += r.caixinhaEspecial;
      e.partes.push(`${reais(r.caixinhaEspecial)} da ${l.caixinhaEscolhida.toLowerCase()}`);
    } else if (r.caixinha !== null) {
      e.fixo += r.caixinha;
      e.partes.push(`${reais(r.caixinha)} da caixinha`);
      if (l.caixinhaEscolhida) e.avisos.push(`${l.caixinhaEscolhida.toLowerCase()} escolhida, sem valor de caixinha especial nas regras: contou a padrão`);
    } else e.avisos.push("caixinha sem valor nas regras, não entrou");
  }
  return e;
}

/** Por que um produto ficou sem custo. É o que a cobertura agrupa. */
export type MotivoDaFalta =
  | "semijoia"
  | "sem_material"
  | "prata_com_ouro"
  | "nao_e_alianca_nem_anel"
  | "sem_largura"
  | "falta_gramas_por_mm"
  | "falta_preco_do_grama";

export const ROTULO_DO_MOTIVO: Record<MotivoDaFalta, string> = {
  semijoia: "Semijoia: a JK ainda não passou o custo",
  sem_material: "O nome não diz o material (caixinha, conjunto, personalizado)",
  prata_com_ouro: "Prata com ouro: falta quanto ouro vai em cada peça",
  nao_e_alianca_nem_anel: "Não é aliança nem anel (corrente, brinco, conjunto)",
  sem_largura: "Sem largura em mm no nome",
  falta_gramas_por_mm: "Falta as gramas por mm nas regras",
  falta_preco_do_grama: "Falta o preço do grama",
};

/** De onde veio o custo: custo fixo do produto, peso gravado (produto ou família) ou as regras. */
export type OrigemDoCusto = "fixo" | "gravado" | "regras";

const falta = (motivo: MotivoDaFalta, texto: string): Custo => ({ valor: null, detalhe: null, falta: texto, motivo });

/** Junta o metal, os extras e a folga num custo só, com o detalhe por extenso. */
function montarCusto(
  metal: { valor: number; texto: string; estimado: boolean },
  outros: { resto: number | null; extras: Extras | null; fabrica?: { porPeca: number; pecas: number } | null },
  folga: number | null,
  origem: OrigemDoCusto,
): Custo {
  const ex = outros.extras;
  const estimado = (metal.estimado ? metal.valor : 0) + (ex?.estimado ?? 0);
  const valorDaFolga = folga && estimado > 0 ? estimado * folga : 0;
  // A fábrica é custo medido (custo do mês ÷ peças), não estimativa: a folga não incide sobre ela.
  const fab = outros.fabrica && outros.fabrica.porPeca > 0 ? outros.fabrica : null;
  const valorDaFabrica = fab ? fab.porPeca * fab.pecas : 0;
  const valor = centavos(metal.valor + n(outros.resto) + (ex ? ex.estimado + ex.fixo : 0) + valorDaFolga + valorDaFabrica);
  const partes = [metal.texto, outros.resto !== null ? `${reais(outros.resto)} de resto` : null, ...(ex?.partes ?? [])].filter(Boolean);
  if (valorDaFolga > 0) partes.push(`${porcento(folga!, 0)} de folga sobre o estimado (${reais(centavos(valorDaFolga))})`);
  if (fab) partes.push(`${reais(centavos(valorDaFabrica))} de fábrica (${fab.pecas === 1 ? "1 peça" : `${fab.pecas} peças`} x ${reais(fab.porPeca)})`);
  const avisos = ex?.avisos.length ? `. Atenção: ${ex.avisos.join("; ")}` : "";
  return { valor, detalhe: `${partes.join(" + ")}${avisos}`, falta: null, origem, metal: centavos(metal.valor) };
}

/** As gramas por mm que valem para o material e o tipo. Na prata, o número antigo (um só) serve de reserva. */
function gramasPorMmDe(material: MaterialPorMm, tipo: TipoDePeca, p: Parametros): number | null {
  const r = p.regras ?? REGRAS_VAZIAS;
  return r.gramasPorMm[material][tipo] ?? (material === "prata_950" ? p.prataGramasPorMm : null);
}

/** O metal pelas regras: largura x gramas por mm x fator do modelo x peças. */
function metalPelasRegras(
  material: MaterialPorMm,
  l: LeituraDoNome,
  p: Parametros,
): { ok: true; gramas: number; texto: string } | { ok: false; custo: Custo } {
  const nomeDoMaterial = ROTULO_DO_MATERIAL[material].toLowerCase();
  if (!l.tipo) return { ok: false, custo: falta("nao_e_alianca_nem_anel", "Não é aliança nem anel: informe o peso ou o custo da peça") };
  if (l.largura === null) return { ok: false, custo: falta("sem_largura", "Sem largura no nome: informe o peso ou o custo da peça") };
  const gmm = gramasPorMmDe(material, l.tipo, p);
  if (!gmm) {
    return { ok: false, custo: falta("falta_gramas_por_mm", `Falta as gramas por mm ${l.tipo === "alianca" ? "da aliança" : "do anel"} de ${nomeDoMaterial}`) };
  }
  const r = p.regras ?? REGRAS_VAZIAS;
  const fator = l.modelo === "reta" ? 1 : (r.fatorDoModelo[l.modelo] ?? 1);
  const gramas = Math.round(l.largura * gmm * fator * l.pecas * 1000) / 1000;
  const modelo =
    l.modelo === "reta"
      ? ""
      : r.fatorDoModelo[l.modelo] !== null
        ? ` x ${numTexto(fator, 3)} (${ROTULO_DO_MODELO[l.modelo].toLowerCase()})`
        : `, ${ROTULO_DO_MODELO[l.modelo].toLowerCase()} sem fator nas regras: conta como reta`;
  const texto = `${l.pecas === 2 ? "2 peças x " : ""}${mmTexto(l.largura)} x ${numTexto(gmm)} g/mm${modelo}`;
  return { ok: true, gramas, texto };
}

/**
 * O custo de um produto. `nome` é o do catálogo: com ele, o produto sem linha
 * de custo (ou de ouro sem peso) sai calculado pelas regras.
 */
/**
 * Item que entra no pedido por R$ 0 e não tem custo é o brinde grátis (cartão 97):
 * em 30 dias de novembro, 154 dos 228 pedidos pagos levavam um brinco de semijoia
 * a R$ 0, e cada um deixava o pedido inteiro "sem custo das peças". Entra pela
 * regra `brindeGratis`; vazia, conta zero e diz isso no detalhe.
 */
export function comBrindeGratis(preco: number | null, c: Custo, r: RegrasDeCusto | null | undefined): Custo {
  if (c.valor !== null || preco !== 0) return c;
  const v = r?.brindeGratis ?? null;
  return v !== null
    ? { valor: v, detalhe: `Brinde grátis no pedido: ${reais(v)}, pela regra`, falta: null, origem: "regras" }
    : { valor: 0, detalhe: "Brinde grátis no pedido: sem valor nas regras, contou zero", falta: null, origem: "regras" };
}

export function custoDoProduto(
  c: CustoGravado | null,
  familias: Map<string, Familia>,
  p: Parametros,
  nome: string | null = null,
  /** O que a descrição da loja diz das pedras (`catalogo_detalhes.pedras_lidas`); só vale quando o nome não diz (cartão 96). */
  pedrasLidas: PedrasLidas = null,
  /** As opções escolhidas no item do pedido (anel, caixinha); só o custo de um pedido passa (cartão 102). */
  opcoes: OpcoesDoItem | null = null,
  /** A cravação e a gravação lidas da peça (cartão 135); quando existem, valem no lugar das pedras do nome. */
  cravacao: CravacaoLida | null = null,
): Custo {
  if (c?.custoFixo !== null && c?.custoFixo !== undefined) return { valor: c.custoFixo, detalhe: "Custo fixo", falta: null, origem: "fixo" };
  const lido = nome ? comOpcoesDoItem(comPedrasDaDescricao(lerNome(nome), pedrasLidas), opcoes) : null;
  // A leitura da peça substitui as pedras que o nome e a descrição sugeriam, e o torcido vira modelo.
  const l = lido && cravacao
    ? { ...lido, pedras: null, pedraUnica: false, pedraCentral: false, modelo: cravacao.torcida && lido.modelo === "reta" ? ("torcida" as Modelo) : lido.modelo }
    : lido;
  // Cartão 130: o solitário de prata vendido sozinho, com o nome na tabela da fábrica, custa o valor da tabela.
  if (nome && l && l.tipo === "anel" && !l.comBrinde && (c?.material ?? l.material) === "prata_950" && /solitari/i.test(nome.normalize("NFD").replace(/[\u0300-\u036f]/g, ""))) {
    const t = solitarioDaTabela(nome, p.regras ?? REGRAS_VAZIAS);
    if (t) return { valor: t.valor, detalhe: `Solitário ${t.nome.charAt(0).toUpperCase() + t.nome.slice(1)}: custo da fábrica ${reais(t.valor)}`, falta: null, origem: "regras" };
  }
  const material = c?.material ?? l?.material ?? null;
  if (!material) {
    if (l?.semijoia) return falta("semijoia", "Semijoia: sem custo informado");
    return falta("sem_material", "Sem custo");
  }
  const regras = p.regras ?? REGRAS_VAZIAS;
  const folga = regras.folga;
  const cotacao = cotacaoDo(material, p);
  // Custo de fábrica: por peça, vezes as peças do produto (um par são duas). Sem nome, conta uma.
  const fabrica = p.fabricaPorPeca ? { porPeca: p.fabricaPorPeca, pecas: l?.pecas ?? (nome ? pecasDoNome(nome) : 1) } : null;
  const nomeDoGrama =
    material === "prata_950" ? "Falta o preço do grama da prata 950" : `Falta o preço do grama do ${material === "ouro_10k" ? "ouro 10k" : "ouro 18k"}`;

  // Peso gravado: do produto, da família ou, na prata, o resto geral.
  const familia = c?.familia ? familias.get(c.familia) : undefined;
  const gramas = c?.gramas ?? (material === "prata_950" ? null : (familia?.gramas ?? null));
  const restoGravado = c?.resto ?? (material === "prata_950" ? null : (familia?.resto ?? null));
  // Os extras do nome só entram quando ninguém escreveu o "resto" da peça (o resto já cobre o que não é metal).
  const extras = l && restoGravado === null ? extrasDoNome(l, regras, { cotacaoPrata: p.cotacaoPrata, prataGramasPorMm: p.prataGramasPorMm, fabricaPorPeca: p.fabricaPorPeca }, cravacao) : null;
  const restoGeral = material === "prata_950" ? (restoGravado ?? p.prataResto) : restoGravado;

  if (gramas !== null || (material !== "prata_950" && restoGravado !== null)) {
    if (gramas !== null && !cotacao) return falta("falta_preco_do_grama", nomeDoGrama);
    const deOnde = c?.gramas !== null && c?.gramas !== undefined ? "peso do produto" : familia ? `família ${familia.codigo}` : "do produto";
    const metal = gramas !== null ? { valor: gramas * n(cotacao), texto: `${gramasTexto(gramas)} x ${reais(n(cotacao))} (${deOnde})`, estimado: false } : { valor: 0, texto: "", estimado: false };
    return montarCusto(metal, { resto: restoGeral, extras, fabrica }, folga, "gravado");
  }

  // Sem peso gravado: as regras. Prata com ouro não sai da largura.
  if (material === "prata_com_ouro") {
    return falta("prata_com_ouro", familia ? `Falta o peso da família ${familia.codigo}` : "Prata com ouro: falta o peso");
  }
  if (!l) return falta("sem_largura", c ? "Falta o peso" : "Sem custo");
  const m = metalPelasRegras(material, l, p);
  if (!m.ok) return m.custo;
  if (!cotacao) return falta("falta_preco_do_grama", nomeDoGrama);
  return montarCusto(
    { valor: m.gramas * cotacao, texto: `${gramasTexto(m.gramas)} x ${reais(cotacao)} (${m.texto})`, estimado: true },
    { resto: restoGeral, extras, fabrica },
    folga,
    "regras",
  );
}

// ------------------------------------------------------------------ cobertura

export type CoberturaDoCusto = {
  total: number;
  /** Produtos e quanto já venderam (a contagem da loja), por origem do custo. */
  porOrigem: Record<OrigemDoCusto, { produtos: number; vendidos: number }>;
  semCusto: { produtos: number; vendidos: number };
  /** Os motivos de quem ficou sem custo, do que mais vende para o que menos vende. */
  faltas: { motivo: MotivoDaFalta; rotulo: string; produtos: number; vendidos: number; exemplos: string[] }[];
};

/** Quantos produtos o painel calcula sozinho, quantos têm valor gravado e quantos ficam de fora, e por quê. */
export function coberturaDoCusto(itens: { nome: string; vendidos: number; custo: Custo }[]): CoberturaDoCusto {
  const porOrigem: CoberturaDoCusto["porOrigem"] = { fixo: { produtos: 0, vendidos: 0 }, gravado: { produtos: 0, vendidos: 0 }, regras: { produtos: 0, vendidos: 0 } };
  const semCusto = { produtos: 0, vendidos: 0 };
  const faltas = new Map<MotivoDaFalta, { produtos: number; vendidos: number; exemplos: { nome: string; vendidos: number }[] }>();
  for (const i of itens) {
    const v = Math.max(0, i.vendidos || 0);
    if (i.custo.valor !== null) {
      const o = porOrigem[i.custo.origem ?? "gravado"];
      o.produtos++;
      o.vendidos += v;
      continue;
    }
    semCusto.produtos++;
    semCusto.vendidos += v;
    const motivo = i.custo.motivo ?? "sem_material";
    const f = faltas.get(motivo) ?? { produtos: 0, vendidos: 0, exemplos: [] };
    f.produtos++;
    f.vendidos += v;
    f.exemplos.push({ nome: i.nome, vendidos: v });
    faltas.set(motivo, f);
  }
  return {
    total: itens.length,
    porOrigem,
    semCusto,
    faltas: [...faltas.entries()]
      .map(([motivo, f]) => ({
        motivo,
        rotulo: ROTULO_DO_MOTIVO[motivo],
        produtos: f.produtos,
        vendidos: f.vendidos,
        exemplos: f.exemplos.sort((a, b) => b.vendidos - a.vendidos).slice(0, 3).map((e) => e.nome),
      }))
      .sort((a, b) => b.vendidos - a.vendidos || b.produtos - a.produtos),
  };
}

/**
 * As gramas por mm que os pesos JÁ GRAVADOS dão (a planilha do Carlos), por
 * material e modelo: a mediana de gramas / (largura x peças). É referência para
 * a tela, não entra na conta sozinha.
 */
export function gramasPorMmMedidas(
  itens: { nome: string; material: Material | null; gramas: number | null }[],
): { material: MaterialPorMm; modelo: Modelo; mediana: number; produtos: number }[] {
  const grupos = new Map<string, number[]>();
  for (const i of itens) {
    if (i.gramas === null || !i.material || !(MATERIAIS_POR_MM as readonly string[]).includes(i.material)) continue;
    const l = lerNome(i.nome);
    if (l.largura === null || l.tipo !== "alianca") continue;
    const k = `${i.material}|${l.modelo}`;
    grupos.set(k, [...(grupos.get(k) ?? []), i.gramas / (l.largura * l.pecas)]);
  }
  return [...grupos.entries()]
    .filter(([, v]) => v.length >= 5)
    .map(([k, v]) => {
      const [material, modelo] = k.split("|") as [MaterialPorMm, Modelo];
      const o = [...v].sort((a, b) => a - b);
      const meio = Math.floor(o.length / 2);
      const mediana = o.length % 2 ? o[meio] : (o[meio - 1] + o[meio]) / 2;
      return { material, modelo, mediana: Math.round(mediana * 1000) / 1000, produtos: v.length };
    })
    .sort((a, b) => a.material.localeCompare(b.material) || a.modelo.localeCompare(b.modelo));
}

/** De onde veio o valor que a conta usa: o que a diretoria preencheu na Margem, a média da lista de Custos, ou a medida na Appmax (a taxa). */
export type OrigemDoParametro = "margem" | "custos" | "appmax" | null;

/**
 * Os parâmetros que a conta USA: o que a Margem tem preenchido vence, e o vazio
 * cai na média da lista de Custos (cartão 81). Só imposto, frete e embalagem têm
 * média; o resto (preço do grama, margem mínima) é decisão de gente.
 *
 * O frete da média é o que fica com a JK por venda, já descontado o que o cliente
 * paga: é o que o preço do PRODUTO precisa cobrir, que é o que a margem por
 * produto conta.
 */
export function parametrosComMedias(
  p: Parametros,
  m: {
    imposto: number | null;
    frete: number | null;
    embalagem: number | null;
    anuncio?: number | null;
    fabricaPorPeca?: number | null;
    /** A taxa medida na Appmax nos últimos 30 dias (cartão 103). */
    taxaMedida?: { fracao: number; pedidos: number } | null;
  } | null,
): { efetivos: Parametros; origens: Record<"imposto" | "frete" | "embalagem" | "taxa", OrigemDoParametro> } {
  const escolhe = (propria: number | null, media: number | null | undefined): [number | null, OrigemDoParametro] =>
    propria !== null ? [propria, "margem"] : media !== null && media !== undefined ? [media, "custos"] : [null, null];
  const [imposto, oImposto] = escolhe(p.imposto, m?.imposto);
  const [frete, oFrete] = escolhe(p.frete, m?.frete);
  const [embalagem, oEmbalagem] = escolhe(p.embalagem, m?.embalagem);
  // O anúncio é a META quando a diretoria gravou uma (cartão 94); sem ela, o medido nos últimos 30 dias.
  const anuncioMedido = m?.anuncio ?? p.anuncioMedido ?? null;
  const anuncio = p.anuncioMeta ?? anuncioMedido ?? p.anuncio ?? null;
  // A fábrica também é sempre a medida (custo do setor ÷ peças produzidas).
  const fabricaPorPeca = m?.fabricaPorPeca ?? p.fabricaPorPeca ?? null;
  // Uma taxa só (cartão 103): a medida na Appmax, que já tem a tarifa fixa dentro, mais a antecipação, que a API não traz.
  const medida = m?.taxaMedida && m.taxaMedida.pedidos >= VENDAS_PARA_A_TAXA_MEDIDA && Number.isFinite(m.taxaMedida.fracao) ? m.taxaMedida : null;
  const taxa = medida ? medida.fracao + antecipacaoDoGateway(p.gateway) : p.taxa;
  const tarifaFixa = medida ? null : p.tarifaFixa;
  const oTaxa: OrigemDoParametro = medida ? "appmax" : p.taxa !== null ? "margem" : null;
  return {
    efetivos: { ...p, imposto, frete, embalagem, anuncio, anuncioMedido, fabricaPorPeca, taxa, tarifaFixa },
    origens: { imposto: oImposto, frete: oFrete, embalagem: oEmbalagem, taxa: oTaxa },
  };
}

/**
 * Margem ANTES do anúncio, a um preço qualquer: preço menos taxa, imposto,
 * tarifa, peças, frete e embalagem. É o que o limite de anúncio usa (quanto
 * sobra para pagar anúncio). A tela mostra a de depois do anúncio.
 */
export function margemNoPreco(preco: number, custo: number, p: Parametros): { reais: number; fracao: number } {
  const liquido = preco * (1 - n(p.taxa) - n(p.imposto));
  const r = liquido - n(p.tarifaFixa) - custo - n(p.frete) - n(p.embalagem);
  return { reais: Math.round(r * 100) / 100, fracao: preco > 0 ? r / preco : 0 };
}

/**
 * MARGEM, como a tela mostra: de cada venda, o que sobra depois de pagar a
 * peça, a taxa, o imposto, a tarifa, o frete, a embalagem e o anúncio médio
 * (a parte do preço que vai para anúncio). É o dinheiro que paga o custo fixo
 * e vira lucro.
 */
export function margemDepoisDoAnuncio(preco: number, custo: number, p: Parametros): { reais: number; fracao: number } {
  const antes = margemNoPreco(preco, custo, p);
  const r = antes.reais - n(p.anuncio) * preco;
  return { reais: Math.round(r * 100) / 100, fracao: preco > 0 ? r / preco : 0 };
}

/** Uma linha da conta aberta de um preço. */
export type LinhaDaConta = {
  rotulo: string;
  reais: number;
  explica: string;
  /** Na linha das peças, o custo aberto, parte por parte (metal, anel, caixinha, fábrica), e o que ficou de fora. */
  partes?: string[];
  avisos?: string[];
};

/** Abre o detalhe do custo ("A + B + C. Atenção: x; y") em partes e avisos, para a conta mostrar em lista. */
export function partesDoDetalhe(detalhe: string | null | undefined): { partes: string[]; avisos: string[] } {
  if (!detalhe) return { partes: [], avisos: [] };
  const [corpo, aviso] = detalhe.split(". Atenção: ");
  return {
    partes: corpo.split(" + ").map((x) => x.trim()).filter(Boolean),
    avisos: (aviso ?? "").split("; ").map((x) => x.trim()).filter(Boolean),
  };
}

/**
 * A conta aberta de um preço, do preço até a margem, linha por linha, para a
 * tela mostrar de onde sai cada número. As linhas somam: preço menos tudo dá a margem.
 */
export function contaDoPreco(preco: number, custo: number, p: Parametros): { linhas: LinhaDaConta[]; margem: { reais: number; fracao: number } } {
  const c = (v: number) => Math.round(v * 100) / 100;
  const linhas: LinhaDaConta[] = [
    { rotulo: "Peças", reais: c(custo), explica: n(p.fabricaPorPeca) ? `O custo de produção: metal, pedras, brinde, caixinha e a fábrica (${reais(n(p.fabricaPorPeca))} por peça)` : "O custo de produção: metal, pedras, brinde e caixinha" },
    { rotulo: "Taxa do cartão e Pix", reais: c(preco * n(p.taxa) + n(p.tarifaFixa)), explica: `${porcento(n(p.taxa))} do preço${n(p.tarifaFixa) ? ` mais ${reais(n(p.tarifaFixa))} por venda` : ""}` },
    { rotulo: "Imposto", reais: c(preco * n(p.imposto)), explica: `${porcento(n(p.imposto))} do preço` },
    { rotulo: "Frete", reais: c(n(p.frete)), explica: "O que a JK paga de frete por venda, em média, já descontado o que o cliente paga" },
    { rotulo: "Embalagem", reais: c(n(p.embalagem)), explica: "Média por venda" },
    { rotulo: "Anúncio", reais: c(preco * n(p.anuncio)), explica: `${porcento(n(p.anuncio))} do preço: a parte do faturamento dos últimos 30 dias que foi para anúncio` },
  ];
  return { linhas, margem: margemDepoisDoAnuncio(preco, custo, p) };
}

/** O maior desconto sobre o preço cheio que ainda deixa a margem mínima (depois do anúncio). */
export function descontoMaximo(precoCheio: number, custo: number, p: Parametros): number {
  const base = precoCheio * (1 - n(p.taxa) - n(p.imposto) - n(p.anuncio) - n(p.margemMinima));
  if (base <= 0) return 0;
  return Math.max(0, 1 - (custo + n(p.frete) + n(p.embalagem) + n(p.tarifaFixa)) / base);
}

/** Quanto uma venda a este preço aguenta pagar de anúncio. */
export function limiteDeAnuncio(preco: number, custo: number, p: Parametros): LimiteDeAnuncio {
  const empate = margemNoPreco(preco, custo, p).reais;
  const maximo = Math.round((empate - n(p.margemMinima) * preco) * 100) / 100;
  return {
    preco,
    cpaMaximo: maximo,
    cpaEmpate: empate,
    roasMinimo: maximo > 0 ? preco / maximo : null,
    roasEmpate: empate > 0 ? preco / empate : null,
  };
}

/** A meta de anúncio vista por produto (cartão 97): o que a meta deixa gastar e se ela cabe na margem ideal. */
export type MetaDoProduto = {
  preco: number;
  /** A meta gravada x o preço: o lance por venda que a meta pede. */
  cpaMeta: number;
  roasMeta: number;
  /** O máximo por venda que ainda deixa a margem ideal (ou a mínima). Pode ser negativo: o preço não deixa a margem nem sem anúncio. */
  teto: number;
  /** A margem que sobra no preço com o anúncio na meta. */
  fracaoComMeta: number;
  /** A meta cabe: gastando a meta, a margem fica na ideal (ou na mínima) ou acima. */
  cabe: boolean;
};

export function metaDeAnuncio(preco: number, custo: number, p: Parametros): MetaDoProduto | null {
  const meta = p.anuncioMeta;
  if (!meta || meta <= 0 || preco <= 0) return null;
  const empate = margemNoPreco(preco, custo, p).reais;
  const cpaMeta = Math.round(meta * preco * 100) / 100;
  const alvo = p.margemIdeal ?? p.margemMinima ?? 0;
  const teto = Math.round((empate - alvo * preco) * 100) / 100;
  return { preco, cpaMeta, roasMeta: 1 / meta, teto, fracaoComMeta: (empate - cpaMeta) / preco, cabe: cpaMeta <= teto };
}

/** A margem (depois do anúncio) ficou abaixo da mínima. */
export function abaixoDoMinimo(fracao: number, p: Parametros): boolean {
  return fracao < n(p.margemMinima);
}

export function calcularMargem(
  precoCheio: number,
  precoHoje: number | null,
  custo: number,
  p: Parametros,
): Margem {
  const cheio = margemNoPreco(precoCheio, custo, p);
  const depois = margemDepoisDoAnuncio(precoCheio, custo, p);
  const max = descontoMaximo(precoCheio, custo, p);
  const temPromo = precoHoje !== null && precoHoje < precoCheio;
  const hoje = temPromo ? margemNoPreco(precoHoje!, custo, p) : null;
  const depoisHoje = temPromo ? margemDepoisDoAnuncio(precoHoje!, custo, p) : null;
  const descontoHoje = temPromo ? 1 - precoHoje! / precoCheio : null;
  return {
    custo,
    reais: cheio.reais,
    fracao: cheio.fracao,
    depois,
    depoisHoje,
    descontoMaximo: max,
    abaixoDoMinimo: abaixoDoMinimo(depois.fracao, p),
    descontoHoje,
    fracaoHoje: hoje?.fracao ?? null,
    hojePassa: depoisHoje !== null && abaixoDoMinimo(depoisHoje.fracao, p),
    anuncio: limiteDeAnuncio(temPromo ? precoHoje! : precoCheio, custo, p),
    praticado: { preco: temPromo ? precoHoje! : precoCheio, ...(depoisHoje ?? depois) },
    abaixoNoPraticado: abaixoDoMinimo((depoisHoje ?? depois).fracao, p),
  };
}

/**
 * Preço de vitrine: o maior valor terminado em ,90 que não passa do pedido.
 * Em centavos inteiros, porque 359,9 + 0,1 em ponto flutuante dá 359,999...
 */
export function terminadoEm90(valor: number): number {
  const c = Math.round(valor * 100);
  return (Math.floor((c + 10) / 100) * 100 - 10) / 100;
}

/** O menor valor terminado em ,90 que não fica abaixo do pedido (para não passar do desconto máximo). */
export function terminadoEm90ParaCima(valor: number): number {
  const c = Math.round(valor * 100);
  return (Math.ceil((c + 10) / 100) * 100 - 10) / 100;
}

/** Preço da campanha a partir do desconto, já em ,90. */
export function precoComDesconto(precoCheio: number, desconto: number): number {
  return terminadoEm90(precoCheio * (1 - desconto));
}

// ------------------------------------------------------------------ família de um produto novo

/**
 * A mesma regra da planilha do dono (material, tipo, largura e perfil saem do
 * nome), para produto que entrar no catálogo depois achar a família sozinho.
 */
export function materialPeloNome(nome: string): Material | null {
  const t = nome.toLowerCase();
  if (t.includes("banhad") || t.includes("semijoia")) return null;
  if (t.includes("prata") && t.includes("ouro")) return "prata_com_ouro";
  // "Par de Alianças com Filete de Ouro9k" é prata com um filete de ouro 9k, e o nome não diz prata (cartão 103).
  if (/filete|ouro\s*9k|\b9k\b/.test(t)) return "prata_com_ouro";
  if (t.includes("prata")) return "prata_950";
  if (t.includes("10k")) return "ouro_10k";
  if (t.includes("ouro") || t.includes("18k")) return "ouro_18k";
  return null;
}

export function chaveDaFamilia(nome: string): { material: Material; tipo: string; largura: string; perfil: string } | null {
  const material = materialPeloNome(nome);
  if (!material || material === "prata_950") return null;
  const t = nome.toLowerCase();
  const m = t.match(/(\d+(?:[.,]\d+)?)\s*mm/);
  if (!m) return null;
  const largura = `${m[1].replace(".", ",")} mm`;
  const perfis = (
    [
      ["Abaulada", "abaulad"],
      ["Chanfrada", "chanfrad"],
      ["Reta", " reta"],
      ["Quadrada", "quadrad"],
    ] as const
  )
    .filter(([, chave]) => t.includes(chave))
    .map(([p]) => p as string);
  if (t.includes("anat")) perfis.push("Anatômica");
  const tipo = t.includes("par ") || t.includes("alianças") || t.includes("aliancas") ? "Par" : "Peça";
  return { material, tipo, largura, perfil: perfis.join(" ") || "Sem perfil no nome" };
}

// ------------------------------------------------------------------ veredito de preço

/**
 * O veredito de preço de cada produto (cartão 85, refeito no 89): barato, bom,
 * ideal ou caro. Mora aqui, e não num arquivo à parte, porque o teste roda os
 * módulos puros sem resolver import entre irmãos.
 *
 * A RÉGUA É A MARGEM DEPOIS DO ANÚNCIO (`margemDepoisDoAnuncio`), a mesma que a
 * tela da Margem chama de margem: de cada venda, o que sobra depois de pagar a
 * peça, a taxa, o imposto, o frete, a embalagem e o anúncio médio. É o dinheiro
 * que paga o custo fixo e vira lucro.
 *
 * A MARGEM IDEAL (o alvo) vem de um de dois lugares, nesta ordem:
 *   1. a margem ideal que a diretoria gravou nos parâmetros, quando existe
 *      (até o cartão 90 era a mínima, e com o piso de 30% metade do catálogo
 *      aparecia como "caro": a mínima é piso, não alvo);
 *   2. senão, uma SUGESTÃO tirada do próprio catálogo: a margem do meio dos
 *      produtos com custo, pesada pela RAIZ do que cada um vende. É o nível em
 *      que a loja já vende bem hoje, e serve de régua até a diretoria decidir.
 *      A raiz é de propósito: medido em 28/11/2026, um produto só (o Eternal
 *      Love com Solitário Diamond) tinha 29% das vendas, e com o peso cheio ele
 *      puxava a sugestão para a margem dele e deixava 66 dos 146 produtos
 *      vendidos como "barato".
 *
 * Ao lado fica o PONTO DE EQUILÍBRIO: o custo fixo dos últimos 30 dias dividido
 * pelo faturamento. É a margem que cada venda precisaria deixar para pagar o
 * custo fixo inteiro com o volume de hoje. Não muda o veredito, porque custo
 * fixo por venda cai quando a loja vende mais, e isso não depende do preço.
 *
 * As faixas em volta do alvo são PREMISSA, ditas na tela (`FAIXAS`).
 */

export const VEREDITOS = ["barato", "bom", "ideal", "caro"] as const;
export type Veredito = (typeof VEREDITOS)[number];

export const ROTULO_DO_VEREDITO: Record<Veredito, string> = {
  barato: "Barato",
  bom: "Bom",
  ideal: "Ideal",
  caro: "Caro",
};

export const EXPLICA_O_VEREDITO: Record<Veredito, string> = {
  barato: "Margem bem abaixo da ideal: o preço pode subir.",
  bom: "Um pouco abaixo da ideal.",
  ideal: "Na faixa da ideal.",
  caro: "Margem bem acima da ideal: dá para baixar o preço ou fazer promoção sem cair abaixo da ideal.",
};

/** Em pontos percentuais em volta do alvo. Premissa, dita na tela. */
export const FAIXAS = {
  /** Abaixo de alvo menos isto: barato. */
  barato: 0.08,
  /** Entre o barato e alvo menos isto: bom. */
  bom: 0.02,
  /** Acima de alvo mais isto: caro. */
  caro: 0.08,
} as const;

/** Menos que isto de produtos vendidos com custo, a sugestão do catálogo não vale. */
export const MINIMO_PARA_SUGERIR = 20;

export type OrigemDoAlvo = "margem_ideal" | "catalogo";

export type Alvo = {
  /** A margem ideal, depois do anúncio, em fração (0,35 = 35%). Nula sem margem mínima e sem dados para sugerir. */
  alvo: number | null;
  origem: OrigemDoAlvo | null;
  /** A sugestão do catálogo, mesmo quando a margem ideal está gravada (para a tela comparar). */
  sugestao: number | null;
  /** O piso gravado (margem mínima), para a tela mostrar ao lado. */
  minima: number | null;
  /** A parte do preço que vai para anúncio (já descontada da margem): a meta, ou o real sem meta. */
  anuncio: number | null;
  /** O anúncio real dos últimos 30 dias, para comparar com a meta. */
  anuncioReal?: number | null;
  /** O anúncio da conta é a meta gravada? */
  anuncioEhMeta?: boolean;
  /** Custo fixo sobre o faturamento: a margem que pagaria o fixo inteiro no volume de hoje. */
  equilibrio: number | null;
  /** Quantas peças vendidas a sugestão pesou. */
  vendasNaSugestao: number;
};

export type EntradaDoAlvo = {
  margemIdeal: number | null;
  margemMinima: number | null;
  /** Margem (depois do anúncio) e vendas de cada produto com custo. */
  margens: { fracao: number; vendidos: number }[];
  anuncio: number | null;
  faturamento: number | null;
  fixo: number | null;
};

const arredonda = (f: number) => Math.round(f * 100) / 100;

/** A margem do meio, pesada pela raiz das vendas (um campeão de vendas não decide sozinho). */
export function medianaPonderada(itens: { fracao: number; vendidos: number }[]): number | null {
  const validos = itens.filter((i) => Number.isFinite(i.fracao) && i.vendidos > 0).sort((a, b) => a.fracao - b.fracao);
  const peso = (v: number) => Math.sqrt(v);
  const total = validos.reduce((s, i) => s + peso(i.vendidos), 0);
  if (!total) return null;
  let soma = 0;
  for (const i of validos) {
    soma += peso(i.vendidos);
    if (soma >= total / 2) return i.fracao;
  }
  return validos[validos.length - 1].fracao;
}

export function margemAlvo(e: EntradaDoAlvo): Alvo {
  const fat = e.faturamento && e.faturamento > 0 ? e.faturamento : null;
  const equilibrio = fat && e.fixo !== null ? e.fixo / fat : null;
  const vendasNaSugestao = e.margens.reduce((s, m) => s + Math.max(0, m.vendidos), 0);
  const mediana = vendasNaSugestao >= MINIMO_PARA_SUGERIR ? medianaPonderada(e.margens) : null;
  const sugestao = mediana === null ? null : arredonda(mediana);
  const base = { sugestao, minima: e.margemMinima, anuncio: e.anuncio, equilibrio, vendasNaSugestao };
  if (e.margemIdeal !== null && e.margemIdeal > 0) return { alvo: e.margemIdeal, origem: "margem_ideal", ...base };
  return { alvo: sugestao, origem: sugestao === null ? null : "catalogo", ...base };
}

/** O veredito de uma margem contra o alvo. */
/**
 * O selo da peça de ouro (cartão 134): o preço de hoje contra o preço pelo grama, em porcentagem.
 * As mesmas larguras das faixas da margem, lidas como diferença de preço.
 */
export function vereditoDoPreco(praticado: number, ideal: number): Veredito {
  const r = Math.round((praticado / ideal - 1) * 10000);
  if (r < -FAIXAS.barato * 10000) return "barato";
  if (r < -FAIXAS.bom * 10000) return "bom";
  if (r > FAIXAS.caro * 10000) return "caro";
  return "ideal";
}

/** O preço da peça de ouro pelo grama: o metal dividido por (1 menos a margem da fábrica), em ,90 para cima. */
export function precoDoOuro(metal: number, margem: number): number | null {
  if (!(metal > 0) || !(margem > 0 && margem < 1)) return null;
  return terminadoEm90ParaCima(metal / (1 - margem));
}

export function vereditoDaMargem(fracao: number, alvo: number): Veredito {
  // Em centésimos de ponto inteiros, para a beira da faixa não cair do lado errado por ponto flutuante.
  const m = Math.round(fracao * 10000);
  const a = Math.round(alvo * 10000);
  if (m < a - FAIXAS.barato * 10000) return "barato";
  if (m < a - FAIXAS.bom * 10000) return "bom";
  if (m > a + FAIXAS.caro * 10000) return "caro";
  return "ideal";
}

/**
 * O preço que deixa exatamente a margem pedida (depois do anúncio), em ,90 para
 * cima. Conta a peça, a taxa, o imposto, a tarifa, o frete, a embalagem e o
 * anúncio médio; o custo fixo não, porque ele é pago pela soma das margens.
 * Nulo quando nenhum preço chega lá.
 */
export function precoParaMargem(custo: number, p: Parametros, fracao: number): number | null {
  const divisor = 1 - n(p.taxa) - n(p.imposto) - n(p.anuncio) - fracao;
  if (divisor <= 0) return null;
  const preco = (custo + n(p.tarifaFixa) + n(p.frete) + n(p.embalagem)) / divisor;
  return preco > 0 ? terminadoEm90ParaCima(preco) : null;
}

export type ProdutoParaAvaliar = {
  id: string;
  codigo: string;
  nome: string;
  categoria: string;
  /** Preço cheio (sem promoção). */
  precoCheio: number | null;
  /** Preço de hoje, com a promoção que estiver valendo. */
  precoHoje: number | null;
  custo: number | null;
  /** Por que não tem custo, quando não tem. */
  falta: string | null;
  vendidos: number;
  /** O material e o custo só do metal, para o preço do ouro pelo grama (cartão 134). */
  material?: Material | null;
  metal?: number | null;
  /** A foto pequena da loja e o modelo, só para identificar na tela. */
  foto?: string | null;
  modelo?: string | null;
  /** A página do produto na loja. */
  url?: string | null;
};

export type PrecoAvaliado = {
  id: string;
  codigo: string;
  foto: string | null;
  modelo: string | null;
  url: string | null;
  nome: string;
  categoria: string;
  vendidos: number;
  precoCheio: number;
  /** Preço de hoje, só quando há promoção (abaixo do cheio). */
  precoHoje: number | null;
  /** O preço que o cliente paga hoje: o da promoção, ou o cheio sem promoção. É a base do veredito (cartão 94). */
  precoPraticado: number;
  custo: number;
  /** Margem depois do anúncio, no preço praticado. */
  margem: number;
  margemReais: number;
  /** Margem no preço cheio (riscado), quando há promoção. */
  margemCheio: number | null;
  veredito: Veredito;
  /** A venda não paga nem o anúncio médio (margem depois do anúncio negativa). */
  prejuizo: boolean;
  /** Abaixo da margem mínima (o piso), no preço praticado. */
  abaixoDaMinima: boolean;
  /** Preço que daria a margem ideal, em ,90. */
  precoIdeal: number | null;
  /** Preço ideal menos o praticado: positivo, subir; negativo, dá para baixar. */
  diferenca: number | null;
  /** De onde sai o preço ideal: a margem ideal da loja, ou o peso do ouro pelo preço do grama (cartão 134). */
  regra: "margem" | "ouro";
  /** Na regra do ouro: a margem da fábrica usada e o custo do metal. */
  margemDoOuro: number | null;
  metal: number | null;
};

export type AvaliacaoDoCatalogo = {
  alvo: Alvo;
  itens: PrecoAvaliado[];
  semCusto: { id: string; codigo: string; nome: string; vendidos: number; falta: string }[];
  resumo: Record<Veredito, { produtos: number; vendidos: number }> & {
    prejuizo: { produtos: number; vendidos: number };
    abaixoDaMinima: { produtos: number; vendidos: number };
  };
};

/**
 * Avalia o catálogo inteiro. O anúncio vem nos parâmetros (`p.anuncio`); fixo
 * e faturamento são dos mesmos 30 dias, só para o ponto de equilíbrio.
 */
export function avaliarCatalogo(
  produtos: ProdutoParaAvaliar[],
  p: Parametros,
  periodo: { faturamento: number | null; fixo: number | null },
): AvaliacaoDoCatalogo {
  const comCusto = produtos.filter((x) => x.custo !== null && x.precoCheio && x.precoCheio > 0);
  // A base é o preço que o cliente paga hoje: o "cheio" quase sempre é o riscado (cartão 94).
  const praticado = (x: ProdutoParaAvaliar) => (x.precoHoje !== null && x.precoHoje > 0 && x.precoHoje < x.precoCheio! ? x.precoHoje : x.precoCheio!);
  const margens = comCusto.map((x) => ({ x, m: margemDepoisDoAnuncio(praticado(x), x.custo!, p) }));
  const alvo = margemAlvo({
    margemIdeal: p.margemIdeal ?? null,
    margemMinima: p.margemMinima,
    margens: margens.map(({ x, m }) => ({ fracao: m.fracao, vendidos: x.vendidos })),
    anuncio: p.anuncio ?? null,
    ...periodo,
  });
  alvo.anuncioReal = p.anuncioMedido ?? null;
  alvo.anuncioEhMeta = p.anuncioMeta !== null && p.anuncioMeta !== undefined;

  const vazio = () => ({ produtos: 0, vendidos: 0 });
  const resumo = { barato: vazio(), bom: vazio(), ideal: vazio(), caro: vazio(), prejuizo: vazio(), abaixoDaMinima: vazio() };
  const itens: PrecoAvaliado[] = [];
  if (alvo.alvo !== null) {
    for (const { x, m } of margens) {
      // Cartão 134: a peça de ouro tem o preço pelo grama, com a margem fixa da fábrica.
      const mOuro = x.material === "ouro_10k" || x.material === "ouro_18k" ? (p.regras?.margemDoOuro?.[x.material] ?? null) : null;
      const pelOuro = mOuro !== null && x.metal ? precoDoOuro(x.metal, mOuro) : null;
      const veredito = pelOuro !== null ? vereditoDoPreco(praticado(x), pelOuro) : vereditoDaMargem(m.fracao, alvo.alvo);
      const prejuizo = m.fracao < 0;
      const abaixoDaMinima = p.margemMinima !== null && p.margemMinima > 0 && m.fracao < p.margemMinima;
      const precoIdeal = pelOuro ?? precoParaMargem(x.custo!, p, alvo.alvo);
      const temPromo = x.precoHoje !== null && x.precoHoje < x.precoCheio!;
      itens.push({
        id: x.id,
        codigo: x.codigo,
        foto: x.foto ?? null,
        modelo: x.modelo ?? null,
        url: x.url ?? null,
        nome: x.nome,
        categoria: x.categoria,
        vendidos: x.vendidos,
        precoCheio: x.precoCheio!,
        precoHoje: temPromo ? x.precoHoje : null,
        precoPraticado: praticado(x),
        custo: x.custo!,
        margem: m.fracao,
        margemReais: m.reais,
        margemCheio: temPromo ? margemDepoisDoAnuncio(x.precoCheio!, x.custo!, p).fracao : null,
        veredito,
        prejuizo,
        abaixoDaMinima,
        precoIdeal,
        diferenca: precoIdeal === null ? null : Math.round((precoIdeal - praticado(x)) * 100) / 100,
        regra: pelOuro !== null ? "ouro" : "margem",
        margemDoOuro: pelOuro !== null ? mOuro : null,
        metal: pelOuro !== null ? (x.metal ?? null) : null,
      });
      resumo[veredito].produtos++;
      resumo[veredito].vendidos += x.vendidos;
      if (prejuizo) {
        resumo.prejuizo.produtos++;
        resumo.prejuizo.vendidos += x.vendidos;
      }
      if (abaixoDaMinima) {
        resumo.abaixoDaMinima.produtos++;
        resumo.abaixoDaMinima.vendidos += x.vendidos;
      }
    }
  }
  const semCusto = produtos
    .filter((x) => x.custo === null || !x.precoCheio)
    .map((x) => ({ id: x.id, codigo: x.codigo, nome: x.nome, vendidos: x.vendidos, falta: x.falta ?? (x.precoCheio ? "Sem custo" : "Sem preço") }))
    .sort((a, b) => b.vendidos - a.vendidos);
  return { alvo, itens: itens.sort((a, b) => b.vendidos - a.vendidos), semCusto, resumo };
}
