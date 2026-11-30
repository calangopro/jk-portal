-- 0221: "vendidos" de cada produto pelos pedidos pagos, e não pelo contador da Tray (cartão 103).
--
-- O veredito de preço, a cobertura do custo, a Consulta e a fila de fotos
-- pesavam cada produto pelo `quantity_sold` da Tray, que conta desde sempre:
-- em 29/11 a Eternal Love tinha 802 no contador e 113 pagos em 90 dias, a
-- Elegance 328 e 147, ou seja, a que vende mais hoje pesava menos. Daqui para
-- frente vale o que foi PAGO nos últimos dias (90 por padrão), peça por peça.
--
-- Devolve só a contagem por produto, sem valor nem cliente: abre para quem
-- vê o catálogo, a consulta ou a margem, e para a chave de serviço.

create or replace function public.vendidos_por_produto(p_dias integer default 90)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_dias integer := least(greatest(coalesce(p_dias, 90), 1), 730);
  v_hoje date := (now() at time zone 'America/Sao_Paulo')::date;
begin
  if coalesce((select auth.role()), '') <> 'service_role'
     and not (coalesce(public.tem_acesso('catalogo'), false) or coalesce(public.tem_acesso('consulta'), false)
              or coalesce(public.tem_acesso('margem'), false) or coalesce(public.is_staff(), false)) then
    return null;
  end if;
  return coalesce((
    select jsonb_object_agg(x.tray_id, x.qtd)
    from (
      select i->>'produto_tray_id' as tray_id,
             sum(greatest(coalesce(round(nullif(i->>'quantidade', '')::numeric), 1), 1))::integer as qtd
      from public.tray_pedidos t
      cross join lateral jsonb_array_elements(case when jsonb_typeof(t.itens) = 'array' then t.itens else '[]'::jsonb end) i
      where t.situacao = 'pago' and t.dia > v_hoje - v_dias
        and nullif(i->>'produto_tray_id', '') is not null
        and coalesce(nullif(i->>'preco', '')::numeric, 0) > 0
      group by 1
    ) x
  ), '{}'::jsonb);
end;
$$;

revoke all on function public.vendidos_por_produto(integer) from public, anon;
grant execute on function public.vendidos_por_produto(integer) to authenticated, service_role;
