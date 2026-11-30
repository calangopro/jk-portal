-- 0228: o resumo da manhã da diretoria (cartão 110).
--
-- Três frases por dia, por push às 8h e no alto da Visão geral: a venda de
-- ontem contra o normal do mesmo dia da semana, o que saiu do trilho
-- (cartão recusado, canal zerado, gasto fora do normal) e a decisão do dia.
-- O banco entrega os números crus; quem decide e escreve a frase é
-- `src/lib/painel/resumo-da-manha.ts`, regra escrita e testada, sem modelo
-- de linguagem (frase de modelo pode trocar um número, e esta é a frase que
-- a diretoria lê para decidir o dia).

create or replace function public.resumo_da_manha(p_dia date default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_dia date := coalesce(p_dia, (now() at time zone 'America/Sao_Paulo')::date - 1);
begin
  if coalesce((select auth.role()), '') <> 'service_role' and not coalesce(public.tem_acesso('vendas'), false) then
    return null;
  end if;
  return jsonb_build_object(
    'dia', v_dia,
    -- Oito semanas e um dia: dá o mesmo dia da semana oito vezes para trás e o cartão de 28 dias.
    'dias', (
      select jsonb_agg(jsonb_build_object(
               'dia', d.dia::date, 'pagos', coalesce(x.pagos, 0), 'valor', coalesce(x.valor, 0), 'criados', coalesce(x.criados, 0),
               'criados_cartao', coalesce(x.cc, 0), 'pagos_cartao', coalesce(x.pc, 0)) order by d.dia)
      from generate_series((v_dia - 56)::timestamp, v_dia::timestamp, interval '1 day') d(dia)
      left join lateral (
        select count(*) filter (where t.situacao = 'pago') as pagos,
               sum(t.total) filter (where t.situacao = 'pago') as valor,
               count(*) as criados,
               count(*) filter (where t.pagamento_tipo ilike '%cart%') as cc,
               count(*) filter (where t.pagamento_tipo ilike '%cart%' and t.situacao = 'pago') as pc
        from public.tray_pedidos t where t.dia = d.dia::date
      ) x on true
    ),
    -- A origem de cada pedido pago, pela mesma régua de Vendas (0214). Quem traduz em canal é o código.
    'origens', coalesce((
      select jsonb_agg(jsonb_build_object('dia', o.dia, 'origem', o.origem, 'pedidos', o.n))
      from (
        select t.dia,
               case when c.canal is not null and c.canal <> 'direto' then '@' || c.canal else coalesce(nullif(t.utm_source, ''), '@' || c.canal, '') end as origem,
               count(*) as n
        from public.tray_pedidos t
        left join public.canal_anotado_dos_pedidos(v_dia - 14, v_dia) c on c.pedido = t.pedido
        where t.dia between v_dia - 14 and v_dia and t.situacao = 'pago'
        group by 1, 2
      ) o
    ), '[]'::jsonb),
    'gasto', coalesce((
      select jsonb_agg(jsonb_build_object('dia', g.dia, 'plataforma', g.plataforma, 'gasto', g.gasto))
      from public.anuncios_gasto g
      where g.campanha = '' and g.dia between v_dia - 14 and v_dia
    ), '[]'::jsonb),
    -- Quem travou no cartão ontem e ainda não pagou: é o que a decisão manda chamar.
    'travados', (
      select jsonb_build_object('clientes', count(distinct x.cliente), 'valor', coalesce(sum(x.maior), 0))
      from (
        select coalesce(t.cliente_telefone, t.cliente_email, t.cliente_codigo) as cliente, max(t.total) as maior
        from public.tray_pedidos t
        where t.dia = v_dia and t.situacao <> 'pago' and t.pagamento_tipo ilike '%cart%'
          and not exists (
            select 1 from public.tray_pedidos q
            where coalesce(q.cliente_telefone, q.cliente_email, q.cliente_codigo) = coalesce(t.cliente_telefone, t.cliente_email, t.cliente_codigo)
              and q.situacao = 'pago' and q.feito_em >= t.feito_em - interval '2 hours')
        group by 1
      ) x
    )
  );
end;
$$;

revoke all on function public.resumo_da_manha(date) from public, anon;
grant execute on function public.resumo_da_manha(date) to authenticated, service_role;
