import type { Tutorial } from "../tipos.ts";

export const anuncios: Tutorial = {
  href: "/admin/anuncios",
  resumo: "Quanto cada venda pode pagar de anúncio: pela meta que a diretoria escolheu, ou pelo que os últimos 30 dias mediram.",
  versoes: {
    todos: [
      {
        titulo: "Escolha a régua: Meta ou Hoje",
        texto: "Meta usa a parte do faturamento que a diretoria aceita gastar em anúncio. Hoje usa o que os últimos 30 dias mediram. A chave vale para a tela inteira.",
        print: "anuncios-1.webp",
        regiao: { x: 24.4, y: 34.2, l: 12.1, a: 4.8 },
        alt: "Chave com as opções Meta e Hoje, e o cartão do CPA da meta.",
      },
      {
        titulo: "Leia o CPA da meta",
        texto: "É a meta vezes o ticket médio: quanto cada venda pode custar de anúncio. Ao lado ficam o gasto de hoje e quanto ele passa da meta.",
        print: "anuncios-1.webp",
        regiao: { x: 24.4, y: 41.9, l: 73.1, a: 56 },
        alt: "Cartão do CPA da meta com a régua, o gasto de hoje e a sobra da venda.",
      },
      {
        titulo: "Veja quantas vendas pagam o custo fixo",
        texto: "Com o anúncio na meta, o painel diz quantas vendas em 30 dias fazem o custo fixo caber, e a verba de anúncio do mês na meta.",
        print: "anuncios-2.webp",
        regiao: { x: 26, y: 23.3, l: 69.9, a: 16.7 },
        alt: "Quadros de vendas para o custo fixo caber e de verba de anúncio no mês.",
      },
      {
        titulo: "Compare com o que os 30 dias mediram",
        texto: "Em Hoje aparece o CPA ideal medido: a sobra da venda média, o empate, a margem mínima e o custo fixo, com o volume de vendas que fecha a conta.",
        print: "anuncios-3.webp",
        regiao: { x: 24.4, y: 41.9, l: 73.1, a: 56 },
        alt: "Cartão do CPA ideal com a conta da venda média e a régua.",
      },
      {
        titulo: "Teste o preço de cada produto",
        texto: "Escolha o preço de hoje ou um desconto de campanha. Na Meta, cada produto mostra se a meta cabe no preço; em Hoje, até quanto ele aguenta.",
        print: "anuncios-4.webp",
        regiao: { x: 24.4, y: 11.3, l: 73.1, a: 25.3 },
        alt: "Escolha do preço de venda e os quatro números de resumo.",
      },
      {
        titulo: "Veja onde vale anunciar e baixe a lista",
        texto: "À esquerda, o que já vende e tem folga. À direita, onde a meta não cabe no preço. Baixar para o gerenciador gera a planilha com os filtros da tela.",
        print: "anuncios-5.webp",
        regiao: { x: 24.4, y: 11.3, l: 73.1, a: 58.6 },
        alt: "Quadros Onde vale anunciar e A meta não cabe neste preço, a busca e o botão de baixar.",
      },
    ],
  },
};
