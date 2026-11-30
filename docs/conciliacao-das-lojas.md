# Conciliação das lojas físicas

Cartão 131. O balcão anota quanto o cliente pagou e como (`loja_pagamentos`).
Conciliar é conferir que esse dinheiro **entrou de verdade**: o valor da OS bate
com a maquininha, com o extrato do banco ou com o caixa contado.

O ambiente está pronto (migration 0253 e `src/lib/balcao/conciliacao.ts`).
Falta ligar as fontes e fazer a tela, que é o passo seguinte.

## O que já existe

| Peça | Onde | Para quê |
|---|---|---|
| Código de autorização no pagamento | `loja_pagamentos.autorizacao`, campo no balcão (crédito, débito e link) | É o número que sai no comprovante da maquininha (AUT). Com ele, o pagamento casa com o extrato sem dúvida. |
| Foto do comprovante | já existia (`loja_pagamentos.comprovante`) | Prova, e no futuro a IA pode ler o AUT da foto. |
| Maquininhas de cada loja | `loja_maquininhas` (adquirente e terminal) | Diz de qual loja veio cada transação do extrato. |
| O que entrou de fato | `loja_recebimentos` | Uma linha por transação da adquirente, do Pix ou do boleto. Importar o mesmo extrato duas vezes não duplica (`fonte`, `adquirente`, `id_externo`). |
| Caixa em dinheiro | `loja_caixa` | O que a loja contou no fim do dia e o que depositou. |
| A regra de casar | `conciliar()` e `fecharCaixa()` | Pura, com teste. |

As três tabelas estão fechadas (RLS ligada, sem policy, sem permissão para
`anon` e `authenticated`). A tela vai ler e escrever por função do banco, com a
área conferida por dentro, como o resto do balcão. **Nenhum número de cartão nem
nome do pagador é guardado**: só o que casa com a venda.

## A regra (do mais certo para o menos certo, nunca no chute)

1. **Código de autorização igual e mesmo valor**: é a mesma transação.
   Zeros à esquerda não contam ("012345" e "12345" são o mesmo).
2. **Sem código**: mesmo valor, forma que combina, mesma loja e hora perto
   (3 horas para cartão, 24 horas para Pix e link). Só casa quando existe **um**
   candidato dos dois lados. Dois sinais de R$ 500 no mesmo minuto viram
   **dúvida**, e uma pessoa decide.
3. **Dinheiro** não tem extrato por venda: confere o dia. O painel soma o
   dinheiro anotado nos pedidos do dia e compara com o caixa contado. Até R$ 5
   de diferença é troco; faltando mais que isso, vermelho.

O resultado tem quatro listas: pares, **anotado sem extrato** (o dinheiro pode
não ter entrado: é o que a gerência precisa ver primeiro), **extrato sem pedido**
(venda que não foi anotada no balcão) e dúvidas.

As janelas e a folga do caixa são premissa nossa (`JANELA_MINUTOS`,
`JANELA_MINUTOS_PIX`, `FOLGA_DO_CAIXA`): trocar quando a gerência disser outra.

## Estratégia por meio de pagamento

### Cartão (crédito e débito), na maquininha

- **Hoje, sem integração:** o vendedor digita o AUT do comprovante (campo
  opcional) e fotografa o comprovante. A gerência sobe o extrato de vendas da
  adquirente (CSV ou Excel do portal dela) e o painel casa.
- **Depois, pela API da adquirente:** Stone, Cielo, Rede, Getnet e PagSeguro
  têm API de extrato de vendas (com NSU, autorização, terminal, bandeira,
  parcelas, bruto, taxa e líquido). Uma rotina de hora em hora grava em
  `loja_recebimentos` com `origem = 'api'`, como a leitura de pedidos da Tray.
  **Primeiro passo: descobrir qual adquirente cada loja usa** e cadastrar as
  maquininhas (o terminal sai no comprovante).
- **Maquininha integrada ao pedido (TEF ou "Pix na maquininha" com valor vindo
  do painel)** elimina a digitação, mas exige o SDK da adquirente no aparelho.
  Só vale a pena depois de a conciliação por extrato estar rodando.

### Pix

- O Pix cai na conta da empresa. O caminho certo é a **API Pix do banco**
  (padrão do Banco Central: `GET /pix` lista os recebidos com `endToEndId`,
  valor, horário e `txid`), gravando com `id_externo = endToEndId`.
- **Melhor ainda: cobrança com `txid`.** Se o balcão gerar o QR do Pix com o
  valor e um `txid` = número da OS, o casamento é exato, sem depender de hora.
  Fica para a fase da API do banco.
- Sem API: importar o extrato OFX ou CSV do banco.
- Pix por maquininha (algumas adquirentes oferecem) entra como transação da
  maquininha, com `forma = 'pix'`.

### Boleto

- Raro na loja física. Quando existir, o banco devolve o arquivo de retorno
  (ou a API de cobrança) com o **nosso número**: `id_externo = nosso número`.
  Para casar sem dúvida, o nosso número precisa ser anotado no pagamento,
  então o boleto só deve ser emitido pelo painel, quando a fase do banco chegar.

### Dinheiro

- **Fechamento de caixa diário** (`loja_caixa`): no fim do dia, a loja conta
  o dinheiro e anota o valor. O painel compara com o dinheiro dos pedidos do
  dia (`fecharCaixa`).
- **Depósito**: quando o dinheiro vai para o banco, a loja anota o valor e o
  dia (`depositado`, `deposito_em`), e o extrato do banco confere o depósito.
- O que não fecha (faltou dinheiro no caixa) vai para a gerência no mesmo dia.

## Próximos passos

1. Saber a adquirente e o banco de cada loja, e cadastrar as maquininhas.
2. Tela de conciliação para a gerência: importar o extrato, ver as quatro
   listas, decidir as dúvidas (casar à mão grava `casado_como = 'manual'` e
   quem casou).
3. Fechamento de caixa no balcão (um botão no fim do dia).
4. API da adquirente e API Pix do banco, uma de cada vez.
