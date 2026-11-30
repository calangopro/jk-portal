-- 0229: o resumo da manhã também por push, às 8h, para a diretoria (cartão 110).
--
-- Categoria nova de aviso, "manha". Os aparelhos que já recebiam tudo passam a
-- receber o resumo também; quem quiser, desliga na tela de avisos.

alter table public.push_aparelhos drop constraint push_aparelhos_avisar_check;
alter table public.push_aparelhos add constraint push_aparelhos_avisar_check
  check (avisar <@ array['chat', 'suporte', 'kommo', 'manha']::text[]);
alter table public.push_aparelhos alter column avisar set default array['chat', 'suporte', 'kommo', 'manha']::text[];
update public.push_aparelhos set avisar = avisar || array['manha']::text[]
 where avisar @> array['chat', 'suporte', 'kommo']::text[] and not ('manha' = any (avisar));

create or replace function public.push_inscrever(
  p_endpoint text, p_p256dh text, p_auth text, p_tipo text, p_navegador text, p_avisar text[] default null
) returns jsonb
language plpgsql security definer set search_path to '' as $$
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
          coalesce(p_avisar, array['chat', 'suporte', 'kommo', 'manha']::text[]))
  on conflict (endpoint) do update
    set pessoa = excluded.pessoa, p256dh = excluded.p256dh, auth = excluded.auth,
        tipo = excluded.tipo, navegador = excluded.navegador,
        avisar = coalesce(p_avisar, public.push_aparelhos.avisar),
        ultimo_erro = null
  returning id into v_id;
  return jsonb_build_object('id', v_id);
end $$;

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
  v_saida jsonb := '[]'::jsonb;
begin
  if coalesce(auth.role(), '') <> 'service_role' and current_user not in ('postgres', 'service_role', 'supabase_admin') then
    raise exception 'sem_acesso';
  end if;

  -- O que já foi avisado há mais de uma semana não segura mais nada.
  delete from public.push_enviados where em < now() - interval '7 days';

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
