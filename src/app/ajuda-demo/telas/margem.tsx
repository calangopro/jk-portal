import { TelaDaMargem } from "@/app/admin/(painel)/margem/TelaDaMargem";
import type { TestesDePreco } from "@/lib/precos/dados";
import { propostaDeTeste, ultimaMudancaPorMes, type MesDeVenda } from "@/lib/precos/testes";
import { terminadoEm90, terminadoEm90ParaCima } from "@/lib/margem/calculo";
import { REGRAS_VAZIAS, type CoberturaDoCusto, type Parametros } from "@/lib/margem/calculo";
import type { FamiliaComProdutos } from "@/lib/margem/dados";
import type { Demo } from "../tipos";

/** Margem com custos e pesos inventados, redondos. */
const parametros: Parametros = { cotacao18k: 500, cotacao10k: 300,
  cotacaoPrata: 10,
  prataGramasPorMm: null,
  prataResto: null, taxa: 0.05, imposto: 0.1, frete: 0, embalagem: 10, margemMinima: 0.3,
  regras: {
    ...REGRAS_VAZIAS,
    gramasPorMm: { prata_950: { alianca: 1, anel: 1 }, ouro_18k: { alianca: 0.5, anel: null }, ouro_10k: { alianca: null, anel: null } },
    fatorDoModelo: { anatomica: 1.3, chanfrada: null, abaulada: null, fio_de_ouro: null, torcida: null },
    custoDaPedra: { "1,00": 0.03, "1,25": 0.04, "1,50": 0.05 },
    pedrasMeiaVolta: 15, pedrasVoltaCompleta: 40, brinde: 20, caixinha: 15, folga: 0.05,
  } };

const cobertura: CoberturaDoCusto = {
  total: 100,
  porOrigem: { regras: { produtos: 50, vendidos: 700 }, gravado: { produtos: 25, vendidos: 20 }, fixo: { produtos: 5, vendidos: 30 } },
  semCusto: { produtos: 20, vendidos: 250 },
  faltas: [
    { motivo: "semijoia", rotulo: "Semijoia: a JK ainda não passou o custo", produtos: 12, vendidos: 200, exemplos: ["Colar Exemplo Banhado a Ouro", "Brinco Exemplo Banhado a Ouro"] },
    { motivo: "sem_largura", rotulo: "Sem largura em mm no nome", produtos: 5, vendidos: 40, exemplos: ["Anel Exemplo de Prata"] },
    { motivo: "falta_gramas_por_mm", rotulo: "Falta as gramas por mm nas regras", produtos: 3, vendidos: 10, exemplos: ["Par de alianças Exemplo em Ouro 10k 4mm"] },
  ],
};

const familias: FamiliaComProdutos[] = [
  { codigo: "F01", material: "ouro_18k", tipo: "Par de alianças", largura: "4 mm", perfil: "Abaulada", gramas: 8, arosReferencia: "16 e 22", resto: 200, produtos: 12 },
  { codigo: "F02", material: "ouro_18k", tipo: "Par de alianças", largura: "6 mm", perfil: "Reta", gramas: 12, arosReferencia: "16 e 22", resto: 200, produtos: 8 },
  { codigo: "F03", material: "ouro_10k", tipo: "Par de alianças", largura: "4 mm", perfil: "Abaulada", gramas: 6, arosReferencia: "16 e 22", resto: 150, produtos: 10 },
  { codigo: "F04", material: "prata_com_ouro", tipo: "Par de alianças", largura: "5 mm", perfil: "Reta", gramas: null, arosReferencia: null, resto: null, produtos: 5 },
];

// Cartão 112: o antes e depois de preço, com três casos (subiu e a conversão caiu, margem no meio, sem custo).
const HOJE_DO_EXEMPLO = "2026-11-30";
const MESES_DO_EXEMPLO = ["2026-06", "2026-07", "2026-08", "2026-09", "2026-10", "2026-11"];
const serie = (pecas: number[], precos: (number | null)[], vis: number[]): MesDeVenda[] =>
  MESES_DO_EXEMPLO.map((mes, i) => ({ mes, pecas: pecas[i], receita: pecas[i] * (precos[i] ?? 0), pedidos: pecas[i], precoMediano: precos[i], praticadoMedio: null, diasComRetrato: 0, visualizacoes: vis[i] }));
const caso = (id: string, codigo: string, nome: string, precoHoje: number, custo: number | null, margem: number | null, meses: MesDeVenda[], precoDaMinima: number | null) => {
  const mudanca = ultimaMudancaPorMes(meses, HOJE_DO_EXEMPLO);
  const p = propostaDeTeste({ precoHoje, custo, margem, minima: 0.15, ideal: 0.25, precoDaMinima, mudanca });
  const sobe = p.tipo === "subir" || p.tipo === "subir_ate_minima";
  const arredonda = (v: number) => (sobe ? terminadoEm90ParaCima(v) : terminadoEm90(v));
  return { id, codigo, nome, vendidos90: meses.slice(-3).reduce((s, m) => s + m.pecas, 0), precoHoje, precoCheio: precoHoje, custo, margem, meses, mudanca, troca: null, resultado: null, proposta: { ...p, preco: p.alvo === null ? null : arredonda(p.alvo) } };
};
const testes: TestesDePreco = {
  meses: MESES_DO_EXEMPLO,
  ga4: null,
  retratoDesde: "2026-11-30",
  minima: 0.15,
  ideal: 0.25,
  produtos: [
    caso("t1", "10", "Par de alianças Exemplo em Prata 950 3mm + Anel Solitário Brinde", 404.9, 110, 0.31, serie([140, 151, 120, 60, 40, 30], [361, 361, 365, 405, 405, 404.9], [6200, 6000, 5500, 5000, 4300, 3900]), 299.9),
    caso("t2", "11", "Par de alianças Exemplo em Prata 950 2mm + Anel Solitário Brinde", 299.9, 95, 0.2, serie([60, 62, 70, 64, 66, 71], [299.9, 299.9, 299.9, 299.9, 299.9, 299.9], [3000, 3100, 3300, 3200, 3150, 3400]), 259.9),
    caso("t3", "12", "Anel solitário Exemplo", 189.9, null, null, serie([20, 18, 22, 25, 19, 24], [189.9, 189.9, 189.9, 189.9, 189.9, 189.9], [1500, 1400, 1600, 1700, 1500, 1650]), null),
  ],
};

const demo: Demo = {
  caminho: "/admin/margem",
  desenho: () => (
    <TelaDaMargem
      parametros={parametros}
      daLista={{ imposto: 0.06, frete: 25, embalagem: 10, taxa: { fracao: 0.0252, pedidos: 216 } }}
      familias={familias}
      cobertura={cobertura}
      medidas={[{ material: "ouro_18k", modelo: "reta", mediana: 0.5, produtos: 40 }, { material: "ouro_18k", modelo: "anatomica", mediana: 0.65, produtos: 30 }]}
      comCusto={80}
      total={100}
      hojePassa={{ n: 2, linhas: [
        { codigo: "1", nome: "Par de alianças Exemplo Um", direita: "30% de desconto hoje, máximo 20%. Margem hoje 15%" },
        { codigo: "2", nome: "Par de alianças Exemplo Dois", direita: "25% de desconto hoje, máximo 20%. Margem hoje 25%" },
      ] }}
      abaixo={{ n: 1, linhas: [{ codigo: "3", nome: "Anel Exemplo", direita: "Margem 20% (R$ 200,00)" }] }}
      exemplo={{
        produto: {
          margem: {
            custo: 110.55, detalhe: "4,57 g x R$ 15,00 (peso do produto) + R$ 25,00 de brinde + R$ 17,00 de caixinha", falta: null,
            reais: 160.2, fracao: 0.3, fracaoCheio: 0.356, descontoMaximo: 0.08, abaixo: false, descontoHoje: 0.11, fracaoHoje: 0.3, hojePassa: false,
            cpaMaximo: 160, cpaEmpate: 263.7, roasMinimo: 2.8, material: "prata_950", familia: null, gramas: 4.57, resto: null, custoFixo: null,
          },
          conta: {
            linhas: [
              { rotulo: "Peças", reais: 110.55, explica: "O custo de produção: metal, pedras, brinde e caixinha" },
              { rotulo: "Taxa do cartão e Pix", reais: 16.73, explica: "3,5% do preço mais R$ 0,99 por venda" },
              { rotulo: "Imposto", reais: 26.99, explica: "6,0% do preço" },
              { rotulo: "Frete", reais: 20, explica: "O que a JK paga de frete por venda, em média, já descontado o que o cliente paga" },
              { rotulo: "Embalagem", reais: 10, explica: "Média por venda" },
              { rotulo: "Anúncio", reais: 103.48, explica: "23,0% do preço: a parte do faturamento dos últimos 30 dias que foi para anúncio" },
            ],
            margem: { reais: 162.15, fracao: 0.36 },
          },
        },
      }}
      precos={{
        alvo: { alvo: 0.25, origem: "margem_ideal", sugestao: 0.22, minima: 0.15, anuncio: 0.15, anuncioReal: 0.23, anuncioEhMeta: true, equilibrio: 0.44, vendasNaSugestao: 1200 },
        resumo: { barato: { produtos: 1, vendidos: 300 }, bom: { produtos: 1, vendidos: 60 }, ideal: { produtos: 1, vendidos: 800 }, caro: { produtos: 1, vendidos: 6 }, prejuizo: { produtos: 0, vendidos: 0 }, abaixoDaMinima: { produtos: 1, vendidos: 300 } },
        semCusto: 20,
        itens: [
          { id: "a10", codigo: "10", foto: null, modelo: "Exemplo", url: null, nome: "Par de alianças Exemplo em Prata 950 3mm + Anel Solitário Brinde", vendidos: 800, precoCheio: 449.9, precoHoje: 399.9, precoPraticado: 399.9, margem: 0.3, margemCheio: 0.36, veredito: "ideal", prejuizo: false, abaixoDaMinima: false, precoIdeal: 439.9, diferenca: -10, regra: "margem", margemDoOuro: null, metal: null },
          { id: "a11", codigo: "11", foto: null, modelo: null, url: null, nome: "Par de alianças Exemplo em Prata 950 2mm + Anel Solitário Brinde", vendidos: 300, precoCheio: 199.9, precoHoje: null, precoPraticado: 199.9, margem: 0.14, margemCheio: null, veredito: "barato", prejuizo: false, abaixoDaMinima: true, precoIdeal: 299.9, diferenca: 100, regra: "margem", margemDoOuro: null, metal: null },
          { id: "a12", codigo: "12", foto: null, modelo: null, url: null, nome: "Par de alianças Exemplo em Prata 950 4mm + Anel Solitário Brinde", vendidos: 60, precoCheio: 319.9, precoHoje: null, precoPraticado: 319.9, margem: 0.29, margemCheio: null, veredito: "bom", prejuizo: false, abaixoDaMinima: true, precoIdeal: 349.9, diferenca: 30, regra: "margem", margemDoOuro: null, metal: null },
          { id: "a13", codigo: "13", foto: null, modelo: null, url: null, nome: "Par de alianças Exemplo em Prata 950 1,5mm + Anel Solitário Brinde", vendidos: 6, precoCheio: 499.9, precoHoje: null, precoPraticado: 499.9, margem: 0.49, margemCheio: null, veredito: "caro", prejuizo: false, abaixoDaMinima: false, precoIdeal: 329.9, diferenca: -170, regra: "margem", margemDoOuro: null, metal: null },
        ],
      }}
      testes={testes}
      hoje={HOJE_DO_EXEMPLO}
      semCusto={[
        { codigo: "4", nome: "Par de alianças Exemplo Três", direita: "Falta o custo" },
        { codigo: "5", nome: "Anel solitário Exemplo", direita: "Falta o custo" },
      ]}
    />
  ),
};
export default demo;
