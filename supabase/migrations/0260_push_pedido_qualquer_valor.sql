-- Cartão 150 (17/12/2026): o aviso de pedido travado no cartão (categoria "pedidos", 0242) passa a valer
-- para qualquer valor. Pedido do Filipe: os vendedores vão chamar todo cliente que travou no pagamento, e
-- o limite de R$ 800 deixava de fora o grosso da loja (ticket de uns R$ 500). O resto da régua não muda.
-- A função é a que está no banco, com a linha do limite tirada.

CREATE OR REPLACE FUNCTION public.push_pendentes()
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

  -- Cartão 113: pedido travado no cartão (desde o cartão 150, de qualquer valor). Um aviso por cliente por dia: as tentativas sem pagamento
  -- das últimas 24 horas viram um caso só, com o número da primeira (a chave não muda quando a pessoa tenta
  -- de novo). Só quando a última tentativa já tem 30 minutos (antes disso a pessoa ainda pode estar
  -- tentando, e o cartão que demora costuma entrar em meia hora) e no máximo 12 horas, de qualquer valor
  -- (cartão 150; até 17/12/2026 só pedido de R$ 800 ou mais) e só se ninguém pegou o caso: o cliente não pagou depois (a mesma régua da fila de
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
     where c.ultima < now() - interval '30 minutes'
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
