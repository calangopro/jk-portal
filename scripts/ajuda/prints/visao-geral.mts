import type { Print } from "../prints.mts";

const prints: Print[] = [
  { arquivo: "visao-geral-1", demo: "visao-geral", nivel: "trafego", alvos: { titulo: "h1", salas: "section[aria-label=Setores]", chat: "section[aria-label^='O que espera você no chat']", avisos: "section[aria-label='O que pede atenção']" } },
  { arquivo: "visao-geral-7", demo: "visao-geral", nivel: "diretoria", alvos: { resumo: "section[aria-label='Resumo da manhã']" } },
  {
    arquivo: "visao-geral-2", demo: "visao-geral", nivel: "diretoria",
    antes: async (p: any) => { await p.locator("section[aria-label='Meta do mês']").evaluate((e: any) => e.scrollIntoView({ block: "start" })); await p.mouse.wheel(0, -90); await p.waitForTimeout(300); },
    alvos: { meta: "section[aria-label='Meta do mês']", mudar: "text=Mudar a meta" },
  },
  {
    arquivo: "visao-geral-4", demo: "visao-geral", nivel: "diretoria",
    antes: async (p: any) => { await p.locator("section[aria-label='O que falta para fechar a conta']").evaluate((e: any) => e.scrollIntoView({ block: "start" })); await p.mouse.wheel(0, -90); await p.waitForTimeout(300); },
    alvos: { pendente: "section[aria-label='O que falta para fechar a conta']", salas: "section[aria-label=Setores]" },
  },
  {
    arquivo: "visao-geral-3", demo: "visao-geral", nivel: "diretoria",
    antes: async (p: any) => { await p.locator("section[aria-label='Resultado do mês']").evaluate((e: any) => e.scrollIntoView({ block: "start" })); await p.mouse.wheel(0, -90); await p.waitForTimeout(300); },
    alvos: { resultado: "section[aria-label='Resultado do mês']", numeros: "section[aria-label='Números do período']", problemas: "section[aria-label='Problemas e oportunidades']" },
  },
  {
    arquivo: "visao-geral-5", demo: "visao-geral", nivel: "diretoria",
    antes: async (p: any) => { await p.locator("section[aria-label=Setores]").evaluate((e: any) => e.scrollIntoView({ block: "start" })); await p.mouse.wheel(0, -90); await p.waitForTimeout(300); },
    alvos: { salas: "section[aria-label=Setores]" },
  },
  {
    arquivo: "visao-geral-6", demo: "visao-geral", nivel: "diretoria",
    antes: async (p: any) => { await p.locator("section[aria-label='Números do período']").evaluate((e: any) => e.scrollIntoView({ block: "start" })); await p.mouse.wheel(0, -90); await p.waitForTimeout(300); },
    alvos: { numeros: "section[aria-label='Números do período']", problemas: "section[aria-label='Problemas e oportunidades']" },
  },
];
export default prints;
