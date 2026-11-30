import type { Print } from "../prints.mts";

const centro = (texto: string, ajuste = 0) => async (p: any) => {
  await p.getByText(texto).first().evaluate((e: HTMLElement) => e.scrollIntoView({ block: "center" }));
  if (ajuste) await p.mouse.wheel(0, ajuste);
};

const prints: Print[] = [
  { arquivo: "oportunidades-1", demo: "oportunidades", antes: centro("Sua lista de hoje", 150), alvos: { progresso: "text=Sua lista de hoje", cartao: "text=Casamento chegando >> nth=0" } },
  {
    arquivo: "oportunidades-2", demo: "oportunidades", antes: centro("Cliente Exemplo Três", 120),
    alvos: { motivo: "text=Comprou aliança de namoro", frase: "text=Para começar a conversa >> nth=2", whats: "text=Abrir no WhatsApp com a frase >> nth=2", botoes: "text=Sem resposta >> nth=2" },
  },
  { arquivo: "oportunidades-3", demo: "oportunidades", antes: centro("Feitos hoje"), alvos: { feitos: "text=Feitos hoje", desfazer: "text=Desfazer >> nth=0" } },
  { arquivo: "oportunidades-4", demo: "oportunidades", nivel: "diretoria", alvos: { quem: "text=Todos >> nth=0", lista: "text=Lista de hoje de Vendedor" } },
  { arquivo: "oportunidades-5", demo: "oportunidades-datas", alvos: { cartoes: "div.grid >> nth=0", lista: "text=Cliente Exemplo Um" } },
  { arquivo: "oportunidades-6", demo: "oportunidades", alvos: { compras: 'section[aria-label="Compraram depois do seu contato"]', fui: 'section[aria-label="Compraram depois do seu contato"] button' } },
];
export default prints;
