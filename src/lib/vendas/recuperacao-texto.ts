/**
 * A mensagem pronta da fila de recuperação (cartão 113). Conta pura, sem
 * banco: serve à tela e ao teste (`npm run verificar:avisos`).
 *
 * É o primeiro contato com quem travou no pagamento, escrito como o vendedor
 * fala, e muda pelo que travou: cartão não aprovado oferece o Pix ou um link de
 * pagamento (é como a casa já recebe por fora, e a fila registra em "Pagou por
 * fora da loja"); Pix e boleto oferecem o outro caminho. Não promete desconto,
 * prazo nem condição: isso é conversa do vendedor.
 */

const primeiroNome = (nome: string | null): string | null => {
  const p = (nome ?? "").trim().split(/\s+/)[0] ?? "";
  if (p.length < 2 || /\d/.test(p)) return null;
  return p.charAt(0).toLocaleUpperCase("pt-BR") + p.slice(1).toLocaleLowerCase("pt-BR");
};

export function mensagemDeRecuperacao(c: { pedido: number; cliente: string | null; pagamento: string | null; aguardando: boolean }): string {
  const nome = primeiroNome(c.cliente);
  const oi = `Oi${nome ? `, ${nome}` : ""}! Aqui é da JK Alianças.`;
  const meio = (c.pagamento ?? "").toLowerCase();
  if (meio.startsWith("cart")) {
    return `${oi} Vi que o pagamento do seu pedido ${c.pedido} no cartão não foi aprovado. Posso te ajudar a concluir? Dá para pagar no Pix ou eu te mando um link de pagamento.`;
  }
  if (meio.startsWith("pix")) {
    return `${oi} Seu pedido ${c.pedido} ficou esperando o Pix. Posso te ajudar a concluir? Se preferir, dá para pagar no cartão.`;
  }
  if (meio.startsWith("boleto")) {
    return `${oi} Vi que o boleto do seu pedido ${c.pedido} ficou em aberto. Posso te ajudar a concluir? Dá para pagar no Pix ou no cartão.`;
  }
  return `${oi} Vi que o seu pedido ${c.pedido} não foi concluído. Posso te ajudar?`;
}

/** O endereço do WhatsApp com a mensagem já escrita. */
export const whatsappComMensagem = (telefone: string, texto: string) => `https://wa.me/${telefone}?text=${encodeURIComponent(texto)}`;
