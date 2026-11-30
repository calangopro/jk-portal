-- 0223: a Saúde vigia o coletor de origem e as compras informadas pelas plataformas (cartão 105).
--
-- Até aqui a Saúde olhava as rotinas e os destinos dos contatos. Ficavam de
-- fora três dados que param sem aviso: os itens de campanha (que já gravam em
-- `sync_logs` e passam a ter linha própria na tela, sem mudar nada aqui), o
-- coletor de origem (`origem_toques`) e as compras que o Meta e o Google
-- informam (gasto alto com zero compra é pixel ou conversão parada).

create or replace function public.saude_das_ligacoes()
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select case when not public.is_admin() then null else jsonb_build_object(
    'agora', now(),
    'rotinas', (select coalesce(jsonb_agg(to_jsonb(r)), '[]'::jsonb) from public.rotinas_pulso r),
    'leituras', (
      select coalesce(jsonb_agg(x), '[]'::jsonb) from (
        select jsonb_build_object(
          'fonte', s.source,
          'ultima_em', max(s.created_at),
          'ultima_boa_em', max(s.created_at) filter (where s.status = 'success'),
          'ultimo_status', (array_agg(s.status order by s.created_at desc))[1],
          'ultimo_erro', (array_agg(left(s.error, 200) order by s.created_at desc) filter (where s.status <> 'success'))[1]
        ) as x
        from public.sync_logs s
        where s.created_at > now() - interval '30 days'
        group by s.source
      ) t
    ),
    -- O estado de cada destino é o do ÚLTIMO envio de cada contato: contato que
    -- falhou e depois entrou conta como entregue.
    'destinos', (
      select coalesce(jsonb_agg(x), '[]'::jsonb) from (
        select jsonb_build_object(
          'destino', d.key,
          'ok', count(*) filter (where d.value->>'status' = 'ok'),
          'erro', count(*) filter (where d.value->>'status' = 'erro'),
          'sem_chave', count(*) filter (where d.value->>'status' = 'sem_chave'),
          'ignorado', count(*) filter (where d.value->>'status' = 'ignorado'),
          'ultimo_ok_em', max(l.criado_em) filter (where d.value->>'status' = 'ok'),
          'erro_desde', min(l.criado_em) filter (where d.value->>'status' = 'erro'),
          'ultimo_erro', (array_agg(left(d.value->>'erro', 160) order by l.criado_em desc) filter (where d.value->>'status' = 'erro'))[1],
          -- Gastou as tentativas e saiu da fila de reenvio: só volta pelo botão de Integrações.
          'fora_da_fila', count(*) filter (where d.value->>'status' = 'erro' and not l.envio_pendente)
        ) as x
        from public.leads l, jsonb_each(l.envios) d
        where l.criado_em > now() - interval '90 days'
        group by d.key
      ) t
    ),
    'contatos', (select count(*) from public.leads where criado_em > now() - interval '90 days'),
    -- Cartão 105: o coletor de origem. Chegadas anotadas em 24 horas e quantos pedidos pagos de 7 dias
    -- estão ligados a uma chegada (pela sessão da loja ou pelo número visto na página de confirmação).
    'coletor', jsonb_build_object(
      'chegadas_24h', (select count(*) from public.origem_toques o where o.em > now() - interval '24 hours'),
      'ultima_chegada_em', (select max(o.em) from public.origem_toques o where o.em > now() - interval '30 days'),
      'pagos_7d', (select count(*) from public.tray_pedidos t where t.situacao = 'pago' and t.dia > (now() at time zone 'America/Sao_Paulo')::date - 7),
      'pagos_ligados_7d', (
        select count(*) from public.tray_pedidos t
        where t.situacao = 'pago' and t.dia > (now() at time zone 'America/Sao_Paulo')::date - 7
          and (exists (select 1 from public.origem_toques o where t.sessao is not null and o.sessao = t.sessao)
               or exists (select 1 from public.origem_pedidos op where op.pedido = t.pedido)))
    ),
    -- Cartão 105: gasto e compras INFORMADAS por cada plataforma nos dois últimos dias fechados. Gasto alto
    -- com zero compra informada é pixel, API de conversões ou etiqueta parada.
    'anuncios', (
      select coalesce(jsonb_agg(jsonb_build_object('plataforma', x.plataforma, 'gasto', x.gasto, 'compras', x.compras)), '[]'::jsonb)
      from (
        select i.plataforma, coalesce(sum(i.gasto), 0) as gasto, coalesce(sum(i.compras), 0) as compras
        from public.anuncios_itens i
        where i.nivel = 'campanha'
          and i.dia between (now() at time zone 'America/Sao_Paulo')::date - 2 and (now() at time zone 'America/Sao_Paulo')::date - 1
        group by i.plataforma
      ) x
    ),
    -- O que está esperando por uma rotina que só roda quando há o que fazer.
    'pendencias', jsonb_build_object(
      'leads_esperando', (select count(*) from public.leads where envio_pendente and criado_em < now() - interval '40 minutes'),
      'agendados_vencidos', (
        select count(*) from public.contents
        where scheduled_at is not null and scheduled_at < now() - interval '20 minutes' and status in ('draft', 'in_review')
      ),
      'redes_vencidos', (
        select count(*) from public.redes_envios
        where status in ('agendado', 'processando') and coalesce(proxima_tentativa, agendado_para) < now() - interval '10 minutes'
      )
    )
  ) end
$function$;
