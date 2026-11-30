-- 0243: o retrato diário de preço e a venda por mês de cada produto (cartão 112).
--
-- `precos_do_dia` guarda, por dia de São Paulo, o preço que a loja cobrava de
-- cada produto ativo: o cheio, a promoção que valia e o praticado (o que o
-- cliente pagaria). Quem grava é a rotina de sincronização com a Tray, de quinze
-- em quinze minutos, pela mesma conta do site (`precoVigente`), e só o que mudou
-- desde a última rodada do dia: o que fica é o último preço do dia. Não há como
-- reconstruir os dias de antes (a Tray não guarda histórico de preço); para o
-- passado, `venda_por_mes_dos_produtos` usa o preço PAGO nos pedidos.
--
-- Só a diretoria lê (área `margem`): o preço é público, mas a tabela fica ao lado
-- do custo e da margem. Escreve só a chave de serviço.

create table public.precos_do_dia (
  dia date not null,
  tray_id text not null,
  cheio numeric(12, 2),
  promocional numeric(12, 2),
  praticado numeric(12, 2),
  disponivel boolean not null default true,
  atualizado_em timestamptz not null default now(),
  primary key (dia, tray_id)
);

create index precos_do_dia_produto_idx on public.precos_do_dia (tray_id, dia desc);

alter table public.precos_do_dia enable row level security;
create policy precos_do_dia_margem_le on public.precos_do_dia
  for select to authenticated using ((select public.tem_acesso('margem')));
revoke all on public.precos_do_dia from anon;
revoke insert, update, delete, truncate on public.precos_do_dia from authenticated;

-- A venda de cada produto por mês: peças pagas, receita, pedidos e o preço
-- mediano PAGO por peça (item com preço zero é brinde e fica fora), mais o
-- praticado médio do retrato diário quando o mês tem retrato. É a base do antes
-- e depois de preço na Margem e no conector.
create or replace function public.venda_por_mes_dos_produtos(p_codigos text[], p_meses integer default 6)
returns jsonb
language plpgsql
stable
security definer
set search_path to ''
as $$
declare
  v_hoje date := (now() at time zone 'America/Sao_Paulo')::date;
  v_meses integer := least(greatest(coalesce(p_meses, 6), 1), 24);
  v_desde date;
begin
  if coalesce((select auth.role()), '') <> 'service_role' and not coalesce(public.tem_acesso('margem'), false) then
    return null;
  end if;
  v_desde := (date_trunc('month', v_hoje) - make_interval(months => v_meses - 1))::date;
  return coalesce((
    with itens as (
      select i->>'produto_tray_id' as produto,
             to_char(t.dia, 'YYYY-MM') as mes,
             t.pedido,
             nullif(i->>'preco', '')::numeric as preco,
             greatest(coalesce(round(nullif(i->>'quantidade', '')::numeric), 1), 1) as qtd
        from public.tray_pedidos t
        cross join lateral jsonb_array_elements(case when jsonb_typeof(t.itens) = 'array' then t.itens else '[]'::jsonb end) i
       where t.situacao = 'pago'
         and t.dia >= v_desde
         and i->>'produto_tray_id' = any (p_codigos)
         and coalesce(nullif(i->>'preco', '')::numeric, 0) > 0
    ), venda as (
      select produto, mes,
             sum(qtd)::integer as pecas,
             round(sum(preco * qtd), 2) as receita,
             count(distinct pedido)::integer as pedidos,
             round(percentile_cont(0.5) within group (order by preco)::numeric, 2) as preco_mediano
        from itens
       group by produto, mes
    ), retrato as (
      select tray_id as produto, to_char(dia, 'YYYY-MM') as mes,
             round(avg(praticado), 2) as praticado_medio,
             count(*)::integer as dias_com_retrato
        from public.precos_do_dia
       where dia >= v_desde and tray_id = any (p_codigos) and praticado is not null
       group by 1, 2
    )
    select jsonb_agg(jsonb_build_object(
             'produto', coalesce(v.produto, r.produto),
             'mes', coalesce(v.mes, r.mes),
             'pecas', coalesce(v.pecas, 0),
             'receita', coalesce(v.receita, 0),
             'pedidos', coalesce(v.pedidos, 0),
             'preco_mediano', v.preco_mediano,
             'praticado_medio', r.praticado_medio,
             'dias_com_retrato', coalesce(r.dias_com_retrato, 0))
           order by coalesce(v.produto, r.produto), coalesce(v.mes, r.mes))
      from venda v
      full join retrato r on r.produto = v.produto and r.mes = v.mes
  ), '[]'::jsonb);
end $$;

revoke all on function public.venda_por_mes_dos_produtos(text[], integer) from public, anon;
grant execute on function public.venda_por_mes_dos_produtos(text[], integer) to authenticated, service_role;

-- O dia a dia do teste de preço: o praticado do retrato e as peças pagas de cada
-- produto, dia por dia, nos últimos dias. É o que mede um teste de 14 dias com a
-- data exata da troca (o retrato só existe de 30/11/2026 em diante).
create or replace function public.retrato_e_venda_por_dia(p_codigos text[], p_dias integer default 60)
returns jsonb
language plpgsql
stable
security definer
set search_path to ''
as $$
declare
  v_hoje date := (now() at time zone 'America/Sao_Paulo')::date;
  v_desde date := v_hoje - least(greatest(coalesce(p_dias, 60), 7), 180);
begin
  if coalesce((select auth.role()), '') <> 'service_role' and not coalesce(public.tem_acesso('margem'), false) then
    return null;
  end if;
  return coalesce((
    with venda as (
      select i->>'produto_tray_id' as produto, t.dia,
             sum(greatest(coalesce(round(nullif(i->>'quantidade', '')::numeric), 1), 1))::integer as pecas
        from public.tray_pedidos t
        cross join lateral jsonb_array_elements(case when jsonb_typeof(t.itens) = 'array' then t.itens else '[]'::jsonb end) i
       where t.situacao = 'pago' and t.dia >= v_desde
         and i->>'produto_tray_id' = any (p_codigos)
         and coalesce(nullif(i->>'preco', '')::numeric, 0) > 0
       group by 1, 2
    ), retrato as (
      select tray_id as produto, dia, praticado
        from public.precos_do_dia
       where dia >= v_desde and tray_id = any (p_codigos)
    )
    select jsonb_agg(jsonb_build_object(
             'produto', coalesce(v.produto, r.produto),
             'dia', coalesce(v.dia, r.dia),
             'pecas', coalesce(v.pecas, 0),
             'praticado', r.praticado)
           order by coalesce(v.produto, r.produto), coalesce(v.dia, r.dia))
      from venda v
      full join retrato r on r.produto = v.produto and r.dia = v.dia
  ), '[]'::jsonb);
end $$;

revoke all on function public.retrato_e_venda_por_dia(text[], integer) from public, anon;
grant execute on function public.retrato_e_venda_por_dia(text[], integer) to authenticated, service_role;
