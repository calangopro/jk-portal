import type { Tutorial } from "../tipos.ts";

export const custoDeProducao: Tutorial = {
  href: "/admin/custo-de-producao",
  resumo: "Quanto custa fabricar cada peça, com a folha e as contas da fábrica.",
  versoes: {
    todos: [
      {
        titulo: "Veja quanto custa fabricar uma peça",
        texto: "Os quatro cartões mostram quanto a fábrica custa por mês, quantas peças ela faz e o custo de cada peça. Marketing e administrativo aparecem separados, fora dessa conta.",
        print: "custo-de-producao-1.webp",
        regiao: { x: 24.4, y: 35.2, l: 73.1, a: 21.6 },
        alt: "Quatro cartões: fábrica por mês, peças por mês, custo por peça e fora da fábrica.",
      },
      {
        titulo: "Informe as peças por mês",
        texto: "Abra Peças por mês e encargos e escreva a média de peças fabricadas no mês. Par de alianças conta duas. Sem esse número a tela não mostra custo por peça.",
        print: "custo-de-producao-2.webp",
        regiao: { x: 24.4, y: 22, l: 26, a: 13 },
        alt: "Bloco Peças por mês e encargos aberto, com o campo de peças fabricadas por mês.",
      },
      {
        titulo: "Adicione um gasto da fábrica",
        texto: "Abra Adicionar um gasto e escreva o que é, o setor e o valor. Para pessoa, ponha o salário bruto e marque Pessoa registrada: a tela soma FGTS, 13º e férias sozinha.",
        print: "custo-de-producao-3.webp",
        regiao: { x: 24.4, y: 11.3, l: 73.1, a: 45 },
        alt: "Bloco Adicionar um gasto aberto, com os campos de nome, setor, grupo e valor.",
      },
      {
        titulo: "Altere ou desative um gasto",
        texto: "Alterar abre o formulário do gasto. Desativar tira da conta sem apagar nada, e você pode reativar depois. O custo por peça acompanha a mudança.",
        print: "custo-de-producao-4.webp",
        regiao: { x: 26, y: 35.6, l: 12.8, a: 3.8 },
        alt: "Botões Alterar e Desativar no primeiro gasto da fábrica.",
      },
      {
        titulo: "Compare com o resto da Margem",
        texto: "Cada produto mostra o metal, a fabricação e o custo de produção. Ao lado fica o resto que a Margem usa hoje: se a diferença for grande, vale rever o número de lá.",
        print: "custo-de-producao-5.webp",
        regiao: { x: 26, y: 25.9, l: 69.8, a: 14.7 },
        alt: "Primeiro produto da lista, com metal, fabricação, custo de produção e o resto da Margem.",
      },
    ],
  },
};
