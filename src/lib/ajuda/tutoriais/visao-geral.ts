import type { Tutorial } from "../tipos.ts";

export const visaoGeral: Tutorial = {
  href: "/admin",
  resumo: "O resumo do negócio numa tela, com o que pede atenção primeiro.",
  versoes: {
    todos: [
      {
        titulo: "Comece pelo que pede atenção",
        texto: "A Visão geral mostra só o que o seu acesso abre. Não tem dado que você não pode ver, e o que aparece muda de pessoa para pessoa.",
        print: "visao-geral-1.webp",
        regiao: { x: 24.4, y: 12.5, l: 55, a: 10 },
        alt: "Título da Visão geral dizendo o nível de acesso da pessoa.",
      },
      {
        titulo: "Entre num setor pelos cartões",
        texto: "Cada cartão colorido leva a um setor. Quando há número, ele resume o que está rolando lá dentro. Toque no cartão para abrir.",
        print: "visao-geral-1.webp",
        regiao: { x: 24.4, y: 28.6, l: 50, a: 24.5 },
        alt: "Três cartões de setor: Vendas, Time e Tráfego.",
      },
      {
        titulo: "Veja o que espera você no chat",
        texto: "Mensagem nova ou pedido que espera o seu setor aparece numa faixa própria. Toque nela e você cai direto no chat do time.",
        print: "visao-geral-1.webp",
        regiao: { x: 24.4, y: 57.1, l: 73.1, a: 11.2 },
        alt: "Faixa dizendo que há duas mensagens novas no chat do time.",
      },
      {
        titulo: "Leia os avisos e siga o link",
        texto: "Cada aviso diz o problema ou a chance, o motivo e para onde ir. O link no fim do aviso abre a tela certa para resolver.",
        print: "visao-geral-1.webp",
        regiao: { x: 24.4, y: 72.5, l: 73.1, a: 21 },
        alt: "Dois cartões de aviso, um de atenção e outro de problema, cada um com um link no fim.",
      },
    ],
    diretoria: [
      {
        titulo: "Comece pelo resumo da manhã",
        texto: "Três frases sobre ontem: a venda contra o normal do mesmo dia da semana, o que saiu do trilho e a decisão do dia, cada uma com o link de onde agir. Às 8h ele chega também por aviso no celular.",
        print: "visao-geral-7.webp",
        regiao: { x: 24.4, y: 27.6, l: 73.1, a: 32 },
        alt: "Quadro Resumo da manhã com as três frases sobre ontem e os links.",
      },
      {
        titulo: "Confira a meta do mês",
        texto: "A barra mostra quanto da meta já entrou e o risco preto, onde ela deveria estar hoje. Para trocar a meta, abra Mudar a meta no fim do cartão e salve.",
        print: "visao-geral-2.webp",
        regiao: { x: 24.4, y: 23.3, l: 73.1, a: 36.3 },
        alt: "Cartão da meta de novembro com a barra de progresso e o risco preto do ritmo.",
      },
      {
        titulo: "Preencha o que falta para fechar a conta",
        texto: "Cada item diz o dado que falta ou que é estimativa, quanto ele pesa e o link para preencher. Os vermelhos mudam muito a margem, o CPA e o resultado do mês.",
        print: "visao-geral-4.webp",
        regiao: { x: 24.4, y: 11.2, l: 73.1, a: 69.5 },
        alt: "Quadro O que falta para fechar a conta, com cinco itens e o link de cada um.",
      },
      {
        titulo: "Abra os setores pelos cartões",
        texto: "A diretoria vê todas as salas. Cada cartão traz o número do setor, como vendas do mês ou gasto em anúncio, e leva para dentro dele.",
        print: "visao-geral-5.webp",
        regiao: { x: 24.4, y: 11.2, l: 73.1, a: 44.7 },
        alt: "Cartões dos setores com o número de cada um.",
      },
      {
        titulo: "Veja o resultado do mês",
        texto: "O que entrou e o que saiu até hoje, com o custo das peças estimado e a taxa do cartão medida na Appmax. Como as peças vêm da média, o selo diz que é estimativa.",
        print: "visao-geral-3.webp",
        regiao: { x: 24.4, y: 11.2, l: 73.1, a: 76.1 },
        alt: "Quadro Resultado de novembro com o vendido, as peças, os custos, a taxa e a sobra estimada.",
      },
      {
        titulo: "Compare com os 30 dias de antes",
        texto: "Faturamento, pedidos, ticket e pedidos que não viraram venda vêm com seta de subiu ou caiu. Logo abaixo ficam os avisos e os gráficos.",
        print: "visao-geral-6.webp",
        regiao: { x: 24.4, y: 11.3, l: 73.1, a: 29.8 },
        alt: "Quatro números dos últimos 30 dias, cada um com a variação sobre o período anterior.",
      },
    ],
  },
};
