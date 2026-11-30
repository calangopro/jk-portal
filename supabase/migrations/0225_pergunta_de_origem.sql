-- 0225: "Onde você conheceu a JK?", com um toque, na página de obrigado (cartão 118).
--
-- A UTM só enxerga o clique feito no mesmo navegador da compra. Quem viu o
-- anúncio no Instagram e comprou pela busca do Google chega como "Google", e
-- só a própria pessoa sabe onde conheceu a JK. O coletor (`o.js`) pergunta na
-- confirmação do pedido, e a resposta fica aqui.
--
-- Quem grava é a rota `/api/origem/resposta`, com a chave de serviço. A
-- resposta só VALE quando o visitante que respondeu é o mesmo que a loja viu
-- fazer o pedido (pela página de confirmação ou pela sessão da Tray): é o que
-- impede alguém de responder por um pedido que não é dele. Por isso a chave é
-- (pedido, visitante), e uma resposta forjada não toma o lugar da verdadeira.

create table public.origem_respostas (
  pedido    bigint not null check (pedido > 0),
  visitante uuid not null,
  resposta  text not null check (resposta in ('instagram', 'facebook', 'tiktok', 'google', 'youtube', 'indicacao', 'loja', 'outro')),
  em        timestamptz not null default now(),
  primary key (pedido, visitante)
);

comment on table public.origem_respostas is
  'A resposta do cliente a "Onde você conheceu a JK?", na página de obrigado. Vale só a do visitante que a loja viu fazer o pedido.';

alter table public.origem_respostas enable row level security;
revoke all on public.origem_respostas from anon, authenticated;

-- A resposta que vale para cada pedido: a do visitante ligado a ele.
create or replace function public.respostas_validas(p_de date, p_ate date)
 returns table (pedido bigint, resposta text, em timestamptz)
 language sql
 stable
 set search_path to ''
as $function$
  select distinct on (r.pedido) r.pedido, r.resposta, r.em
  from public.origem_respostas r
  join public.tray_pedidos t on t.pedido = r.pedido
  where t.dia between p_de and p_ate
    and (
      exists (select 1 from public.origem_pedidos op where op.pedido = r.pedido and op.visitante = r.visitante)
      or exists (select 1 from public.origem_toques o where t.sessao is not null and o.sessao = t.sessao and o.visitante = r.visitante)
    )
  order by r.pedido, r.em;
$function$;

revoke all on function public.respostas_validas(date, date) from public, anon, authenticated;

-- O que o cliente disse em um pedido, para a gaveta. Mesmo acesso de `origem_do_pedido`.
create or replace function public.resposta_do_pedido(p_numero bigint)
 returns jsonb
 language sql
 stable
 security definer
 set search_path to ''
as $function$
  select case when not (
      coalesce((select public.tem_acesso('vendas')), false)
      or coalesce((select public.tem_acesso('trafego')), false)
      or coalesce((select public.tem_acesso('lancar_venda')), false)
      or coalesce((select public.tem_acesso('recuperacao')), false)
      or coalesce((select public.tem_acesso('suporte')), false)
      or coalesce((select public.tem_acesso('fabrica')), false)
    ) then null
  else (
    select jsonb_build_object('resposta', v.resposta, 'em', v.em)
    from public.tray_pedidos t
    cross join lateral public.respostas_validas(t.dia, t.dia) v
    where t.pedido = p_numero and v.pedido = t.pedido
    limit 1
  ) end;
$function$;

revoke all on function public.resposta_do_pedido(bigint) from public, anon;
grant execute on function public.resposta_do_pedido(bigint) to authenticated;

-- As respostas do período ao lado do canal que a UTM deu, para a tela de origem.
create or replace function public.respostas_de_origem(p_de date, p_ate date)
 returns jsonb
 language sql
 stable
 security definer
 set search_path to ''
as $function$
  select case when not (
      coalesce((select public.tem_acesso('trafego')), false)
      or coalesce((select public.tem_acesso('vendas')), false)
    ) then '[]'::jsonb
  else coalesce((
    select jsonb_agg(jsonb_build_object(
      'pedido', v.pedido, 'resposta', v.resposta, 'situacao', o.situacao, 'canal', o.canal, 'plataforma', o.plataforma
    ) order by v.pedido desc)
    from public.respostas_validas(p_de, p_ate) v
    left join public.origem_resolvida(p_de, p_ate) o on o.pedido = v.pedido
  ), '[]'::jsonb) end;
$function$;

revoke all on function public.respostas_de_origem(date, date) from public, anon;
grant execute on function public.respostas_de_origem(date, date) to authenticated;
