-- 0224: as compras do Meta separadas por janela e a compra PAGA (cartão 117).
--
-- O número de compras que o Meta informa soma duas coisas: quem CLICOU no
-- anúncio e comprou em até 7 dias, e quem só VIU o anúncio e comprou em até
-- 1 dia. Na semana de 22 a 29/11, 15 de 25 compras das campanhas de venda
-- foram de quem só viu. E ele conta pedido criado, pago ou não.
--
-- Agora a leitura guarda as partes: `compras_clique` e `valor_clique` (7 dias
-- depois do clique), `compras_vista` e `valor_vista` (1 dia depois de ver), e
-- `pagas` e `valor_pagas` (o evento CompraPaga, que o painel manda pelo
-- servidor desde 28/11). Nulo é "não lido" (Google, ou dia antes desta
-- versão), nunca zero.

alter table public.anuncios_itens
  add column compras_clique numeric,
  add column valor_clique   numeric,
  add column compras_vista  numeric,
  add column valor_vista    numeric,
  add column pagas          numeric,
  add column valor_pagas    numeric;

comment on column public.anuncios_itens.compras_clique is 'Meta: compras de quem clicou no anúncio, em até 7 dias depois do clique. Nulo quando não lido.';
comment on column public.anuncios_itens.compras_vista is 'Meta: compras de quem só viu o anúncio, em até 1 dia. Nulo quando não lido.';
comment on column public.anuncios_itens.pagas is 'Meta: o evento CompraPaga (pedido pago) atribuído ao item. Nulo antes de 28/11/2026, quando o envio pelo servidor começou.';

create or replace function public.resumo_de_anuncios(p_de date, p_ate date, p_plataforma text)
 returns jsonb
 language sql
 stable
 set search_path to ''
as $function$
  select coalesce(jsonb_agg(to_jsonb(t)), '[]'::jsonb)
  from (
    select
      nivel,
      item_id as id,
      (array_agg(nome order by dia desc))[1] as nome,
      (array_agg(campanha_id order by dia desc))[1] as campanha_id,
      (array_agg(conjunto_id order by dia desc))[1] as conjunto_id,
      (array_agg(tipo order by dia desc))[1] as tipo,
      (array_agg(ativo order by dia desc))[1] as ativo,
      sum(gasto) as gasto,
      sum(impressoes) as impressoes,
      sum(cliques) as cliques,
      sum(cliques_todos) as cliques_todos,
      sum(visitas) as visitas,
      sum(carrinhos) as carrinhos,
      sum(checkouts) as checkouts,
      sum(compras) as compras,
      sum(valor) as valor,
      sum(conversas) as conversas,
      sum(compras_clique) as compras_clique,
      sum(valor_clique) as valor_clique,
      sum(compras_vista) as compras_vista,
      sum(valor_vista) as valor_vista,
      sum(pagas) as pagas,
      sum(valor_pagas) as valor_pagas,
      -- Dias do período sem a leitura por janela: a tela avisa que a parte
      -- por clique está incompleta em vez de mostrar um número menor.
      count(distinct dia) filter (where p_plataforma = 'meta' and compras_clique is null and (compras > 0)) as dias_sem_janela,
      count(distinct dia) as dias,
      max(dia) as ultimo_dia
    from public.anuncios_itens
    where plataforma = p_plataforma and dia between p_de and p_ate
    group by nivel, item_id
  ) t;
$function$;
