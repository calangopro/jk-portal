-- Cartão 90: a margem IDEAL separada da margem MÍNIMA.
--
-- As duas são a margem DEPOIS do anúncio (ver lib/margem/calculo.ts), em fração.
--   margem_minima: o piso. Abaixo dela não se dá desconto e a campanha pede justificativa.
--   margem_ideal:  o alvo do veredito de preço (barato, bom, ideal ou caro) e do preço ideal.
-- Antes desta coluna, a tela usava a mínima como alvo quando ela existia, e com o
-- piso de 30% metade do catálogo aparecia como "caro". Vazia, o alvo continua
-- sendo a sugestão do catálogo.
alter table public.custo_parametros
  add column if not exists margem_ideal numeric(5, 4) check (margem_ideal > 0 and margem_ideal < 1);

comment on column public.custo_parametros.margem_ideal is
  'Margem ideal depois do anúncio, em fração: o alvo do veredito de preço. Vazia: a sugestão do catálogo.';
