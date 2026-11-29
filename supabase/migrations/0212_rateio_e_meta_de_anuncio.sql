-- Cartão 94: médias para definir preço.
--
-- RATEIO DA FÁBRICA. Nem todo custo do setor fábrica é fabricar peça:
--   peca         produção (torneiros, polidores, cravadores), encargos dela,
--                vale-transporte e aluguel da fábrica: dividido pelas peças
--                produzidas e carregado por cada produto (cartão 93);
--   proporcional expedição, motoboy e escritório: atendem todas as lojas, mas
--                não são peça. O e-commerce paga a parte dele pela fração das
--                peças que o site usa, como custo fixo do mês.
--
-- META DE ANÚNCIO. A margem descontava o anúncio real dos últimos 30 dias, e um
-- mês ruim de anúncio fazia todo preço parecer baixo. `anuncio_meta` é a parte
-- do faturamento que a JK aceita gastar com anúncio (0,15 = 15%): quando
-- existe, a conta do preço usa a meta, e a tela mostra o real ao lado.

alter table public.despesas
  add column if not exists rateio text not null default 'peca' check (rateio in ('peca', 'proporcional'));

comment on column public.despesas.rateio is
  'Só no setor fábrica. peca: dividido pelas peças produzidas. proporcional: o e-commerce paga a fração das peças do site, como custo fixo.';

alter table public.custo_parametros
  add column if not exists anuncio_meta numeric(5, 4) check (anuncio_meta >= 0 and anuncio_meta < 1);

comment on column public.custo_parametros.anuncio_meta is
  'Meta de anúncio, em fração do faturamento. Quando existe, a margem usa a meta no lugar do gasto real dos últimos 30 dias.';
