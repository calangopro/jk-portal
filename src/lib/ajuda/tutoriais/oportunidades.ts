import type { Passo, Tutorial } from "../tipos.ts";

const lista: Passo = {
  titulo: "Comece pela lista do dia",
  texto: "Todo dia o painel monta a lista do time, a mesma para todos os vendedores: datas dos clientes, contatos que não compraram, casais da aliança de namoro e conversas da Kommo que pararam. Qualquer um atende qualquer cliente.",
  print: "oportunidades-1.webp",
  regiao: { x: 24.4, y: 27, l: 73.1, a: 21.4 },
  alt: "Título Lista de hoje do time com a barra de quantos contatos o time fez.",
};

const motivo: Passo = {
  titulo: "Cada nome diz por que chamar",
  texto: "No alto do cartão está de onde o nome veio. Embaixo, o motivo e o que oferecer. Na escada do casal o cartão já traz a numeração dos dois aros. O nome do cliente abre a ficha dele.",
  print: "oportunidades-1.webp",
  regiao: { x: 24.4, y: 50.2, l: 36, a: 49.8 },
  alt: "Cartão de um cliente com a base, o motivo e o que oferecer.",
};

const frase: Passo = {
  titulo: "Abra o WhatsApp com a frase pronta",
  texto: "Toque em Chamar no WhatsApp com a frase. A conversa abre com o começo da mensagem já escrito, com o seu nome, e o cliente fica com você até você dizer como foi. Ajuste o texto antes de mandar.",
  print: "oportunidades-2.webp",
  regiao: { x: 25.7, y: 53.4, l: 33.4, a: 31 },
  alt: "Quadro Para começar a conversa e o botão Chamar no WhatsApp com a frase.",
};

const comoFoi: Passo = {
  titulo: "Marque como foi",
  texto: "Depois da conversa, toque em Falei, Sem interesse, Sem resposta ou Vendeu. Sem resposta volta em três dias. Em Mais ficam Não quer contato e Número errado. Errou? Desfaça em Feitos hoje.",
  print: "oportunidades-2.webp",
  regiao: { x: 25.7, y: 86, l: 33.4, a: 13.5 },
  alt: "Botões Falei, Sem interesse, Sem resposta e Vendeu.",
};

const chamei: Passo = {
  titulo: "Chamou e ainda não sabe? Aba Chamei",
  texto: "Todo cliente que você chamou vai para a aba Chamei e fica com você por até 3 dias. Quando ele responder, ou não, marque lá como foi. Não chegou a mandar? Devolva ao time.",
  print: "oportunidades-7.webp",
  regiao: { x: 24.4, y: 37, l: 36.3, a: 50 },
  alt: "Aba Chamei com os clientes chamados, a data do chamado e os botões de como foi.",
};

const desfazer: Passo = {
  titulo: "Errou o botão? Desfaça",
  texto: "Tudo o que você marcou hoje aparece em Feitos hoje. Tocou no botão errado? Toque em Desfazer e o cliente volta para a lista.",
  print: "oportunidades-3.webp",
  regiao: { x: 24.4, y: 48.5, l: 73.1, a: 20 },
  alt: "Lista Feitos hoje com o resultado de cada contato e o botão Desfazer.",
};

const compras: Passo = {
  titulo: "Comprou depois? Marque a venda",
  texto: "Quem comprou no site até 30 dias depois da sua última assistência aparece no alto, se o pedido está sem vendedor. A venda é de quem vendeu, não de quem só chamou: se foi sua, toque em Fui eu que vendi.",
  print: "oportunidades-6.webp",
  regiao: { x: 24.4, y: 40, l: 73.1, a: 25.8 },
  alt: "Quadro Compraram depois do seu atendimento com um pedido e o botão Fui eu que vendi.",
};

const porData: Passo = {
  titulo: "Por data, para planejar a semana",
  texto: "A aba Por data mostra as datas dos clientes em 7, 30 ou 90 dias, com Já falei e Não vale. Serve para ver o que vem pela frente; o dia a dia é a lista do dia.",
  print: "oportunidades-5.webp",
  regiao: { x: 24.4, y: 32, l: 15.6, a: 5.5 },
  alt: "Abas Lista do dia e Por data, com a aba Por data aberta.",
};

const deCadaUm: Passo = {
  titulo: "Veja quanto cada vendedor fez",
  texto: "A lista é uma só para o time. Embaixo da barra fica quanto cada vendedor fez hoje, e quem outro vendedor chamou fica fora da lista até ele dizer como foi. O contato que você registrar fica no seu nome.",
  print: "oportunidades-4.webp",
  regiao: { x: 25.8, y: 36.2, l: 19.5, a: 5 },
  alt: "Contatos de hoje de cada vendedor embaixo da barra da lista do time.",
};

const daGerencia = [lista, deCadaUm, comoFoi, chamei, desfazer, porData];

export const oportunidades: Tutorial = {
  href: "/admin/oportunidades",
  resumo: "A lista do dia do time: quem chamar hoje, por quê, o que dizer e como foi. Qualquer vendedor atende qualquer cliente.",
  versoes: {
    todos: [lista, motivo, frase, chamei, comoFoi, compras],
    diretoria: daGerencia,
    gerente: daGerencia,
  },
};
