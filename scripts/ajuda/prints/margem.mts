import type { Print } from "../prints.mts";

const rolar = (seletor: string) => async (p: any) => {
  await p.locator(seletor).first().evaluate((e: any) => e.scrollIntoView({ block: "start" }));
  await p.mouse.wheel(0, -90);
  await p.waitForTimeout(300);
};

/** Abre o primeiro produto do teste de preço, para o print mostrar a venda por mês. */
const abrirTeste = async (p: any) => {
  await p.locator("#testes-de-preco li details").first().evaluate((d: any) => (d.open = true));
  await rolar("#testes-de-preco")(p);
};

// Cada print rola até o BLOCO (não até a primeira menção da palavra, que pode estar no "Como ler" do topo).
const prints: Print[] = [
  { arquivo: "margem-1", demo: "margem", nivel: "diretoria", antes: rolar("#cobertura"), alvos: { cobertura: "#cobertura" } },
  { arquivo: "margem-6", demo: "margem", nivel: "diretoria", antes: rolar("text=A promoção que está valendo na loja"), alvos: { promocao: "section:has-text('A promoção que está valendo na loja') >> nth=0" } },
  { arquivo: "margem-2", demo: "margem", nivel: "diretoria", antes: rolar("div.glass:has-text('Quando o ouro ou a prata mudar')"), alvos: { parametros: "div.glass:has-text('Quando o ouro ou a prata mudar') >> nth=0", grama: "label:has-text('grama') >> nth=0", importar: "div.glass:has-text('Importar a planilha do dono') >> nth=0" } },
  // O bloco das taxas mora dentro do cartão dos Parâmetros: rola até o título dele, não até o cartão.
  { arquivo: "margem-4", demo: "margem", nivel: "diretoria", antes: rolar("p:text-is('Taxas do gateway (Appmax)')"), alvos: { titulo: "p:text-is('Taxas do gateway (Appmax)')", efetiva: "p:has-text('Taxa efetiva')" } },
  { arquivo: "margem-5", demo: "margem", nivel: "diretoria", antes: rolar("#regras"), alvos: { regras: "#regras", gramas: "#regras div.grid >> nth=0", salvar: "#regras button:has-text('Salvar regras')" } },
  { arquivo: "margem-7", demo: "margem", nivel: "diretoria", antes: abrirTeste, alvos: { testes: "#testes-de-preco", primeiro: "#testes-de-preco li >> nth=0" } },
];
export default prints;
