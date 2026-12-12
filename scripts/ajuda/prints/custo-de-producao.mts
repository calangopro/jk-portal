import type { Print } from "../prints.mts";

const subir = async (p: any, seletor: string) => {
  await p.locator(seletor).evaluate((e: any) => e.scrollIntoView({ block: "start" }));
  await p.mouse.wheel(0, -90);
  await p.waitForTimeout(300);
};

const prints: Print[] = [
  { arquivo: "custo-de-producao-1", demo: "custo-de-producao", nivel: "diretoria", alvos: { cartoes: "#resumo", conta: "#a-conta" } },
  {
    arquivo: "custo-de-producao-2", demo: "custo-de-producao", nivel: "diretoria",
    antes: async (p: any) => { await p.locator("#parametros > summary").click(); await subir(p, "#parametros"); },
    alvos: { parametros: "#parametros", pecas: "#pecas_por_mes", encargos: "#encargo_fgts" },
  },
  {
    arquivo: "custo-de-producao-3", demo: "custo-de-producao", nivel: "diretoria",
    antes: async (p: any) => { await p.locator("#adicionar > summary").click(); await subir(p, "#adicionar"); },
    alvos: { adicionar: "#adicionar > summary", formulario: "#adicionar", setor: "#setor-novo" },
  },
  {
    arquivo: "custo-de-producao-4", demo: "custo-de-producao", nivel: "diretoria",
    antes: async (p: any) => { await subir(p, "#fabrica"); },
    alvos: { grupo: "#fabrica ~ div >> nth=0", linha: "#fabrica ~ div li >> nth=0", alterar: "summary:has-text('Alterar') >> nth=0", desativar: "button:has-text('Desativar') >> nth=0" },
  },
  {
    arquivo: "custo-de-producao-5", demo: "custo-de-producao", nivel: "diretoria",
    antes: async (p: any) => { await subir(p, "#por-produto"); },
    alvos: { lista: "#por-produto ~ div >> nth=0", produto: "#por-produto ~ div li >> nth=0" },
  },
];
export default prints;
