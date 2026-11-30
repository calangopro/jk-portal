-- Cartão 79, segunda parte: índice da sessão da loja nas chegadas.
--
-- Medido em 30/11/2026, já na máquina Small: `saude_das_ligacoes` (Visão geral, Hoje e Saúde da diretoria) levava
-- 680 ms, e 630 deles eram uma conta só: "pedidos pagos de 7 dias ligados a uma chegada", que procura cada pedido em
-- `origem_toques` pela sessão da loja. Sem índice nessa coluna, cada pedido varria as 41 mil chegadas (53 pedidos,
-- 69 mil páginas lidas). A mesma procura pela sessão aparece na pergunta de origem (0225) e nos navegadores da
-- mesma pessoa (0227), que ganham o mesmo atalho.
create index if not exists origem_toques_sessao_idx
  on public.origem_toques (sessao)
  where sessao is not null;
