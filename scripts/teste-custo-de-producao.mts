/**
 * Confere a conta do custo de produção. Roda sem banco e sem navegador:
 *   node --experimental-strip-types scripts/teste-custo-de-producao.mts
 *
 * Os números daqui são inventados e redondos de propósito: dá para refazer
 * cada um de cabeça e ver se a tela mostra a mesma coisa.
 */
import {
  ENCARGOS_PADRAO,
  contaDaProducao,
  custoDeProducaoDoProduto,
  custoMensalDoGasto,
  fatorDeEncargos,
  type Encargos,
  type GastoDaConta,
} from "../src/lib/custo-de-producao/conta.ts";

let falhas = 0;
function confere(nome: string, ok: boolean, detalhe = "") {
  if (ok) console.log(`  ok  ${nome}`);
  else {
    falhas++;
    console.error(`  ERRO ${nome}${detalhe ? `\n       ${detalhe}` : ""}`);
  }
}
const perto = (a: number, b: number, tol = 0.005) => Math.abs(a - b) <= tol;

const gasto = (g: Partial<GastoDaConta>): GastoDaConta => ({
  setor: "fabrica",
  grupo: "outros",
  tipo: "mensal",
  valor: 0,
  beneficios: 0,
  comEncargos: false,
  parte: 1,
  ativo: true,
  ...g,
});

// Encargos redondos: 10% de FGTS, 10% de 13º, 10% de férias. (1 + 0,1 + 0,1) x 1,1 - 1 = 0,32.
const E: Encargos = { fgts: 0.1, decimoTerceiro: 0.1, ferias: 0.1, outros: 0 };

console.log("Custo de produção");

// 1. Encargos.
{
  confere("encargos redondos dão 32%", perto(fatorDeEncargos(E), 0.32, 1e-9), String(fatorDeEncargos(E)));
  confere("outros encargos somam por fora", perto(fatorDeEncargos({ ...E, outros: 0.05 }), 0.37, 1e-9));
  // O que a lei manda no Simples: (1 + 1/12 + 1/9) x 1,08 - 1 = 0,29.
  confere("encargos de lei no Simples dão 29%", perto(fatorDeEncargos(ENCARGOS_PADRAO), 0.29, 1e-9), String(fatorDeEncargos(ENCARGOS_PADRAO)));
  confere("encargo vazio conta como zero", fatorDeEncargos({ fgts: null, decimoTerceiro: null, ferias: null, outros: null }) === 0);
}

// 2. Um gasto por mês.
{
  const pessoa = gasto({ grupo: "pessoas", valor: 3000, beneficios: 200, comEncargos: true });
  confere("pessoa registrada: salário, encargos e benefício", custoMensalDoGasto(pessoa, E) === 4160, String(custoMensalDoGasto(pessoa, E)));
  confere("benefício não leva encargo", custoMensalDoGasto({ ...pessoa, valor: 0 }, E) === 200);
  confere("sem encargos é o valor cheio", custoMensalDoGasto(gasto({ valor: 3000 }), E) === 3000);
  confere("aluguel dividido entra pela parte", custoMensalDoGasto(gasto({ grupo: "estrutura", valor: 5000, parte: 0.6 }), E) === 3000);
  confere("gasto desativado não conta", custoMensalDoGasto(gasto({ valor: 3000, ativo: false }), E) === 0);
  confere("gasto a cada peça não tem valor mensal", custoMensalDoGasto(gasto({ tipo: "por_peca", valor: 4 }), E) === 0);
}

// 3. A conta inteira.
{
  const gastos: GastoDaConta[] = [
    gasto({ grupo: "pessoas", valor: 3000, beneficios: 200, comEncargos: true }), // 4.160
    gasto({ grupo: "pessoas", valor: 2000, comEncargos: true }), // 2.640
    gasto({ grupo: "estrutura", valor: 5000, parte: 0.6 }), // 3.000
    gasto({ grupo: "estrutura", valor: 200 }), // 200
    gasto({ grupo: "insumos", tipo: "por_peca", valor: 4 }),
    gasto({ grupo: "insumos", tipo: "por_peca", valor: 1.5 }),
    gasto({ grupo: "outros", valor: 9999, ativo: false }),
    gasto({ setor: "marketing", grupo: "pessoas", valor: 1000, comEncargos: true }), // 1.320
    gasto({ setor: "administrativo", grupo: "outros", valor: 680 }),
  ];
  const c = contaDaProducao({ gastos, encargos: E, pecasPorMes: 500 });

  confere("fábrica por mês", c.fabricaPorMes === 10000, String(c.fabricaPorMes));
  confere("encargos dentro da fábrica", c.encargosDaFabrica === 1600, String(c.encargosDaFabrica));
  confere("grupos do maior para o menor", c.porGrupo.map((g) => g.grupo).join() === "pessoas,estrutura", c.porGrupo.map((g) => g.grupo).join());
  confere("total de pessoas", c.porGrupo[0].total === 6800 && c.porGrupo[0].itens === 2);
  confere("total de estrutura", c.porGrupo[1].total === 3200 && c.porGrupo[1].itens === 2);
  confere("os grupos somam a fábrica", c.porGrupo.reduce((s, g) => s + g.total, 0) === c.fabricaPorMes);
  confere("rateio por peça", c.rateioPorPeca === 20, String(c.rateioPorPeca));
  confere("gastos a cada peça somam", c.diretoPorPeca === 5.5, String(c.diretoPorPeca));
  confere("fabricação por peça", c.fabricacaoPorPeca === 25.5, String(c.fabricacaoPorPeca));
  confere("marketing fica fora da fábrica", c.marketingPorMes === 1320, String(c.marketingPorMes));
  confere("administrativo fica fora da fábrica", c.administrativoPorMes === 680);
  confere("fora da fábrica por peça", c.foraDaFabricaPorPeca === 4, String(c.foraDaFabricaPorPeca));
  confere("desativado não entra na contagem", c.itens === 8, String(c.itens));

  // Mexeu num gasto, o custo por peça acompanha.
  const comAumento = contaDaProducao({ gastos: [...gastos, gasto({ grupo: "maquinas", valor: 500 })], encargos: E, pecasPorMes: 500 });
  confere("gasto novo muda o custo por peça", comAumento.fabricacaoPorPeca === 26.5, String(comAumento.fabricacaoPorPeca));
  const maisPecas = contaDaProducao({ gastos, encargos: E, pecasPorMes: 1000 });
  confere("mais peças no mês, menos custo por peça", maisPecas.fabricacaoPorPeca === 15.5, String(maisPecas.fabricacaoPorPeca));

  for (const semVolume of [null, 0, -3, Number.NaN]) {
    const s = contaDaProducao({ gastos, encargos: E, pecasPorMes: semVolume });
    confere(
      `sem peças por mês (${semVolume}) não inventa custo por peça`,
      s.rateioPorPeca === null && s.fabricacaoPorPeca === null && s.foraDaFabricaPorPeca === null && s.fabricaPorMes === 10000,
    );
  }

  const vazia = contaDaProducao({ gastos: [], encargos: E, pecasPorMes: 500 });
  confere("sem gasto nenhum dá zero, não erro", vazia.fabricaPorMes === 0 && vazia.fabricacaoPorPeca === 0 && vazia.porGrupo.length === 0);
}

// 4. O custo de um produto.
{
  const par = custoDeProducaoDoProduto({ metal: 1000, pecas: 2, fabricacaoPorPeca: 25.5, perdaDeMetal: 0.02 });
  confere("par: metal com perda mais duas fabricações", par?.metal === 1020 && par?.fabricacao === 51 && par?.total === 1071, JSON.stringify(par));
  const peca = custoDeProducaoDoProduto({ metal: 300, pecas: 1, fabricacaoPorPeca: 25.5, perdaDeMetal: null });
  confere("peça única, sem perda informada", peca?.total === 325.5, JSON.stringify(peca));
  confere("sem metal não há custo", custoDeProducaoDoProduto({ metal: null, pecas: 1, fabricacaoPorPeca: 25.5, perdaDeMetal: 0 }) === null);
  confere("sem custo por peça não há custo", custoDeProducaoDoProduto({ metal: 300, pecas: 1, fabricacaoPorPeca: null, perdaDeMetal: 0 }) === null);
}

if (falhas > 0) {
  console.error(`\n${falhas} conferência(s) falharam.`);
  process.exit(1);
}
console.log("\nTudo certo.");
