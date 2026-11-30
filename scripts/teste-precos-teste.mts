/**
 * Confere a conta pura do antes e depois de preço e da proposta de teste
 * (cartão 112). Sem banco e sem rede:
 *   node --experimental-strip-types scripts/teste-precos-teste.mts
 */
import {
  REGRAS_DO_TESTE,
  conversaoDoMes,
  diasDoMes,
  precoDoMes,
  propostaDeTeste,
  resultadoDaTroca,
  ultimaMudancaPorMes,
  ultimaTrocaNoRetrato,
  type MesDeVenda,
} from "../src/lib/precos/testes.ts";

let falhas = 0;
function confere(nome: string, ok: boolean, extra?: unknown) {
  console.log(`${ok ? "  ok" : "  ERRO"}  ${nome}${ok || extra === undefined ? "" : `  -> ${JSON.stringify(extra)}`}`);
  if (!ok) falhas++;
}
const mes = (m: string, pecas: number, preco: number | null, vis: number | null = null, extra: Partial<MesDeVenda> = {}): MesDeVenda => ({
  mes: m, pecas, receita: pecas * (preco ?? 0), pedidos: pecas, precoMediano: preco, praticadoMedio: null, diasComRetrato: 0, visualizacoes: vis, ...extra,
});

console.log("\nMês");
confere("mês fechado conta inteiro", diasDoMes("2026-07", "2026-11-29") === 31 && diasDoMes("2026-02", "2026-11-29") === 28);
confere("mês corrente conta até hoje", diasDoMes("2026-11", "2026-11-29") === 29);
confere("o retrato vale no lugar do pago com 20 dias ou mais", precoDoMes(mes("2026-12", 5, 400, null, { praticadoMedio: 380, diasComRetrato: 25 })) === 380 && precoDoMes(mes("2026-12", 5, 400, null, { praticadoMedio: 380, diasComRetrato: 5 })) === 400);
confere("conversão só com 30 visualizações ou mais", conversaoDoMes(mes("2026-07", 6, 400, 300)) === 0.02 && conversaoDoMes(mes("2026-07", 6, 400, 20)) === null);

console.log("\nMudança de preço por mês");
{
  // O caso da Eternal Love do cartão 94: de R$ 361 em julho para R$ 405 em novembro, com a venda caindo.
  const meses = [mes("2026-07", 151, 361, 6000), mes("2026-08", 120, 365, 5500), mes("2026-09", 60, 405, 5000), mes("2026-10", 30, 405, 4000), mes("2026-11", 15, 405, 3000)];
  const m = ultimaMudancaPorMes(meses, "2026-11-29");
  confere("acha a troca mais recente de 5% ou mais", m?.de === "2026-08" && m?.para === "2026-09", m);
  confere("variação do preço", m !== null && Math.abs(m.variacaoPreco - (405 / 365 - 1)) < 1e-9);
  confere("conversão antes e depois", m !== null && Math.abs((m.conversaoAntes ?? 0) - 120 / 5500) < 1e-9 && Math.abs((m.conversaoDepois ?? 0) - 60 / 5000) < 1e-9);
  confere("mês com pouca venda não entra", ultimaMudancaPorMes([mes("2026-09", 2, 300), mes("2026-10", 10, 400)], "2026-11-29") === null);
  confere("meses que não são seguidos não se comparam", ultimaMudancaPorMes([mes("2026-07", 10, 300), mes("2026-09", 10, 400)], "2026-11-29") === null);
  confere("troca de menos de 5% não é troca", ultimaMudancaPorMes([mes("2026-09", 10, 400), mes("2026-10", 10, 410)], "2026-11-29") === null);
}

console.log("\nTroca no retrato diário");
{
  const dias = Array.from({ length: 40 }, (_, i) => {
    const d = new Date(Date.UTC(2026, 11, 1 + i)).toISOString().slice(0, 10);
    return { dia: d, pecas: i < 20 ? 2 : 1, praticado: i < 20 ? 400 : 420 };
  });
  const t = ultimaTrocaNoRetrato(dias, "2027-01-09");
  confere("acha o dia da troca", t?.dia === "2026-12-21" && t?.precoAntes === 400 && t?.precoDepois === 420, t);
  confere("14 dias antes e 14 depois", t?.diasAntes === 14 && t?.diasDepois === 14 && t?.completa === true);
  confere("peças por dia antes e depois", t?.pecasPorDiaAntes === 2 && t?.pecasPorDiaDepois === 1);
  const r = t ? resultadoDaTroca(t) : null;
  confere("subir 5% e perder metade da venda é pior, pela receita", r?.veredito === "pior" && r.regua === "receita", r);
  const r2 = t ? resultadoDaTroca({ ...t, pecasPorDiaDepois: 1.95 }, { antes: 100, depois: 120 }) : null;
  confere("pela sobra por peça, subir e perder pouco é melhor", r2?.veredito === "melhor" && r2.regua === "sobra", r2);
  const parcial = ultimaTrocaNoRetrato(dias, "2026-12-25");
  confere("teste no meio não tem resultado", parcial?.completa === false && parcial !== null && resultadoDaTroca(parcial) === null && parcial.diasDepois === 5);
  confere("sem troca, nulo", ultimaTrocaNoRetrato(dias.map((d) => ({ ...d, praticado: 400 })), "2027-01-09") === null);
}

console.log("\nProposta de teste");
{
  const base = { precoHoje: 400, custo: 150, margem: 0.2, minima: 0.15, ideal: 0.25, precoDaMinima: 380, mudanca: null };
  confere("sem custo, lançar o custo", propostaDeTeste({ ...base, custo: null, margem: null }).tipo === "lancar_custo");
  confere("abaixo da mínima, subir até ela", (() => { const p = propostaDeTeste({ ...base, margem: 0.1, precoDaMinima: 430 }); return p.tipo === "subir_ate_minima" && p.alvo === 430; })());
  confere("subida maior que 15% começa pelo degrau de 5%", (() => { const p = propostaDeTeste({ ...base, precoHoje: 199.9, margem: -0.11, precoDaMinima: 284.9 }); return p.tipo === "subir_ate_minima" && Math.abs((p.alvo ?? 0) - 199.9 * 1.05) < 1e-9 && /R\$\s284,90/.test(p.porque) && p.porque.includes("43%"); })());
  const m = ultimaMudancaPorMes([mes("2026-08", 120, 365, 5500), mes("2026-09", 60, 405, 5000)], "2026-11-29");
  const v = propostaDeTeste({ ...base, precoHoje: 405, mudanca: m });
  confere("subiu e a conversão caiu: testar voltar", v.tipo === "voltar" && v.alvo === Math.max(365, 405 * (1 - REGRAS_DO_TESTE.passo)), v);
  confere("caro: testar baixar 5%", (() => { const p = propostaDeTeste({ ...base, margem: 0.4 }); return p.tipo === "baixar" && Math.abs((p.alvo ?? 0) - 380) < 1e-9; })());
  confere("entre a mínima e a ideal: testar subir 5%", (() => { const p = propostaDeTeste(base); return p.tipo === "subir" && Math.abs((p.alvo ?? 0) - 420) < 1e-9; })());
  const textos = [propostaDeTeste(base), propostaDeTeste({ ...base, margem: 0.4 }), v].map((p) => p.porque).join(" ");
  confere("nenhum travessão nos textos", !/[—–]/.test(textos));
}

console.log(falhas ? `\n${falhas} falha(s).` : "\nTudo certo.");
process.exit(falhas ? 1 : 0);
