/**
 * Confere a conta de margem e a leitura da planilha de custos do dono. Roda
 * sem banco e sem navegador:
 *   node --experimental-strip-types scripts/teste-margem.mts [planilha-do-dono.xlsx]
 *
 * Os números esperados são os MESMOS da planilha que foi para o dono em
 * 09/11/2026, conferidos lá com um avaliador de fórmulas: o painel e a
 * planilha não podem dar margens diferentes para a mesma peça.
 *
 * A fixture `custos-preenchida.xlsx` tem a estrutura da planilha do dono com
 * os casos chatos: porcentagem digitada sem o sinal, número como texto com
 * vírgula, código que virou número no Excel, "R$" na célula e texto rico.
 */
import { lerRespostaDaIa, textoDaDescricao, valeLer } from "../src/lib/margem/cravacao-ia.ts";
import { readFileSync } from "node:fs";
import {
  calcularMargem,
  chaveDaFamilia,
  comBrindeGratis,
  custoDoProduto,
  lerOpcoesDoItem,
  metaDeAnuncio,
  descontoMaximo,
  limiteDeAnuncio,
  margemNoPreco,
  taxaEfetiva,
  terminadoEm90,
  terminadoEm90ParaCima,
  type Familia,
  type Parametros,
} from "../src/lib/margem/calculo.ts";
import { lerXlsx } from "../src/lib/margem/ler-xlsx.ts";
import { custoDeFabrica, doEcommerce, vigenteEm, type DespesaComSetor } from "../src/lib/custos/fabrica.ts";
import { ehPlanilhaDePesos, lerPlanilhaDePesos, lerPlanilhaDoDono } from "../src/lib/margem/planilha-do-dono.ts";
import {
  coberturaDoCusto,
  gramasPorMmMedidas,
  larguraDoNome,
  lerNome,
  lerRegras,
  partesDoDetalhe,
  precoDoOuro,
  vereditoDoPreco,
  materialPeloNome,
  pecasDoNome,
  REGRAS_VAZIAS,
  type RegrasDeCusto,
  avaliarCatalogo,
  contaDoPreco,
  margemDepoisDoAnuncio,
  parametrosComMedias,
  margemAlvo,
  medianaPonderada,
  precoParaMargem,
  vereditoDaMargem,
  type ProdutoParaAvaliar,
  antecipacaoDoGateway,
  VENDAS_PARA_A_TAXA_MEDIDA,
} from "../src/lib/margem/calculo.ts";

let falhas = 0;
function confere(nome: string, ok: boolean, detalhe = "") {
  if (ok) console.log(`  ok  ${nome}`);
  else {
    falhas++;
    console.error(`  ERRO ${nome}${detalhe ? `\n       ${detalhe}` : ""}`);
  }
}
const perto = (a: number, b: number, tol = 0.0001) => Math.abs(a - b) <= tol;

const P: Parametros = {
  cotacao18k: 600,
  cotacao10k: 350,
  cotacaoPrata: 10,
  prataGramasPorMm: 0.95,
  prataResto: 30,
  taxa: 0.05,
  imposto: 0.06,
  frete: 25,
  embalagem: 10,
  margemMinima: 0.3,
};

console.log("Margem");

// 1. Os mesmos números da planilha do dono.
{
  const familias = new Map<string, Familia>([
    ["F01", { codigo: "F01", material: "ouro_18k", tipo: "Par", largura: "1 mm", perfil: "Reta", gramas: 5, arosReferencia: null, resto: 200 }],
  ]);
  const c = custoDoProduto({ material: "ouro_18k", familia: "F01", gramas: null, resto: null, custoFixo: null }, familias, P);
  confere("família: 5 g x 600 + 200 = 3.200", c.valor === 3200, String(c.valor));
  const m = margemNoPreco(2100, 3200, P);
  confere("margem a R$ 2.100 com custo 3.200 = -1.366", perto(m.reais, -1366, 0.01), String(m.reais));
  confere("margem % = -65,05%", perto(m.fracao, -0.6504762), String(m.fracao));
  confere("desconto máximo com prejuízo é zero", descontoMaximo(2100, 3200, P) === 0);

  const prata = calcularMargem(449.9, 399.9, 100, P);
  confere("prata 449,90 com custo 100: margem 58,99%", perto(prata.fracao, 0.5899333), String(prata.fracao));
  confere("prata: desconto máximo 49,14%", perto(prata.descontoMaximo, 0.4914124), String(prata.descontoMaximo));
  confere("prata: desconto de hoje 11,11%", perto(prata.descontoHoje!, 0.1111358), String(prata.descontoHoje));
  confere("prata: a promoção de hoje não passa do limite", prata.hojePassa === false);

  const apertada = calcularMargem(449.9, 199.9, 150, P);
  confere("promoção de 199,90 com custo 150 passa do limite", apertada.hojePassa === true);
}

// 1b. Limite de anúncio: a mesma margem, vista por quem compra mídia.
{
  // 449,90 com custo 100: líquido 400,41; empate 400,41 - 100 - 25 - 10 = 265,41; máximo 265,41 - 30% x 449,90 = 130,44.
  const l = limiteDeAnuncio(449.9, 100, P);
  confere("CPA de empate = 265,41", perto(l.cpaEmpate, 265.41, 0.01), String(l.cpaEmpate));
  confere("CPA máximo = 130,44 (mantém 30%)", l.cpaMaximo === 130.44, String(l.cpaMaximo));
  confere("ROAS mínimo = 3,45", perto(l.roasMinimo!, 3.449, 0.001), String(l.roasMinimo));
  confere("ROAS de empate = 1,70", perto(l.roasEmpate!, 1.695, 0.001), String(l.roasEmpate));
  const sem = limiteDeAnuncio(199.9, 150, P);
  confere("produto sem folga: CPA máximo negativo e sem ROAS", sem.cpaMaximo < 0 && sem.roasMinimo === null, String(sem.cpaMaximo));
  const m = calcularMargem(449.9, 399.9, 100, P);
  confere("a margem traz o limite no preço de HOJE (399,90)", m.anuncio.preco === 399.9);
}

// 1c. Taxa do gateway por partes e tarifa fixa por venda (cartão 77).
{
  const g = { cartao: 0.0349, pix: 0.0089, antecipacaoAoMes: 0.0249, fracaoAntecipada: 0.75, prazoMeses: 2, proporcaoCartao: 0.8 };
  // cartão efetivo = 3,49% + 0,75 x 2,49% x 2 = 7,225%; mistura 0,8 x 7,225% + 0,2 x 0,89% = 5,958%
  confere("taxa efetiva: 80% cartão com antecipação e 20% Pix = 5,958%", perto(taxaEfetiva(g)!, 0.05958, 1e-9), String(taxaEfetiva(g)));
  confere("sem nenhuma parte, a taxa efetiva é nula (vale a única)", taxaEfetiva({ ...g, cartao: null, pix: null }) === null && taxaEfetiva(undefined) === null);
  confere("só cartão e proporção vazia: tudo cartão", perto(taxaEfetiva({ cartao: 0.0349, pix: null, antecipacaoAoMes: null, fracaoAntecipada: null, prazoMeses: null, proporcaoCartao: null })!, 0.0349, 1e-9));
  confere("só Pix preenchido: tudo Pix", perto(taxaEfetiva({ cartao: null, pix: 0.0089, antecipacaoAoMes: null, fracaoAntecipada: null, prazoMeses: null, proporcaoCartao: null })!, 0.0089, 1e-9));
  confere("antecipação sem prazo não custa nada", perto(taxaEfetiva({ ...g, prazoMeses: null, proporcaoCartao: 1 })!, 0.0349, 1e-9));

  // 399,90 com custo 98,50, imposto 6%, frete 25, embalagem 10, tarifa 0,99:
  // líquido 399,90 x (1 - 5,958% - 6%) = 352,08; menos 0,99, 98,50, 25 e 10 = 217,59
  const Q: Parametros = { ...P, taxa: taxaEfetiva(g), tarifaFixa: 0.99 };
  const m = margemNoPreco(399.9, 98.5, Q);
  confere("Eternal Love a 399,90: margem R$ 217,59", perto(m.reais, 217.59, 0.01), String(m.reais));
  const sem = margemNoPreco(399.9, 98.5, { ...Q, tarifaFixa: null });
  confere("a tarifa fixa tira reais, não percentual (0,99)", perto(sem.reais - m.reais, 0.99, 0.01), String(sem.reais - m.reais));
  const antes = margemNoPreco(399.9, 98.5, P);
  confere("com taxa e tarifa de verdade a margem cai", m.reais < antes.reais + 1 && perto(antes.reais, 399.9 * (1 - 0.05 - 0.06) - 98.5 - 25 - 10, 0.01));
  // O desconto máximo conta a tarifa fixa junto do custo.
  const dm = descontoMaximo(399.9, 98.5, Q);
  const base = 399.9 * (1 - 0.05958 - 0.06 - 0.3);
  confere("desconto máximo inclui a tarifa fixa", perto(dm, 1 - (98.5 + 25 + 10 + 0.99) / base, 1e-6), String(dm));
  const l = limiteDeAnuncio(399.9, 98.5, Q);
  confere("CPA de empate = margem em reais", perto(l.cpaEmpate, 217.59, 0.01), String(l.cpaEmpate));
}

// 2. Exceção do produto vence a família; custo fixo vence tudo.
{
  const familias = new Map<string, Familia>([
    ["F01", { codigo: "F01", material: "ouro_18k", tipo: "Par", largura: "1 mm", perfil: "Reta", gramas: 5, arosReferencia: null, resto: 200 }],
  ]);
  const c = custoDoProduto({ material: "ouro_18k", familia: "F01", gramas: 4, resto: null, custoFixo: null }, familias, P);
  confere("gramas do produto (4 g) vencem as da família", c.valor === 4 * 600 + 200, String(c.valor));
  const f = custoDoProduto({ material: "ouro_18k", familia: "F01", gramas: 4, resto: null, custoFixo: 999 }, familias, P);
  confere("custo fixo vence tudo", f.valor === 999);
  const sem = custoDoProduto({ material: "ouro_10k", familia: null, gramas: 3, resto: null, custoFixo: null }, familias, { ...P, cotacao10k: null });
  confere("sem preço do grama do 10k, diz o que falta", sem.valor === null && sem.falta.includes("10k"), sem.falta ?? "");
  confere("sem linha nenhuma: 'Sem custo'", custoDoProduto(null, familias, P).falta === "Sem custo");
}

// 2b. Prata 950: grama x milímetro, sem lista de produtos.
{
  const sem = new Map<string, Familia>();
  const par = "Par de Alianças de Namoro em Prata 950 4mm + Anel Solitário Brinde";
  confere("'Prata 950' é prata_950", materialPeloNome(par) === "prata_950");
  confere("prata com ouro continua prata_com_ouro", materialPeloNome("Aliança de Prata com Fio de Ouro 6mm") === "prata_com_ouro");
  confere("prata banhada continua fora (semijoia)", materialPeloNome("Alianças Prata Banhadas a Ouro 4mm") === null);
  confere("largura '3,5mm' = 3,5", larguraDoNome("Laço Eterno em Prata 950 3,5mm") === 3.5);
  confere("par conta 2 peças, aliança sozinha 1", pecasDoNome(par) === 2 && pecasDoNome("Aliança de Namoro em Prata 950 3mm") === 1);

  // par de 4 mm: 2 x 4 x 0,95 = 7,6 g x R$ 10 + R$ 30 = R$ 106
  const c = custoDoProduto(null, sem, P, par);
  confere("par de 4 mm sem linha: 7,6 g x 10 + 30 = 106", c.valor === 106, String(c.valor) + " " + (c.detalhe ?? c.falta));
  const um = custoDoProduto(null, sem, P, "Aliança de Namoro em Prata 950 3mm + Anel Solitário Brinde");
  confere("aliança de 3 mm: 2,85 g x 10 + 30 = 58,50", um.valor === 58.5, String(um.valor));
  const pesada = custoDoProduto({ material: "prata_950", familia: null, gramas: 12, resto: 50, custoFixo: null }, sem, P, par);
  confere("peso e resto gravados no produto vencem a média", pesada.valor === 12 * 10 + 50, String(pesada.valor));
  const fixo = custoDoProduto({ material: null, familia: null, gramas: null, resto: null, custoFixo: 77 }, sem, P, par);
  confere("custo fixo continua vencendo", fixo.valor === 77);
  const corrente = custoDoProduto(null, sem, P, "Corrente Prata 3x1 2mm - 60cm");
  confere("corrente de prata não é calculada pela largura", corrente.valor === null && corrente.falta.includes("aliança"), corrente.falta ?? "");
  const semMm = custoDoProduto(null, sem, P, "Anel Solitário de Prata - Modelo Roma");
  confere("anel sem mm no nome pede o peso", semMm.valor === null && semMm.falta.includes("largura"), semMm.falta ?? "");
  const semCot = custoDoProduto(null, sem, { ...P, cotacaoPrata: null }, par);
  confere("sem preço do grama da prata, diz o que falta", semCot.falta === "Falta o preço do grama da prata 950", semCot.falta ?? "");
  const semGmm = custoDoProduto(null, sem, { ...P, prataGramasPorMm: null }, par);
  confere("sem gramas por mm, diz o que falta", semGmm.falta === "Falta as gramas por mm da aliança de prata 950" && semGmm.motivo === "falta_gramas_por_mm", semGmm.falta ?? "");
  const semResto = custoDoProduto(null, sem, { ...P, prataResto: null }, par);
  confere("resto vazio conta zero: 76", semResto.valor === 76, String(semResto.valor));
  confere("sem nome, prata sem linha fica 'Sem custo'", custoDoProduto(null, sem, P).falta === "Sem custo");
  confere("prata 950 não vira família de ouro", chaveDaFamilia(par) === null);
}


// 2c. Regras de custo das peças, lendo o nome (cartão 82).
{
  const sem = new Map<string, Familia>();
  const R: RegrasDeCusto = {
    ...REGRAS_VAZIAS,
    gramasPorMm: { prata_950: { alianca: 1, anel: 0.8 }, ouro_18k: { alianca: 0.5, anel: null }, ouro_10k: { alianca: null, anel: null } },
    fatorDoModelo: { anatomica: 1.3, chanfrada: null, abaulada: null, fio_de_ouro: null },
    custoDaPedra: { "1,00": 0.035, "1,25": 0.039, "1,50": 0.045 },
    pedrasMeiaVolta: 16,
    pedrasVoltaCompleta: 40,
    brinde: 25,
    caixinha: 17,
    folga: 0.05,
  };
  const Q: Parametros = { ...P, cotacaoPrata: 14, cotacao18k: 700, prataGramasPorMm: null, prataResto: null, regras: R };

  // Leitura do nome.
  const l = lerNome("Par de Alianças de Namoro em Prata 950 4mm + Anel Solitário Brinde");
  confere("nome: par de aliança de prata, 4 mm, com brinde", l.tipo === "alianca" && l.pecas === 2 && l.largura === 4 && l.comBrinde && l.material === "prata_950", JSON.stringify(l));
  confere("nome: '+ Anel Solitário Diamond' também é brinde", lerNome("Par de Alianças de Namoro Sunshine em Prata 950 2mm + Anel Solitário Diamond").comBrinde);
  confere("nome: anel solitário sozinho é anel, sem brinde", (() => { const x = lerNome("Anel Solitário de Prata 950 2mm"); return x.tipo === "anel" && !x.comBrinde; })());
  confere("nome: anatômica e meia volta", (() => { const x = lerNome("Aliança Anatômica Cravejada em Ouro 18k 3mm"); return x.modelo === "anatomica" && x.pedras === "meia_volta" && x.pecas === 1; })());
  confere("nome: volta completa", lerNome("Aliança Volta Completa de Zircônia em Prata 950 2mm").pedras === "volta_completa");
  confere("nome: sem modelo conta como reta, sem dizer", (() => { const x = lerNome("Aliança de Namoro em Prata 950 3mm"); return x.modelo === "reta" && !x.modeloNoNome; })());
  confere("nome: a largura é a de antes do '+'", lerNome("Par de Alianças em Prata 950 + Anel 2mm").largura === null);

  // Par de prata de 4 mm: 2 x 4 x 1 = 8 g x 14 = 112; folga 5% de 112 = 5,60; brinde 25; caixinha 17 = 159,60.
  const par = custoDoProduto(null, sem, Q, "Par de Alianças de Namoro em Prata 950 4mm + Anel Solitário Brinde");
  confere("par de prata 4 mm: 112 + 5,60 de folga + 25 + 17 = 159,60", par.valor === 159.6 && par.origem === "regras", `${par.valor} ${par.detalhe ?? par.falta}`);
  confere("o detalhe mostra a folga", (par.detalhe ?? "").includes("5% de folga"), par.detalhe ?? "");

  // Anel de prata de 2 mm sem brinde: 2 x 0,8 = 1,6 g x 14 = 22,40 + 5% = 23,52. Anel não leva caixinha.
  const anel = custoDoProduto(null, sem, Q, "Anel Solitário de Prata 950 2mm");
  confere("anel de prata 2 mm usa as gramas do anel, sem caixinha: 23,52", anel.valor === 23.52, `${anel.valor} ${anel.detalhe}`);

  // Ouro 18k anatômica cravejada, uma peça de 3 mm, sem peso gravado:
  // 3 x 0,5 x 1,3 = 1,95 g x 700 = 1.365; pedras 16 x 0,045 = 0,72; folga 5% de 1.365,72 = 68,286; caixinha 17 = 1.451,01
  const ouro = custoDoProduto({ material: "ouro_18k", familia: null, gramas: null, resto: null, custoFixo: null }, sem, Q, "Aliança Anatômica Cravejada em Ouro 18k 3mm");
  confere("ouro sem peso, anatômica cravejada: 1.451,01", ouro.valor === 1451.01, `${ouro.valor} ${ouro.detalhe ?? ouro.falta}`);

  // Ouro com peso do Carlos (4 g): sem folga no ouro. 4 x 700 = 2.800 + brinde 25 + caixinha 17 = 2.842
  const carlos = custoDoProduto({ material: "ouro_18k", familia: null, gramas: 4, resto: null, custoFixo: null }, sem, Q, "Par de Alianças em Ouro 18k 3mm Reta + Anel Solitário Brinde");
  confere("peso gravado vence as regras, sem folga no ouro: 2.842", carlos.valor === 2842 && carlos.origem === "gravado", `${carlos.valor} ${carlos.detalhe}`);
  confere("com resto gravado, brinde e caixinha não somam de novo", custoDoProduto({ material: "ouro_18k", familia: null, gramas: 4, resto: 100, custoFixo: null }, sem, Q, "Par de Alianças em Ouro 18k 3mm + Anel Solitário Brinde").valor === 2900);
  confere("custo fixo continua vencendo tudo", custoDoProduto({ material: null, familia: null, gramas: null, resto: null, custoFixo: 50 }, sem, Q, "Par de Alianças em Prata 950 4mm").origem === "fixo");

  // Faltas com motivo.
  const semi = custoDoProduto(null, sem, Q, "Colar Semijoia Riviera Banhada a Ouro 18k");
  confere("semijoia: falta com motivo", semi.valor === null && semi.motivo === "semijoia", semi.falta ?? "");
  const dez = custoDoProduto(null, sem, Q, "Par de Alianças em Ouro 10k 4mm");
  confere("ouro 10k sem gramas por mm: falta", dez.motivo === "falta_gramas_por_mm", dez.falta ?? "");
  const pco = custoDoProduto({ material: "prata_com_ouro", familia: null, gramas: null, resto: null, custoFixo: null }, sem, Q, "Par de Alianças Prata com Ouro para Casamento 6mm");
  confere("prata com ouro sem peso: falta com motivo próprio", pco.motivo === "prata_com_ouro", pco.falta ?? "");
  const corrente = custoDoProduto(null, sem, Q, "Corrente Prata 2 Fios - 40cm");
  confere("corrente: não é aliança nem anel", corrente.motivo === "nao_e_alianca_nem_anel");
  const caixa = custoDoProduto(null, sem, Q, "Caixinha para Alianças");
  confere("caixinha à venda: sem material", caixa.motivo === "sem_material");

  // Regra vazia não vira zero escondido: o aviso sai no detalhe.
  const semBrinde = custoDoProduto(null, sem, { ...Q, regras: { ...R, brinde: null } }, "Par de Alianças em Prata 950 4mm + Anel Solitário Brinde");
  confere("brinde vazio: não soma e avisa no detalhe", semBrinde.valor === 134.6 && (semBrinde.detalhe ?? "").includes("brinde sem valor"), `${semBrinde.valor} ${semBrinde.detalhe}`);
  const semFator = custoDoProduto(null, sem, { ...Q, regras: { ...R, fatorDoModelo: { ...R.fatorDoModelo, anatomica: null } } }, "Aliança Anatômica em Prata 950 3mm");
  confere("modelo sem fator conta como reta e diz isso", semFator.valor === 61.1 && (semFator.detalhe ?? "").includes("conta como reta"), `${semFator.valor} ${semFator.detalhe}`);

  // lerRegras: só número válido, o resto fica vazio.
  const lidas = lerRegras({ gramasPorMm: { prata_950: { alianca: "1", anel: -2 } }, folga: 1.5, brinde: 25, lixo: true });
  confere("lerRegras: texto, negativo e folga >= 100% ficam vazios", lidas.gramasPorMm.prata_950.alianca === null && lidas.gramasPorMm.prata_950.anel === null && lidas.folga === null && lidas.brinde === 25);
  confere("lerRegras de nada dá as regras vazias", JSON.stringify(lerRegras(null)) === JSON.stringify(REGRAS_VAZIAS));

  // Cobertura.
  const cob = coberturaDoCusto([
    { nome: "A", vendidos: 10, custo: par },
    { nome: "B", vendidos: 3, custo: carlos },
    { nome: "C", vendidos: 7, custo: semi },
    { nome: "D", vendidos: 1, custo: dez },
    { nome: "E", vendidos: 0, custo: custoDoProduto(null, sem, Q, "Colar Semijoia Outro Banhado") },
  ]);
  confere("cobertura: 1 pelas regras, 1 gravado, 3 sem custo", cob.porOrigem.regras.produtos === 1 && cob.porOrigem.gravado.produtos === 1 && cob.semCusto.produtos === 3);
  confere("cobertura: o motivo que mais vende vem primeiro", cob.faltas[0].motivo === "semijoia" && cob.faltas[0].produtos === 2 && cob.faltas[0].exemplos[0] === "C", JSON.stringify(cob.faltas));

  // Gramas por mm medidas nos pesos gravados.
  const medidas = gramasPorMmMedidas([
    ...[3, 4, 5, 6, 7].map((mm) => ({ nome: `Par de Alianças em Ouro 18k ${mm}mm Reta`, material: "ouro_18k" as const, gramas: mm * 2 * 0.56 })),
    { nome: "Par de Alianças em Ouro 18k 3mm Anatômica", material: "ouro_18k" as const, gramas: 4.5 },
  ]);
  confere("medidas: mediana da reta 0,56 g/mm, grupo com menos de 5 fica de fora", medidas.length === 1 && medidas[0].mediana === 0.56 && medidas[0].produtos === 5, JSON.stringify(medidas));
}

// 3. Preço de vitrine em ,90, sem erro de ponto flutuante.
confere("359,92 vira 359,90", terminadoEm90(359.92) === 359.9);
confere("359,90 continua 359,90", terminadoEm90(359.9) === 359.9);
confere("360,40 vira 359,90 (nunca sobe)", terminadoEm90(360.4) === 359.9);
confere("1.549,90 x 0,8 = 1.239,92 vira 1.239,90", terminadoEm90(1549.9 * 0.8) === 1239.9);
confere("para cima: 359,92 vira 360,90", terminadoEm90ParaCima(359.92) === 360.9);
confere("para cima: 359,90 continua 359,90", terminadoEm90ParaCima(359.9) === 359.9);

// 4. Família de produto novo pelo nome, como na planilha.
{
  const k = chaveDaFamilia("Par de Alianças de Casamento em Ouro 18k 1mm Reta");
  confere("nome vira família (ouro 18k, par, 1 mm, reta)", JSON.stringify(k) === JSON.stringify({ material: "ouro_18k", tipo: "Par", largura: "1 mm", perfil: "Reta" }), JSON.stringify(k));
  confere("semijoia banhada não é ouro", chaveDaFamilia("Brinco Banhado a Ouro 18k 3mm") === null);
}

// 5. A planilha preenchida.
{
  const pasta = await lerXlsx(new Uint8Array(readFileSync(new URL("./fixtures/custos-preenchida.xlsx", import.meta.url))));
  const r = lerPlanilhaDoDono(pasta);
  confere("preço do grama 18k = 600", r.parametros.cotacao18k === 600);
  confere("'350,50' em texto vira 350,5", r.parametros.cotacao10k === 350.5, String(r.parametros.cotacao10k));
  confere("taxa digitada '5' vira 5%", r.parametros.taxa === 0.05, String(r.parametros.taxa));
  confere("imposto 0,06 fica 6%", r.parametros.imposto === 0.06);
  confere("embalagem vazia não entra", !("embalagem" in r.parametros));
  confere("só as famílias preenchidas entram (F01, F03)", r.familias.map((f) => f.codigo).join() === "F01,F03", r.familias.map((f) => f.codigo).join());
  confere("F01: 2,5 g, aros '16 e 22', resto 150", JSON.stringify(r.familias[0]) === JSON.stringify({ codigo: "F01", gramas: 2.5, arosReferencia: "16 e 22", resto: 150 }), JSON.stringify(r.familias[0]));
  confere("F03: '3,2' vira 3,2 g e aro 18 vira texto", r.familias[1].gramas === 3.2 && r.familias[1].arosReferencia === "18");
  confere("ouro: só o produto com exceção (77, que virou número no Excel)", JSON.stringify(r.ouro) === JSON.stringify([{ trayId: "77", gramas: 4.1, resto: null }]), JSON.stringify(r.ouro));
  confere("prata: 217 = 98,50 e 1333 = 'R$ 80,00'", JSON.stringify(r.fixos) === JSON.stringify([{ trayId: "217", custo: 98.5 }, { trayId: "1333", custo: 80 }]), JSON.stringify(r.fixos));
}

// 5b. A planilha de pesos por produto (formato do Carlos).
{
  const pasta = {
    Referencias_A: {
      1: { A: "Referência", B: "ID do produto", C: "Peso do ouro (g)", D: "Valor de venda" },
      2: { A: "JK2835A", B: 99, C: 4, D: 7000 },
      3: { A: "JK2847A", B: "115", C: "5,5", D: 8750 },
      4: { A: "JK0000A", B: 120, C: null, D: 0 },
      5: { A: "JK9999A", B: 121, C: -2, D: 0 },
    },
    Referencias_R: {
      1: { A: "Referência", B: "ID do produto", C: "Peso do ouro (g)", D: "Valor de venda" },
      2: { A: "JK2834R", B: 97, C: 1.6, D: 2800 },
    },
    Outra: { 1: { A: "Qualquer coisa" } },
  };
  confere("reconhece a planilha de pesos", ehPlanilhaDePesos(pasta as never));
  const r = lerPlanilhaDePesos(pasta as never);
  confere(
    "lê as duas abas, número e texto, pula vazio",
    JSON.stringify(r.ouro) === JSON.stringify([{ trayId: "99", gramas: 4, resto: null }, { trayId: "115", gramas: 5.5, resto: null }, { trayId: "97", gramas: 1.6, resto: null }]),
    JSON.stringify(r.ouro),
  );
  confere("peso negativo vira aviso", r.avisos.length === 1 && r.avisos[0].includes("121"), r.avisos.join(" | "));
  confere("não mexe em parâmetros nem famílias", Object.keys(r.parametros).length === 0 && r.familias.length === 0);
  const dono = await lerXlsx(new Uint8Array(readFileSync(new URL("./fixtures/custos-preenchida.xlsx", import.meta.url))));
  confere("a planilha do dono não é planilha de pesos", !ehPlanilhaDePesos(dono));
}

// 5b. Veredito de preço (cartão 85): barato, bom, ideal ou caro.
{
  confere("mediana pesada pelas vendas", medianaPonderada([{ fracao: 0.3, vendidos: 1 }, { fracao: 0.5, vendidos: 10 }, { fracao: 0.7, vendidos: 2 }]) === 0.5);
  // Um campeão de vendas não decide sozinho: 70 vendas a 70% contra 3 x 20 a 50% (com o peso cheio daria 70%).
  confere("peso pela raiz: o campeão não puxa a mediana sozinho", medianaPonderada([{ fracao: 0.7, vendidos: 70 }, { fracao: 0.5, vendidos: 20 }, { fracao: 0.5, vendidos: 20 }, { fracao: 0.5, vendidos: 20 }]) === 0.5);
  confere("mediana sem vendas é nula", medianaPonderada([{ fracao: 0.4, vendidos: 0 }]) === null);

  // Margem mínima gravada vence a sugestão do catálogo.
  const comMinima = margemAlvo({ margemIdeal: 0.4, margemMinima: 0.3, margens: [{ fracao: 0.36, vendidos: 100 }], faturamento: 1000, anuncio: 0.23, fixo: 440 });
  confere("margem ideal gravada vira o alvo", comMinima.alvo === 0.4 && comMinima.origem === "margem_ideal");
  confere("a mínima é só o piso, vem ao lado", comMinima.minima === 0.3);
  const soMinima = margemAlvo({ margemIdeal: null, margemMinima: 0.3, margens: [{ fracao: 0.36, vendidos: 100 }], faturamento: null, anuncio: null, fixo: null });
  confere("só com a mínima, o alvo segue sendo a sugestão (a mínima não vira alvo)", soMinima.alvo === 0.36 && soMinima.origem === "catalogo");
  confere("a sugestão vem junto, para comparar", comMinima.sugestao === 0.36);
  confere("ponto de equilíbrio = fixo / faturamento", perto(comMinima.equilibrio!, 0.44, 1e-9));
  confere("o anúncio passa adiante", comMinima.anuncio === 0.23);
  const sugerido = margemAlvo({ margemIdeal: null, margemMinima: null, margens: [{ fracao: 0.574, vendidos: 30 }, { fracao: 0.4, vendidos: 5 }], faturamento: null, anuncio: null, fixo: null });
  confere("sem mínima, o alvo é a mediana do catálogo, arredondada", sugerido.alvo === 0.57 && sugerido.origem === "catalogo");
  confere("sem faturamento, sem ponto de equilíbrio", sugerido.equilibrio === null);
  const poucas = margemAlvo({ margemIdeal: null, margemMinima: null, margens: [{ fracao: 0.5, vendidos: 3 }], faturamento: null, anuncio: null, fixo: null });
  confere("com poucas vendas não sugere nada", poucas.alvo === null && poucas.origem === null);

  // Faixas: barato < alvo-8, bom < alvo-2, ideal até alvo+8, caro acima.
  confere("47% contra 55% é bom (na beira)", vereditoDaMargem(0.47, 0.55) === "bom");
  confere("46,9% contra 55% é barato", vereditoDaMargem(0.469, 0.55) === "barato");
  confere("53% contra 55% é ideal", vereditoDaMargem(0.53, 0.55) === "ideal");
  confere("63% contra 55% é ideal (na beira)", vereditoDaMargem(0.63, 0.55) === "ideal");
  confere("63,1% contra 55% é caro", vereditoDaMargem(0.631, 0.55) === "caro");

  // Preço para a margem: volta a dar a margem pedida (ou um pouco mais, pelo ,90).
  const pi = precoParaMargem(100, P, 0.5)!;
  confere("preço ideal termina em ,90", Math.round(pi * 100) % 100 === 90, String(pi));
  confere("preço ideal dá pelo menos a margem pedida", margemNoPreco(pi, 100, P).fracao >= 0.5 && margemNoPreco(pi - 1, 100, P).fracao < 0.5, String(pi));
  confere("margem impossível dá nulo", precoParaMargem(100, P, 0.95) === null);

  // O catálogo inteiro.
  const prod = (id: string, precoCheio: number | null, custo: number | null, vendidos: number, precoHoje: number | null = null): ProdutoParaAvaliar => ({
    id, codigo: id, nome: `Produto ${id}`, categoria: "Alianças", precoCheio, precoHoje: precoHoje ?? precoCheio, custo, falta: custo === null ? "Sem largura" : null, vendidos,
  });
  const Q: Parametros = { ...P, margemMinima: null, anuncio: 0.23 };
  const a = avaliarCatalogo(
    [prod("a", 400, 100, 50), prod("b", 200, 100, 5), prod("c", 900, 100, 3, 700), prod("d", 300, null, 40), prod("e", null, 50, 1)],
    Q,
    { faturamento: 10000, fixo: 4400 },
  );
  const por = (id: string) => a.itens.find((i) => i.id === id)!;
  confere("o alvo sai do produto que mais vende, depois do anúncio", a.alvo.alvo === Math.round(margemDepoisDoAnuncio(400, 100, Q).fracao * 100) / 100, String(a.alvo.alvo));
  confere("o que mais vende fica ideal", por("a").veredito === "ideal");
  confere("a margem do item já desconta o anúncio", perto(por("a").margem, margemNoPreco(400, 100, Q).fracao - 0.23, 1e-9));
  confere("margem negativa depois do anúncio fica barato e marca que não paga o anúncio", por("b").veredito === "barato" && por("b").margem < 0 && por("b").prejuizo);
  confere("margem alta fica caro, com o preço ideal abaixo do cheio", por("c").veredito === "caro" && por("c").diferenca! < 0);
  confere("promoção: o veredito usa o preço de hoje, e o riscado aparece ao lado", por("c").precoHoje === 700 && por("c").precoPraticado === 700 && por("c").margemCheio! > por("c").margem);
  confere("sem custo e sem preço vão para a lista à parte", a.semCusto.map((s) => s.id).join(",") === "d,e", a.semCusto.map((s) => s.id).join(","));
  confere("resumo conta produtos e vendas", a.resumo.ideal.produtos === 1 && a.resumo.ideal.vendidos === 50 && a.resumo.caro.produtos === 1);
  // Abaixo da mínima: o piso marca o produto, sem mudar o veredito.
  const comPiso = avaliarCatalogo([prod("a", 400, 100, 50), prod("b", 200, 100, 5)], { ...Q, margemMinima: 0.3, margemIdeal: 0.4 }, { faturamento: null, fixo: null });
  const pb = comPiso.itens.find((i) => i.id === "b")!;
  confere("o alvo é a ideal, não a mínima", comPiso.alvo.alvo === 0.4);
  confere("produto abaixo do piso vem marcado e contado", pb.abaixoDaMinima && comPiso.resumo.abaixoDaMinima.produtos >= 1);
  const semAlvo = avaliarCatalogo([prod("a", 400, 100, 2)], Q, { faturamento: null, fixo: null });
  confere("sem alvo, ninguém ganha veredito", semAlvo.alvo.alvo === null && semAlvo.itens.length === 0);
}

// 5c. Margem depois do anúncio: uma definição só (cartão 89).
{
  const Q: Parametros = { ...P, anuncio: 0.23 };
  const antes = margemNoPreco(400, 100, Q);
  const depois = margemDepoisDoAnuncio(400, 100, Q);
  confere("depois do anúncio tira 23% do preço", perto(depois.reais, antes.reais - 92, 0.01), `${antes.reais} ${depois.reais}`);
  confere("sem anúncio, depois = antes", margemDepoisDoAnuncio(400, 100, P).reais === margemNoPreco(400, 100, P).reais);
  const conta = contaDoPreco(400, 100, { ...Q, tarifaFixa: 0.99 });
  const soma = conta.linhas.reduce((s, l) => s + l.reais, 0);
  confere("a conta aberta fecha: preço menos as linhas dá a margem", perto(400 - soma, conta.margem.reais, 0.02), `${400 - soma} ${conta.margem.reais}`);
  confere("a conta tem a linha do anúncio", conta.linhas.some((l) => l.rotulo === "Anúncio" && perto(l.reais, 92, 0.01)));
  // O desconto máximo leva o anúncio: com ele, sobra menos espaço para desconto.
  confere("desconto máximo encolhe com o anúncio", descontoMaximo(400, 100, Q) < descontoMaximo(400, 100, P));
  const m = calcularMargem(400, null, 100, { ...Q, margemMinima: 0.3 });
  confere("abaixo do mínimo compara a margem depois do anúncio", m.abaixoDoMinimo === depois.fracao < 0.3 && m.depois.fracao === depois.fracao);
  // O preço ideal com anúncio deixa a margem pedida depois do anúncio.
  const pi = precoParaMargem(100, Q, 0.3)!;
  confere("preço ideal conta o anúncio", margemDepoisDoAnuncio(pi, 100, Q).fracao >= 0.3 && margemDepoisDoAnuncio(pi - 1, 100, Q).fracao < 0.3, String(pi));
  // O anúncio chega pelos parâmetros efetivos e não precisa de campo.
  const { efetivos } = parametrosComMedias({ ...P, imposto: null }, { imposto: 0.06, frete: null, embalagem: null, anuncio: 0.23 });
  confere("parâmetros efetivos trazem o anúncio medido", efetivos.anuncio === 0.23);
  // Meta de anúncio (cartão 94): quando existe, a conta usa a meta, e o medido fica para comparar.
  const comMeta = parametrosComMedias({ ...P, anuncioMeta: 0.15 }, { imposto: null, frete: null, embalagem: null, anuncio: 0.23 }).efetivos;
  confere("com meta, o anúncio da conta é a meta", comMeta.anuncio === 0.15 && comMeta.anuncioMedido === 0.23);
  const semMeta = parametrosComMedias({ ...P, anuncioMeta: null }, { imposto: null, frete: null, embalagem: null, anuncio: 0.23 }).efetivos;
  confere("sem meta, vale o medido", semMeta.anuncio === 0.23);
}

// 5d. Custos por setor e custo de fábrica por peça (cartão 93).
{
  const v = (de: string | null, ate: string | null, ativo = true) => ({ ativo, vigenteDe: de, vigenteAte: ate });
  confere("sem vigência vale sempre", vigenteEm(v(null, null), "2026-11"));
  confere("vale até o mês de fim, inclusive", vigenteEm(v(null, "2026-12-01"), "2026-12") && !vigenteEm(v(null, "2026-12-01"), "2027-01"));
  confere("só vale a partir do mês de início", !vigenteEm(v("2027-01-01", null), "2026-12") && vigenteEm(v("2027-01-01", null), "2027-01"));
  confere("desativado não vale", !vigenteEm(v(null, null, false), "2026-11"));

  const d = (setor: "ecommerce" | "fabrica", valor: number, categoria = "pessoal", ate: string | null = null, tipo: "mensal" | "por_pedido" = "mensal"): DespesaComSetor =>
    ({ setor, valor, categoria, tipo, ativo: true, vigenteDe: null, vigenteAte: ate });
  const despesas = [d("fabrica", 60000), d("fabrica", 15000, "estrutura"), d("fabrica", 9000, "pessoal", "2026-10-01"), d("ecommerce", 20000), d("ecommerce", 3000, "pessoal", "2026-11-01")];
  confere("e-commerce em novembro: só o setor dele e o que vale", doEcommerce(despesas, "2026-11").length === 2);
  confere("e-commerce em dezembro: quem saiu em novembro sai da conta", doEcommerce(despesas, "2026-12").length === 1);

  const producao = [
    { mes: "2026-11-01", pecasLojas: 100, pecasSite: 0 }, // mês corrente, pela metade: não entra
    { mes: "2026-10-01", pecasLojas: 1800, pecasSite: 200 },
    { mes: "2026-09-01", pecasLojas: 1700, pecasSite: 300 },
    { mes: "2026-08-01", pecasLojas: 1600, pecasSite: 400 },
    { mes: "2026-07-01", pecasLojas: 9000, pecasSite: 9000 }, // fora dos 3 meses
  ];
  const f = custoDeFabrica(despesas, producao, "2026-11-20");
  confere("custo do mês: só a fábrica que vale (60 mil + 15 mil)", f.custoMes === 75000, String(f.custoMes));
  confere("peças: média dos 3 meses fechados, sem o mês corrente", f.pecasMes === 2000 && f.meses.join(",") === "2026-08,2026-09,2026-10", `${f.pecasMes} ${f.meses}`);
  confere("custo por peça = custo do mês ÷ peças", f.porPeca === 37.5, String(f.porPeca));
  confere("parte do site = peças do site ÷ total", perto(f.parteDoSite!, 900 / 6000, 1e-9));
  confere("as peças do site carregam só a parte delas", perto(f.pecasDoSiteNoMes!, 37.5 * 2000 * 0.15, 0.01), String(f.pecasDoSiteNoMes));
  // Rateio (cartão 94): expedição e escritório não entram na peça; o site paga a fração dele no custo fixo.
  const comRateio = [...despesas, { ...d("fabrica", 20000), rateio: "proporcional" as const }];
  const fr2 = custoDeFabrica(comRateio, producao, "2026-11-20");
  confere("o proporcional não muda o custo por peça", fr2.porPeca === 37.5 && fr2.custoProporcional === 20000 && fr2.custoDePeca === 75000, `${fr2.porPeca} ${fr2.custoProporcional}`);
  confere("o site paga a fração dele do proporcional (15% de R$ 20 mil)", perto(fr2.doSiteNoMes!, 3000, 0.01), String(fr2.doSiteNoMes));
  confere("sem produção, sem custo por peça", custoDeFabrica(despesas, [], "2026-11-20").porPeca === null);

  // O custo de fábrica entra no produto, vezes as peças, sem folga.
  const Q: Parametros = { ...P, cotacaoPrata: 15, prataGramasPorMm: null, prataResto: null, regras: { ...REGRAS_VAZIAS, gramasPorMm: { ...REGRAS_VAZIAS.gramasPorMm, prata_950: { alianca: 0.8, anel: null } }, folga: 0.05 } };
  const sem = custoDoProduto(null, new Map(), Q, "Par de Alianças de Namoro em Prata 950 3mm");
  const com = custoDoProduto(null, new Map(), { ...Q, fabricaPorPeca: 37.5 }, "Par de Alianças de Namoro em Prata 950 3mm");
  confere("par: soma 2 peças de fábrica, sem folga em cima", perto(com.valor! - sem.valor!, 75, 0.01), `${sem.valor} ${com.valor}`);
  confere("o detalhe diz a fábrica", (com.detalhe ?? "").includes("de fábrica (2 peças"), com.detalhe ?? "");
  const unit = custoDoProduto(null, new Map(), { ...Q, fabricaPorPeca: 37.5 }, "Aliança de Namoro em Prata 950 3mm");
  const unitSem = custoDoProduto(null, new Map(), Q, "Aliança de Namoro em Prata 950 3mm");
  confere("unitária: 1 peça de fábrica", perto(unit.valor! - unitSem.valor!, 37.5, 0.01));
  const fixo = custoDoProduto({ material: null, familia: null, gramas: null, resto: null, custoFixo: 50 }, new Map(), { ...Q, fabricaPorPeca: 37.5 }, "Colar Exemplo Banhado a Ouro");
  confere("custo fixo (semijoia comprada pronta) não leva fábrica", fixo.valor === 50);
}

// 5e. Solitário com nome custa mais que o de brinde (cartão 95).
{
  const b = lerNome("Par de Alianças de Namoro em Prata 950 3mm + Anel Solitário Brinde");
  confere("brinde: sem nome, um solitário", b.comBrinde && b.solitarioNome === null && b.solitarios === 1);
  const r = lerNome("Par de Alianças de Namoro em Prata 950 2mm + Anel Solitário Roma");
  confere("Roma: com nome", r.solitarioNome === "roma" && r.solitarios === 1);
  const dois = lerNome("PERSONALIZADO - Par de Alianças de Prata + 2 Anéis Solitário Forever para Namoro e Compromisso - 3mm");
  confere("dois solitários Forever", dois.solitarioNome === "forever" && dois.solitarios === 2, JSON.stringify(dois));
  const sem = lerNome("Par de Alianças de Namoro em Prata 950 3mm");
  confere("sem anel junto", !sem.comBrinde && sem.solitarios === 0);

  const R: RegrasDeCusto = { ...REGRAS_VAZIAS, gramasPorMm: { ...REGRAS_VAZIAS.gramasPorMm, prata_950: { alianca: 0.8, anel: null } }, brinde: 25, caixinha: 17, solitarioLarguraMm: 2, solitarioPedra: 1, folga: null };
  const Q: Parametros = { ...P, cotacaoPrata: 15, prataGramasPorMm: null, prataResto: null, regras: R, fabricaPorPeca: 30 };
  const comBrinde = custoDoProduto(null, new Map(), Q, "Par de Alianças de Namoro em Prata 950 2mm + Anel Solitário Brinde");
  const comRoma = custoDoProduto(null, new Map(), Q, "Par de Alianças de Namoro em Prata 950 2mm + Anel Solitário Roma");
  // Roma: 2 mm x 0,8 g x R$ 15 = R$ 24 + pedra R$ 1 + fábrica R$ 30 = R$ 55, contra R$ 25 do brinde.
  confere("Roma custa a peça de prata, a pedra e a fábrica no lugar do brinde", perto(comRoma.valor! - comBrinde.valor!, 55 - 25, 0.01), `${comBrinde.valor} ${comRoma.valor}`);
  confere("o detalhe diz o solitário", (comRoma.detalhe ?? "").includes("solitário Roma"), comRoma.detalhe ?? "");
  const semLargura = custoDoProduto(null, new Map(), { ...Q, regras: { ...R, solitarioLarguraMm: null } }, "Par de Alianças de Namoro em Prata 950 2mm + Anel Solitário Roma");
  confere("sem largura do solitário, conta como brinde e avisa", semLargura.valor === comBrinde.valor && (semLargura.detalhe ?? "").includes("contou como brinde"), semLargura.detalhe ?? "");
}

// 5f. Pedras lidas da descrição, quando o nome não diz (cartão 96).
{
  const R: RegrasDeCusto = { ...REGRAS_VAZIAS, gramasPorMm: { ...REGRAS_VAZIAS.gramasPorMm, prata_950: { alianca: 0.82, anel: null } }, custoDaPedra: { "1,00": 0.035, "1,25": 0.039, "1,50": 0.045 }, pedrasMeiaVolta: 16, pedrasVoltaCompleta: 41, folga: null };
  const Q: Parametros = { ...P, cotacaoPrata: 15, prataGramasPorMm: null, prataResto: null, regras: R };
  const nome = "Par de Alianças de Namoro Snow em Prata 950 5mm";
  const sem = custoDoProduto(null, new Map(), Q, nome);
  const meia = custoDoProduto(null, new Map(), Q, nome, "meia_volta");
  confere("meia volta da descrição soma 16 pedras", perto(meia.valor! - sem.valor!, 16 * 0.045, 0.001), `${sem.valor} ${meia.valor}`);
  confere("o detalhe diz que veio da descrição", (meia.detalhe ?? "").includes("pela descrição"));
  const uma = custoDoProduto(null, new Map(), Q, nome, "uma");
  confere("uma pedra da descrição soma uma pedra", perto(uma.valor! - sem.valor!, 0.045, 0.01));
  const doNome = custoDoProduto(null, new Map(), Q, "Par de Alianças em Prata 950 3mm Volta Completa", "meia_volta");
  const doNomeSem = custoDoProduto(null, new Map(), Q, "Par de Alianças em Prata 950 3mm Volta Completa");
  confere("quando o nome diz, o nome vence a descrição", doNome.valor === doNomeSem.valor);
}

// 6. A planilha de verdade (vazia ou preenchida), quando vier por argumento.
const real = process.argv[2];
if (real) {
  const pasta = await lerXlsx(new Uint8Array(readFileSync(real)));
  const r = ehPlanilhaDePesos(pasta) ? lerPlanilhaDePesos(pasta) : lerPlanilhaDoDono(pasta);
  console.log(`  ..  ${real.split("/").pop()}: ${Object.keys(r.parametros).length} parâmetros, ${r.familias.length} famílias, ${r.ouro.length} exceções de ouro, ${r.fixos.length} custos fixos, ${r.avisos.length} avisos`);
  confere("a planilha real abre sem erro", true);
}

// 5g. Brinde grátis no pedido e a meta por produto (cartão 97).
{
  const semCusto = { valor: null, detalhe: null, falta: "Semijoia: sem custo informado" } as const;
  const R0: RegrasDeCusto = { ...REGRAS_VAZIAS };
  const zero = comBrindeGratis(0, semCusto, R0);
  confere("item de R$ 0 sem custo e sem regra conta zero, com aviso", zero.valor === 0 && zero.falta === null && (zero.detalhe ?? "").includes("contou zero"), JSON.stringify(zero));
  const comRegra = comBrindeGratis(0, semCusto, { ...R0, brindeGratis: 6.5 });
  confere("com a regra, o brinde grátis custa o valor dela", comRegra.valor === 6.5, JSON.stringify(comRegra));
  confere("item com preço continua sem custo", comBrindeGratis(120, semCusto, { ...R0, brindeGratis: 6.5 }).valor === null);
  const comCusto = { valor: 40, detalhe: "x", falta: null } as const;
  confere("item de R$ 0 com custo fica com o custo dele", comBrindeGratis(0, comCusto, { ...R0, brindeGratis: 6.5 }).valor === 40);

  const Q: Parametros = { ...P, anuncioMeta: 0.15, margemIdeal: 0.25, margemMinima: 0.15 };
  const empate = margemNoPreco(400, 150, Q).reais;
  const m = metaDeAnuncio(400, 150, Q)!;
  confere("CPA da meta = 15% do preço e ROAS 6,7", m.cpaMeta === 60 && perto(m.roasMeta, 1 / 0.15, 1e-9), JSON.stringify(m));
  confere("o teto guarda a margem ideal", perto(m.teto, empate - 100, 0.01) && m.cabe === m.cpaMeta <= m.teto, JSON.stringify(m));
  confere("sem meta gravada, não há conta da meta", metaDeAnuncio(400, 150, { ...Q, anuncioMeta: null }) === null);
  const caro = metaDeAnuncio(400, 330, Q)!;
  confere("custo alto: a meta não cabe", caro.cabe === false, JSON.stringify(caro));
}

// 5h. As opções escolhidas no item do pedido (cartão 102).
{
  const forever = lerOpcoesDoItem("Numeração - Aro 01: 17<br />Numeração - Aro 02: 17<br />Escolha seu Anel: 4. Anel Forever<br />Escolha a sua caixinha: 1. Caixinha Padrão<br />");
  confere("lê o solitário com nome escolhido", typeof forever.anel === "object" && forever.anel?.nome === "forever" && forever.caixinhaEspecial === null, JSON.stringify(forever));
  const nao = lerOpcoesDoItem("Numeração: 22<br />Escolha seu Anel: 1. Não quero Anel<br />Escolha a sua caixinha: 7. Caixinha de Madeira<br />");
  confere("lê Não quero anel e a caixinha especial", nao.anel === "nenhum" && nao.caixinhaEspecial === "Caixinha de Madeira", JSON.stringify(nao));
  confere("Ivy (Brinde) e semijoia contam como brinde", lerOpcoesDoItem("Escolha seu Anel: 2. Anel Ivy (Brinde)<br />").anel === "brinde" && lerOpcoesDoItem("Escolha seu Anel: 3. Anel Semijoia Love<br />").anel === "brinde");
  confere("Mônaco sai sem acento", (lerOpcoesDoItem("Escolha seu Anel: 8. Anel Mônaco<br />").anel as { nome: string }).nome === "monaco");
  confere("sem info, nada muda", lerOpcoesDoItem(null).anel === null && lerOpcoesDoItem("").caixinhaEspecial === null);

  const R: RegrasDeCusto = { ...REGRAS_VAZIAS, gramasPorMm: { ...REGRAS_VAZIAS.gramasPorMm, prata_950: { alianca: 0.8, anel: null } }, brinde: 25, caixinha: 17, solitarioLarguraMm: 2, solitarioPedra: 1, folga: null };
  const Q: Parametros = { ...P, cotacaoPrata: 15, prataGramasPorMm: null, prataResto: null, regras: R, fabricaPorPeca: 30 };
  const nome = "Par de Alianças de Namoro Grace em Prata 950 2mm + Anel Solitário Brinde";
  const base = custoDoProduto(null, new Map(), Q, nome);
  const comForever = custoDoProduto(null, new Map(), Q, nome, null, forever);
  // Forever: 2 mm x 0,8 g x R$ 15 = R$ 24 + pedra R$ 1 + fábrica R$ 30 = R$ 55, no lugar dos R$ 25 do brinde.
  confere("Forever escolhido custa o solitário com nome, não o brinde", perto(comForever.valor! - base.valor!, 55 - 25, 0.01), `${base.valor} ${comForever.valor}`);
  const semAnel = custoDoProduto(null, new Map(), Q, nome, null, { anel: "nenhum", anelTexto: "Não quero Anel", caixinhaEspecial: null });
  confere("Não quero anel tira o brinde", perto(base.valor! - semAnel.valor!, 25, 0.01) && (semAnel.detalhe ?? "").includes("sem anel"), semAnel.detalhe ?? "");
  const madeiraSemRegra = custoDoProduto(null, new Map(), Q, nome, null, nao);
  confere("caixinha especial sem regra conta a padrão e avisa", (madeiraSemRegra.detalhe ?? "").includes("contou a padrão"), madeiraSemRegra.detalhe ?? "");
  const madeira = custoDoProduto(null, new Map(), { ...Q, regras: { ...R, caixinhaEspecial: 40 } }, nome, null, nao);
  confere("caixinha especial com regra custa a dela", perto(madeira.valor! - semAnel.valor!, 40 - 17, 0.01), `${semAnel.valor} ${madeira.valor}`);
}

console.log("\n103. Ouro9k, pedra do solitário, margem no praticado e uma taxa só");
{
  confere("filete de ouro 9k é prata com ouro, não ouro 18k", materialPeloNome("Par de Alianças com Filete de Ouro9k 6mm + Anel Solitário Brinde") === "prata_com_ouro");
  confere("ouro 18k continua ouro 18k", materialPeloNome("Anel Solitário de Ouro 18k Com Pedra de Zircônia") === "ouro_18k");
  const s1 = lerNome("Anel Solitário de Ouro 18k Com Pedra de Zircônia");
  const s2 = lerNome("Anel Solitário Maldivas de Prata cravejado com Zircônias");
  const mv = lerNome("Anel de Prata Meia Volta Cravejado com Zircônia");
  const al = lerNome("Par de Alianças de Prata Cravejada com Zircônia 3mm");
  confere("zircônia de solitário é a pedra central, não meia volta", s1.pedras === null && s1.pedraCentral && s1.pedraUnica && s2.pedraCentral);
  confere("meia volta escrita por extenso continua meia volta", mv.pedras === "meia_volta" && !mv.pedraCentral);
  confere("aliança cravejada continua meia volta", al.pedras === "meia_volta" && !al.pedraCentral);
  const R: RegrasDeCusto = { ...REGRAS_VAZIAS, gramasPorMm: { ...REGRAS_VAZIAS.gramasPorMm, prata_950: { alianca: 0.8, anel: 0.8 } }, custoDaPedra: { ...REGRAS_VAZIAS.custoDaPedra, "1,50": 0.045 }, pedrasMeiaVolta: 16, solitarioPedra: 3, folga: null };
  const Q: Parametros = { ...P, cotacaoPrata: 15, prataGramasPorMm: null, prataResto: null, regras: R };
  const c = custoDoProduto(null, new Map(), Q, "Anel Solitário Maldivas de Prata 2mm cravejado com Zircônias");
  confere("a pedra central custa a pedra do solitário", c.valor !== null && /pedra central do solitário/.test(c.detalhe ?? "") && !/meia volta/.test(c.detalhe ?? ""), c.detalhe ?? "");

  const Pm: Parametros = { ...P, anuncio: 0.2, margemMinima: 0.15 };
  const sem = calcularMargem(400, null, 100, Pm);
  const com = calcularMargem(400, 300, 100, Pm);
  confere("sem promoção, o praticado é o cheio", sem.praticado.preco === 400 && sem.praticado.fracao === sem.depois.fracao && sem.abaixoNoPraticado === sem.abaixoDoMinimo);
  confere("com promoção, o praticado é o de hoje", com.praticado.preco === 300 && com.praticado.fracao === com.depoisHoje?.fracao && com.praticado.fracao < com.depois.fracao);

  const g = { cartao: 0.0349, pix: 0.0089, antecipacaoAoMes: 0.0249, fracaoAntecipada: 0.5, prazoMeses: 2, proporcaoCartao: 0.6 };
  confere("antecipação: cartão x antecipada x taxa ao mês x prazo", Math.abs(antecipacaoDoGateway(g) - 0.6 * 0.5 * 0.0249 * 2) < 1e-9 && antecipacaoDoGateway({ ...g, prazoMeses: null }) === 0);
  const Pg: Parametros = { ...P, taxa: 0.0232, tarifaFixa: 0.99, gateway: g };
  const medida = parametrosComMedias(Pg, { imposto: null, frete: null, embalagem: null, taxaMedida: { fracao: 0.0252, pedidos: 216 } });
  confere("com vendas lidas, a taxa é a medida mais a antecipação, sem tarifa fixa", Math.abs((medida.efetivos.taxa ?? 0) - (0.0252 + antecipacaoDoGateway(g))) < 1e-9 && medida.efetivos.tarifaFixa === null && medida.origens.taxa === "appmax");
  const poucas = parametrosComMedias(Pg, { imposto: null, frete: null, embalagem: null, taxaMedida: { fracao: 0.0252, pedidos: VENDAS_PARA_A_TAXA_MEDIDA - 1 } });
  confere("com poucas vendas lidas, vale a taxa gravada", poucas.efetivos.taxa === 0.0232 && poucas.efetivos.tarifaFixa === 0.99 && poucas.origens.taxa === "margem");
}

console.log("\n130. Custo do anel solitário pelo nome (tabela da fábrica)");
{
  const R: RegrasDeCusto = { ...lerRegras({ brinde: 20, caixinha: 17, solitarioLarguraMm: 2, solitarioPedra: 1, gramasPorMm: { prata_950: { alianca: 0.8 } }, solitarioPorNome: { Forever: 35, "Mônaco": 40, roma: 25, munique: 30, lixo: "x" } }) };
  confere("tabela: chave sem acento e valor inválido fora", R.solitarioPorNome.monaco === 40 && R.solitarioPorNome.forever === 35 && !("lixo" in R.solitarioPorNome), JSON.stringify(R.solitarioPorNome));
  const Q: Parametros = { ...P, cotacaoPrata: 15, prataGramasPorMm: null, prataResto: null, regras: R, fabricaPorPeca: 30 };
  const brinde = custoDoProduto(null, new Map(), Q, "Par de Alianças de Namoro Grace em Prata 950 2mm + Anel Solitário Brinde");
  const forever = custoDoProduto(null, new Map(), Q, "Par de Alianças de Namoro Grace em Prata 950 2mm + Anel Solitário Forever");
  confere("par com Forever: R$ 35 da tabela no lugar dos R$ 20 do brinde", perto(forever.valor! - brinde.valor!, 15, 0.01) && (forever.detalhe ?? "").includes("custo da fábrica"), `${brinde.valor} ${forever.valor} ${forever.detalhe}`);
  const escolha = custoDoProduto(null, new Map(), Q, "Par de Alianças de Namoro Grace em Prata 950 2mm + Anel Solitário Brinde", null, lerOpcoesDoItem("Escolha seu Anel: 8. Anel Mônaco<br />"));
  confere("escolha Mônaco no pedido: R$ 40 da tabela", perto(escolha.valor! - brinde.valor!, 20, 0.01), `${escolha.valor}`);
  const sozinho = custoDoProduto(null, new Map(), Q, "Anel Solitário de Prata - Modelo Roma");
  confere("solitário de prata vendido sozinho custa a tabela", sozinho.valor === 25 && sozinho.falta === null, JSON.stringify(sozinho));
  confere("solitário de ouro não usa a tabela da prata", custoDoProduto(null, new Map(), Q, "Anel Solitário de Ouro 18k - Modelo Roma").valor !== 25);
  const fora = custoDoProduto(null, new Map(), Q, "Par de Alianças de Namoro Grace em Prata 950 2mm + Anel Solitário Queen");
  confere("nome fora da tabela segue a conta de antes", (fora.detalhe ?? "").includes("solitário Queen") && !(fora.detalhe ?? "").includes("custo da fábrica"), fora.detalhe ?? "");
}

console.log("\n132. O custo das peças aberto na conta");
{
  const d = partesDoDetalhe("1,2 g x R$ 15,00 (regras) + R$ 35,00 do solitário Diamond (custo da fábrica) + R$ 17,00 da caixinha. Atenção: pedras sem custo; outra coisa");
  confere("partes e avisos separados", d.partes.length === 3 && d.partes[1].includes("Diamond") && d.avisos.length === 2, JSON.stringify(d));
  confere("sem detalhe, nada", partesDoDetalhe(null).partes.length === 0);
}

console.log("\n134. Ouro pelo grama, com a margem fixa da fábrica");
{
  confere("4,5 g de 10k a 63%: R$ 6.023,90", precoDoOuro(4.5 * 495.26, 0.63) === 6023.9, String(precoDoOuro(4.5 * 495.26, 0.63)));
  confere("1,6 g de 10k a 63%: R$ 2.141,90", precoDoOuro(1.6 * 495.26, 0.63) === 2141.9, String(precoDoOuro(1.6 * 495.26, 0.63)));
  confere("sem margem ou sem metal, sem preço", precoDoOuro(100, 0) === null && precoDoOuro(0, 0.63) === null);
  confere("selo pelo preço: 6.075 contra 6.023,90 é ideal; 20% acima é caro; 10% abaixo é barato",
    vereditoDoPreco(6075, 6023.9) === "ideal" && vereditoDoPreco(7228, 6023.9) === "caro" && vereditoDoPreco(5400, 6023.9) === "barato");
  const regras = lerRegras({ margemDoOuro: { ouro_10k: 0.63, ouro_18k: 0.7 } });
  confere("margem do ouro lida das regras", regras.margemDoOuro.ouro_10k === 0.63 && regras.margemDoOuro.ouro_18k === 0.7 && lerRegras({}).margemDoOuro.ouro_10k === null);
  const PO: Parametros = { ...P, regras, margemIdeal: 0.25 };
  const av = avaliarCatalogo(
    [
      { id: "o", codigo: "2343", nome: "Par de Alianças de Casamento de Ouro 10k Reta 4mm", categoria: "x", precoCheio: 6075, precoHoje: 6075, custo: 2331.43, falta: null, vendidos: 1, material: "ouro_10k", metal: 2228.67 },
      { id: "p", codigo: "1", nome: "Par de Alianças de Prata 950 3mm", categoria: "x", precoCheio: 399.9, precoHoje: 399.9, custo: 186.31, falta: null, vendidos: 1, material: "prata_950", metal: 80 },
    ],
    PO,
    { faturamento: null, fixo: null },
  );
  const ouro = av.itens.find((i) => i.id === "o")!;
  const prata = av.itens.find((i) => i.id === "p")!;
  confere("ouro: preço ideal pelo grama e selo ideal", ouro.regra === "ouro" && ouro.precoIdeal === 6023.9 && ouro.veredito === "ideal" && ouro.margemDoOuro === 0.63, JSON.stringify(ouro));
  confere("prata continua na régua da margem", prata.regra === "margem" && prata.margemDoOuro === null);
}

console.log("\n135. Cravação, gravação do modelo e torção no custo");
{
  const R: RegrasDeCusto = lerRegras({ brinde: 20, caixinha: 17, gramasPorMm: { prata_950: { alianca: 0.82 } }, custoDaPedra: { "1,50": 0.045 }, pedrasMeiaVolta: 16, cravacaoPequena: 1.5, cravacaoGrande: 3, gravacaoLaser: 80, gravacaoManual: 40, fatorDoModelo: { torcida: 1.2 } });
  confere("regras novas lidas", R.cravacaoPequena === 1.5 && R.cravacaoGrande === 3 && R.gravacaoLaser === 80 && R.fatorDoModelo.torcida === 1.2);
  const Q: Parametros = { ...P, cotacaoPrata: 15, prataGramasPorMm: null, prataResto: null, regras: { ...R, folga: null }, fabricaPorPeca: null };
  const nome = "Par de Alianças de Namoro Chloe em Prata 950 5mm + Anel Solitário Brinde";
  const sem = custoDoProduto(null, new Map(), Q, nome);
  const com = custoDoProduto(null, new Map(), Q, nome, null, null, { pequenas: 30, grandes: 0, laser: 2, manual: 0, torcida: false, confirmada: false });
  // 30 pedras x 0,045 = 1,35 + cravação 30 x 1,50 = 45 + laser nas 2 peças x 80 = 160.
  confere("30 pedras e laser nas duas peças somam 1,35 + 45 + 160", perto(com.valor! - sem.valor!, 206.35, 0.02) && (com.detalhe ?? "").includes("a confirmar"), `${sem.valor} ${com.valor} ${com.detalhe}`);
  const conf = custoDoProduto(null, new Map(), Q, nome, null, null, { pequenas: 10, grandes: 0, laser: 0, manual: 0, torcida: false, confirmada: true });
  confere("conferido não diz a confirmar", !(conf.detalhe ?? "").includes("a confirmar"), conf.detalhe ?? "");
  const torc = custoDoProduto(null, new Map(), Q, "Par de Alianças Delicate Love em Prata 950 2,5mm", null, null, { pequenas: 0, grandes: 0, laser: 0, manual: 0, torcida: true, confirmada: true });
  const reta = custoDoProduto(null, new Map(), Q, "Par de Alianças Delicate Love em Prata 950 2,5mm");
  confere("torcida pesa 20% a mais no metal", perto(torc.valor! - reta.valor!, 2 * 2.5 * 0.82 * 15 * 0.2, 0.02) && (torc.detalhe ?? "").includes("torcida"), `${reta.valor} ${torc.valor}`);
  const meia = custoDoProduto(null, new Map(), Q, "Par de Alianças de Prata 950 3mm Cravejada");
  confere("meia volta sem leitura soma a cravação das 16 pedras", (meia.detalhe ?? "").includes("cravação de 16 pedras"), meia.detalhe ?? "");
  const leitura = custoDoProduto(null, new Map(), Q, "Par de Alianças de Prata 950 3mm Cravejada", null, null, { pequenas: 0, grandes: 10, laser: 0, manual: 0, torcida: false, confirmada: true });
  confere("a leitura da peça vale no lugar da meia volta do nome", !(leitura.detalhe ?? "").includes("meia volta") && (leitura.detalhe ?? "").includes("10 pedras grandes x"), leitura.detalhe ?? "");
  const ia = lerRespostaDaIa({ pedras_pequenas: "32", pedras_grandes: -3, gravacao_laser: 99, gravacao_manual: null, torcida: "sim", nota: "Contei — na foto" });
  confere("resposta da IA limpa", ia.pedras_pequenas === 32 && ia.pedras_grandes === 0 && ia.gravacao_laser === 4 && ia.gravacao_manual === 0 && ia.torcida === false && ia.nota === "Contei, na foto", JSON.stringify(ia));
  confere("só lê peça com sinal de pedra, gravação ou torção", valeLer("Par de Alianças Majestic", "adornada com dez zircônias") && !valeLer("Par de Alianças Lisa", "polida e confortável") && !valeLer("Corrente de prata", "com zircônia"));
  confere("descrição sem HTML nem entidade", textoDaDescricao("<p>dez zirc&ocirc;nias&nbsp;e &amp; mais</p>") === "dez zirconias e & mais");
}

if (falhas) {
  console.error(`\n${falhas} falha(s).`);
  process.exit(1);
}
console.log("\nTudo certo.");
