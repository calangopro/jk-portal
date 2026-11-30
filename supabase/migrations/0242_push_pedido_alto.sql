-- 0242: aviso por push de pedido alto travado no cartão (cartão 113).
--
-- O cartão paga 56% dos pedidos contra 83% do Pix, e o pedido alto é o que mais
-- trava (ticket médio de R$ 1.026 nos pedidos de cartão não pagos em 30 dias).
-- Quem tem a área `recuperacao` (vendas, gerente e diretoria) recebe um aviso
-- por cliente, meia hora depois da última tentativa, e o toque abre a fila de
-- recuperação. Categoria nova, "pedidos". O aviso leva só o número do pedido e
-- quantas tentativas: nunca o valor nem o nome do cliente (a tela bloqueada é
-- lida por quem estiver perto).
--
-- Medido antes de escolher os números (30 dias até 29/11): dos 13 pedidos de
-- cartão que saíram de "aguardando" para pago, 12 entraram em até meia hora
-- (lidos pela rotina de dez em dez minutos) e 1 entre uma e três horas. Pedidos
-- de cartão de R$ 800 ou mais que não pagaram: 23, de 13 clientes que não
-- pagaram depois. A régua desta migration, refeita de dez em dez minutos sobre
-- esses 30 dias, daria 18 avisos (de 15 clientes), metade deles às 8h, com a
-- noite acumulada.

alter table public.push_aparelhos drop constraint push_aparelhos_avisar_check;
alter table public.push_aparelhos add constraint push_aparelhos_avisar_check
  check (avisar <@ array['chat', 'suporte', 'kommo', 'manha', 'pedidos']::text[]);
alter table public.push_aparelhos alter column avisar set default array['chat', 'suporte', 'kommo', 'manha', 'pedidos']::text[];
-- Quem deixou tudo ligado passa a receber também; quem desligou alguma coisa escolhe na tela.
update public.push_aparelhos set avisar = avisar || array['pedidos']::text[]
 where avisar @> array['chat', 'suporte', 'kommo']::text[] and not ('pedidos' = any (avisar));

create or replace function public.push_inscrever(p_endpoint text, p_p256dh text, p_auth text, p_tipo text, p_navegador text, p_avisar text[] DEFAULT NULL::text[])
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_eu uuid := (select auth.uid());
  v_id bigint;
begin
  if v_eu is null or not coalesce(public.tem_acesso('time'), false) then
    raise exception 'sem_acesso';
  end if;
  insert into public.push_estado (pessoa) values (v_eu) on conflict (pessoa) do nothing;
  insert into public.push_aparelhos (pessoa, endpoint, p256dh, auth, tipo, navegador, avisar)
  values (v_eu, p_endpoint, p_p256dh, p_auth,
          case when p_tipo = 'celular' then 'celular' else 'computador' end,
          left(nullif(btrim(p_navegador), ''), 60),
          coalesce(p_avisar, array['chat', 'suporte', 'kommo', 'manha', 'pedidos']::text[]))
  on conflict (endpoint) do update
    set pessoa = excluded.pessoa, p256dh = excluded.p256dh, auth = excluded.auth,
        tipo = excluded.tipo, navegador = excluded.navegador,
        avisar = coalesce(p_avisar, public.push_aparelhos.avisar),
        ultimo_erro = null
  returning id into v_id;
  return jsonb_build_object('id', v_id);
end $function$;

create or replace function public.push_pendentes()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_claims text := current_setting('request.jwt.claims', true);
  v_sub text := current_setting('request.jwt.claim.sub', true);
  v_atencao interval := interval '30 minutes';
  r record;
  v_kommo jsonb;
  v_travados jsonb;
  v_saida jsonb := '[]'::jsonb;
begin
  if coalesce(auth.role(), '') <> 'service_role' and current_user not in ('postgres', 'service_role', 'supabase_admin') then
    raise exception 'sem_acesso';
  end if;

  -- O que já foi avisado há mais de uma semana não segura mais nada.
  delete from public.push_enviados where em < now() - interval '7 days';

  -- Cartão 113: pedido alto travado no cartão. Um aviso por cliente por dia: as tentativas sem pagamento
  -- das últimas 24 horas viram um caso só, com o número da primeira (a chave não muda quando a pessoa tenta
  -- de novo). Só quando a última tentativa já tem 30 minutos (antes disso a pessoa ainda pode estar
  -- tentando, e o cartão que demora costuma entrar em meia hora) e no máximo 12 horas, só se algum pedido
  -- passa de R$ 800 e só se ninguém pegou o caso: o cliente não pagou depois (a mesma régua da fila de
  -- recuperação, duas horas antes da primeira tentativa), a fila não tem caso aberto e não há venda por
  -- fora ligada. Só das 8h às 22h de São Paulo: o pedido da madrugada avisa às 8h. É calculado uma vez e
  -- vai a quem tem a área `recuperacao`.
  v_travados := '[]'::jsonb;
  if extract(hour from now() at time zone 'America/Sao_Paulo') between 8 and 21 then
    with tentativas as (
      select t.pedido, t.feito_em, t.total, t.cliente_telefone,
             coalesce(t.cliente_telefone, t.cliente_email, t.cliente_codigo) as cliente
        from public.tray_pedidos t
       where t.dia >= ((now() - interval '24 hours') at time zone 'America/Sao_Paulo')::date
         and t.feito_em > now() - interval '24 hours'
         and t.situacao in ('cancelado', 'aguardando')
         and t.pagamento_tipo ilike 'cart%'
    ), por_cliente as (
      select cliente,
             min(feito_em) as primeira, max(feito_em) as ultima, max(total) as maior, count(*) as tentativas,
             (array_agg(pedido order by feito_em))[1] as pedido,
             array_agg(pedido) as pedidos,
             max(cliente_telefone) as telefone
        from tentativas
       where cliente is not null
       group by cliente
    )
    select coalesce(jsonb_agg(jsonb_build_object('pedido', c.pedido, 'desde', c.primeira, 'tentativas', c.tentativas) order by c.primeira), '[]'::jsonb)
      into v_travados
      from por_cliente c
     where c.maior >= 800
       and c.ultima < now() - interval '30 minutes'
       and c.ultima > now() - interval '12 hours'
       and not exists (
         select 1 from public.tray_pedidos q
          where coalesce(q.cliente_telefone, q.cliente_email, q.cliente_codigo) = c.cliente
            and q.situacao = 'pago' and q.feito_em >= c.primeira - interval '2 hours')
       and not exists (select 1 from public.recuperacao_casos s where s.pedido = any (c.pedidos))
       and not exists (
         select 1 from public.vendas_avulsas v
          where v.estornada_em is null
            and (v.pedido_recuperado = any (c.pedidos)
                 or (c.telefone is not null and v.cliente_telefone = c.telefone and v.feita_em >= c.primeira - interval '2 hours')));
  end if;

  for r in
    select e.*
      from public.push_estado e
      join public.profiles p on p.id = e.pessoa and p.is_active
     where exists (select 1 from public.push_aparelhos a where a.pessoa = e.pessoa)
  loop
    perform set_config('request.jwt.claim.sub', r.pessoa::text, true);
    perform set_config('request.jwt.claims', jsonb_build_object('sub', r.pessoa, 'role', 'authenticated')::text, true);

    v_kommo := null;
    if coalesce(public.tem_acesso('lancar_venda'), false) or coalesce(public.tem_acesso('vendas'), false) or coalesce(public.is_admin(), false) then
      -- A régua de `kommo_meus_negocios` (0179), só com o que entrou na espera desde a última rodada.
      select coalesce(jsonb_agg(jsonb_build_object(
               'id', x.id, 'motivo', x.motivo, 'desde', x.desde, 'funil', f.nome, 'etapa', t.nome) order by x.desde), '[]'::jsonb)
        into v_kommo
        from (
          select n.id, n.funil_id, n.etapa_id,
                 case when s.sem_resposta and n.ultima_msg_cliente_em < now() - v_atencao then 'sem_resposta' else 'esperando_vendedor' end as motivo,
                 case when s.sem_resposta and n.ultima_msg_cliente_em < now() - v_atencao then n.ultima_msg_cliente_em else n.etapa_desde end as desde
            from public.kommo_negocios n
            join public.kommo_mapa m on m.usuario_id = n.responsavel_id and m.profile_id = r.pessoa
            left join public.fases_da_kommo fa on fa.funil_id = n.funil_id and fa.etapa_id = n.etapa_id
            cross join lateral (select coalesce(n.ultima_msg_cliente_em > coalesce(n.ultima_msg_loja_em, '-infinity'::timestamptz), false) as sem_resposta) s
           where not n.apagado
             and n.etapa_id not in (142, 143)
             and coalesce(fa.fase, '') not in ('ganho', 'perdido', 'pos_venda')
             and ((s.sem_resposta and n.ultima_msg_cliente_em < now() - v_atencao)
                  or (fa.fase = 'esperando_vendedor' and n.etapa_desde < now() - v_atencao))
        ) x
        left join public.kommo_funis f on f.id = x.funil_id
        left join public.kommo_etapas t on t.id = x.etapa_id and t.funil_id = x.funil_id
       where x.desde + v_atencao > r.kommo_desde - interval '1 minute'
       limit 20;
    end if;

    v_saida := v_saida || jsonb_build_array(jsonb_build_object(
      'pessoa', r.pessoa,
      'a_vista', coalesce(r.a_vista_ate > now(), false),
      'no_minuto', (select count(*) from public.push_enviados x where x.pessoa = r.pessoa and x.em > now() - interval '60 seconds'),
      'chat', public.chat_para_avisar(r.chat_desde),
      'suporte', public.suporte_para_avisar(r.suporte_desde),
      'kommo', v_kommo,
      'pedidos', case when coalesce(public.tem_acesso('recuperacao'), false) then v_travados else '[]'::jsonb end,
      -- Cartão 110: o resumo da manhã, para a diretoria, das 8h ao meio-dia de São Paulo (passou disso, o dia
      -- já andou e o resumo fica só na Visão geral). A chave do dia não deixa repetir.
      'manha', coalesce(public.is_admin(), false) and extract(hour from now() at time zone 'America/Sao_Paulo') between 8 and 11,
      'agora', now(),
      'aparelhos', (select coalesce(jsonb_agg(jsonb_build_object(
          'id', a.id, 'endpoint', a.endpoint, 'p256dh', a.p256dh, 'auth', a.auth, 'avisar', a.avisar)), '[]'::jsonb)
        from public.push_aparelhos a where a.pessoa = r.pessoa)
    ));
  end loop;

  perform set_config('request.jwt.claim.sub', coalesce(v_sub, ''), true);
  perform set_config('request.jwt.claims', coalesce(v_claims, ''), true);
  return v_saida;
end $function$;
