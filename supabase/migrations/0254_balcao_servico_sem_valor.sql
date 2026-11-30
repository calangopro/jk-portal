-- 0254: complemento da 0253 (cartão 131). A tabela tinha a trava `total > 0`
-- desde a 0198, e a 0253 passou a aceitar serviço sem cobrar (polimento de
-- cortesia, troca na garantia). A trava agora é a mesma da função: zero só
-- quando o pedido não é peça nova.

alter table public.loja_pedidos drop constraint if exists loja_pedidos_total_check;
alter table public.loja_pedidos add constraint loja_pedidos_total_check
  check (total >= 0 and total < 1000000 and (total > 0 or tipo <> 'venda_nova'));
