import type { Passo, Tutorial } from "../tipos.ts";

const lista: Passo = {
  titulo: "Comece pela lista do dia",
  texto: "Todo dia o painel monta a sua lista: datas dos clientes, contatos que não compraram, casais que levaram aliança de namoro e conversas da Kommo que pararam. São 15 nomes, e a barra mostra quantos você já fez.",
  print: "oportunidades-1.webp",
  regiao: { x: 24.4, y: 27, l: 73.1, a: 11 },
  alt: "Título Sua lista de hoje com a barra de quantos contatos foram feitos.",
};

const motivo: Passo = {
  titulo: "Cada nome diz por que chamar",
  texto: "No alto do cartão está de onde o nome veio. Embaixo, o motivo e o que oferecer. Na escada do casal o cartão já traz a numeração dos dois aros. O nome do cliente abre a ficha dele.",
  print: "oportunidades-1.webp",
  regiao: { x: 24.4, y: 39.6, l: 36, a: 60 },
  alt: "Cartão de um cliente com a base, o motivo e o que oferecer.",
};

const frase: Passo = {
  titulo: "Abra o WhatsApp com a frase pronta",
  texto: "Toque em Abrir no WhatsApp com a frase. A conversa abre com o começo da mensagem já escrito, com o seu nome. Ajuste do seu jeito antes de mandar. Se preferir, copie a frase.",
  print: "oportunidades-2.webp",
  regiao: { x: 25.7, y: 53.4, l: 33.4, a: 31 },
  alt: "Quadro Para começar a conversa e o botão Abrir no WhatsApp com a frase.",
};

const comoFoi: Passo = {
  titulo: "Marque como foi",
  texto: "Depois da conversa, toque em Falei, Sem resposta ou Vendeu. Sem resposta volta em três dias. Em Mais ficam Não quer contato e Número errado. Errou? Desfaça em Feitos hoje.",
  print: "oportunidades-2.webp",
  regiao: { x: 25.7, y: 86, l: 32.5, a: 8 },
  alt: "Botões Falei, Sem resposta, Vendeu e Mais.",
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
  texto: "Quem você chamou e comprou no site em até 30 dias aparece no alto, se o pedido ainda está sem vendedor. Se a venda foi sua, toque em Fui eu que vendi: ela entra no seu mês e no ranking.",
  print: "oportunidades-6.webp",
  regiao: { x: 24.4, y: 40, l: 73.1, a: 23.8 },
  alt: "Quadro Compraram depois do seu contato com um pedido e o botão Fui eu que vendi.",
};

const porData: Passo = {
  titulo: "Por data, para planejar a semana",
  texto: "A aba Por data mostra as datas dos clientes em 7, 30 ou 90 dias, com Já falei e Não vale. Serve para ver o que vem pela frente; o dia a dia é a lista do dia.",
  print: "oportunidades-5.webp",
  regiao: { x: 24.4, y: 32, l: 15.6, a: 5.5 },
  alt: "Abas Lista do dia e Por data, com a aba Por data aberta.",
};

const deCadaUm: Passo = {
  titulo: "Veja a lista de cada vendedor",
  texto: "Em cima ficam os vendedores, com quantos contatos cada um fez de quantos tinha. Toque em um nome para abrir a lista dele. O contato que você registrar ali fica no seu nome.",
  print: "oportunidades-4.webp",
  regiao: { x: 24.4, y: 40, l: 26, a: 4.5 },
  alt: "Botões Todos e o nome de cada vendedor com os contatos feitos.",
};

const daGerencia = [lista, deCadaUm, motivo, frase, comoFoi, desfazer];

export const oportunidades: Tutorial = {
  href: "/admin/oportunidades",
  resumo: "A lista do dia de cada vendedor: quem chamar hoje, por quê, o que dizer e como foi.",
  versoes: {
    todos: [lista, motivo, frase, comoFoi, compras, porData],
    diretoria: daGerencia,
    gerente: daGerencia,
  },
};
