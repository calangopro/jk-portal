import type { Tutorial } from "../tipos.ts";

export const margem: Tutorial = {
  href: "/admin/margem",
  resumo: "Quanto sobra em cada peça, até quanto dá para dar de desconto e qual preço vale testar.",
  versoes: {
    todos: [
      {
        titulo: "Veja quanto do catálogo tem custo",
        texto: "A cobertura conta os produtos que o painel calcula pelas regras, os que têm peso ou custo gravado e os que ficam sem custo, com o motivo de cada grupo.",
        print: "margem-1.webp",
        regiao: { x: 24.4, y: 23.2, l: 73.1, a: 51.4 },
        alt: "Bloco Cobertura do custo com três cartões e a lista dos motivos de quem está sem custo.",
      },
      {
        titulo: "Revise as promoções abaixo da margem",
        texto: "A lista mostra a promoção que está valendo na loja e deixa menos do que a margem mínima. Toque no nome do produto para abrir e ajustar.",
        print: "margem-6.webp",
        regiao: { x: 24.4, y: 5.6, l: 73.1, a: 21.4 },
        alt: "Lista de promoções de hoje abaixo da margem mínima, com o desconto e a margem de cada produto.",
      },
      {
        titulo: "Troque o preço do grama",
        texto: "Quando o ouro ou a prata mudar, edite o preço do grama e toque em Salvar parâmetros: todas as margens se recalculam. Ao lado, Escolher a planilha importa o .xlsx de custos, e célula vazia nunca apaga um custo.",
        print: "margem-2.webp",
        regiao: { x: 25.5, y: 26, l: 33.5, a: 12 },
        alt: "Campos de preço do grama do ouro 18k e 10k nos parâmetros, com o bloco Importar a planilha do dono ao lado.",
      },
      {
        titulo: "Preencha as regras de custo",
        texto: "Escreva as gramas por milímetro de cada material, o peso de cada modelo, as pedras, o brinde, a caixinha e a folga, e toque em Salvar regras. O painel lê o nome de cada produto e calcula o custo.",
        print: "margem-5.webp",
        regiao: { x: 24.4, y: 11.2, l: 73.1, a: 58 },
        alt: "Bloco Regras de custo das peças com os campos de gramas por milímetro da prata e do ouro.",
      },
      {
        titulo: "Preencha as taxas da Appmax",
        texto: "Em Taxas do gateway ficam as partes da taxa da Appmax. Com vendas lidas na Appmax, a conta usa a taxa medida mais a antecipação que você preencher aqui; as outras partes valem quando não há leitura.",
        print: "margem-4.webp",
        regiao: { x: 24.4, y: 10.5, l: 35.8, a: 89 },
        alt: "Bloco Taxas do gateway com os campos de tarifa fixa, taxa do cartão, do Pix e da antecipação.",
      },
      {
        titulo: "Teste o preço dos que mais vendem",
        texto: "No Teste de preço, cada peça mostra seis meses de venda, a conversão e o teste que vale a pena. Mude o preço pelo Editar na loja, deixe 14 dias e o painel compara com os 14 dias de antes.",
        print: "margem-7.webp",
        regiao: { x: 26, y: 48.3, l: 69.1, a: 39.6 },
        alt: "Bloco Teste de preço com a venda por mês de uma peça, a última troca de preço e o teste proposto.",
      },
    ],
  },
};
