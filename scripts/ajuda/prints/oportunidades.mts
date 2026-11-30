import type { Print } from "../prints.mts";

const centro = (texto: string, ajuste = 0) => async (p: any) => {
  await p.getByText(texto).first().evaluate((e: HTMLElement) => e.scrollIntoView({ block: "center" }));
  if (ajuste) await p.mouse.wheel(0, ajuste);
};

const prints: Print[] = [
  { arquivo: "oportunidades-1", demo: "oportunidades", antes: centro("Lista de hoje do time", 150), alvos: { progresso: "text=Lista de hoje do time", cartao: "text=Casamento chegando >> nth=0" } },
  {
    arquivo: "oportunidades-2", demo: "oportunidades", antes: centro("Cliente Exemplo Três", 120),
    alvos: { motivo: "text=Comprou aliança de namoro", frase: "text=Para começar a conversa >> nth=2", whats: "text=Chamar no WhatsApp com a frase >> nth=2", botoes: "text=Sem resposta >> nth=2" },
  },
  { arquivo: "oportunidades-3", demo: "oportunidades", antes: centro("Feitos hoje"), alvos: { feitos: "text=Feitos hoje", desfazer: "text=Desfazer >> nth=0" } },
  { arquivo: "oportunidades-4", demo: "oportunidades", nivel: "diretoria", antes: centro("Lista de hoje do time", 150), alvos: { quem: 'ul[aria-label="Contatos de hoje por vendedor"]', lista: "text=Lista de hoje do time", atendimento: "text=Em atendimento agora" } },
  { arquivo: "oportunidades-5", demo: "oportunidades-datas", alvos: { cartoes: "div.grid >> nth=0", lista: "text=Cliente Exemplo Um" } },
  { arquivo: "oportunidades-6", demo: "oportunidades", alvos: { compras: 'section[aria-label="Compraram depois do seu atendimento"]', fui: 'section[aria-label="Compraram depois do seu atendimento"] button' } },
];
export default prints;
