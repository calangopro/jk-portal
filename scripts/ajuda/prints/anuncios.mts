import type { Print } from "../prints.mts";

const rolar = (seletor: string) => async (p: any) => {
  await p.locator(seletor).first().evaluate((e: any) => e.scrollIntoView({ block: "start" }));
  await p.mouse.wheel(0, -90);
  await p.waitForTimeout(300);
};

const prints: Print[] = [
  { arquivo: "anuncios-1", demo: "anuncios", nivel: "diretoria", alvos: { chave: "div[aria-label='Régua do anúncio']", meta: "section[aria-label='CPA da meta']" } },
  {
    arquivo: "anuncios-2", demo: "anuncios", nivel: "diretoria",
    antes: async (p: any) => { await p.locator("text=Vendas para o custo fixo caber").first().evaluate((e: any) => e.scrollIntoView({ block: "start" })); await p.mouse.wheel(0, -200); await p.waitForTimeout(300); },
    alvos: { volume: "div.rounded-\\[12px\\]:has-text('Vendas para o custo fixo caber')", verba: "div.rounded-\\[12px\\]:has-text('Verba de anúncio')", regua: "p:has-text('Que CPA é este')" },
  },
  {
    arquivo: "anuncios-3", demo: "anuncios", nivel: "diretoria",
    antes: async (p: any) => { await p.getByRole("radio", { name: "Hoje", exact: true }).click(); await p.waitForTimeout(300); },
    alvos: { chave: "div[aria-label='Régua do anúncio']", ideal: "section[aria-label='CPA ideal']" },
  },
  { arquivo: "anuncios-4", demo: "anuncios", nivel: "diretoria", antes: rolar("div[aria-label='Cenário de preço']"), alvos: { cenario: "div[aria-label='Cenário de preço']", numeros: "section.grid >> nth=0" } },
  { arquivo: "anuncios-5", demo: "anuncios", nivel: "diretoria", antes: rolar("div.glass:has-text('Onde vale anunciar')"), alvos: { vale: "div.glass:has-text('Onde vale anunciar') >> nth=0", nao: "div.glass:has-text('A meta não cabe neste preço') >> nth=0", busca: "input[placeholder^='Buscar']", csv: "button:has-text('Baixar para o gerenciador')", tabela: "table" } },
];
export default prints;
