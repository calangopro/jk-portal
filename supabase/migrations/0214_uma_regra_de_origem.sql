-- Cartão 101: uma régua só de origem em todas as telas.
--
-- 1. resumo_de_vendas e raio_x_dos_pedidos punham a etiqueta da exportação da
--    Tray na frente da chegada anotada (0111). A chegada anotada já tem a régua
--    da 0113 (clique em anúncio nos sete dias antes vence chegada orgânica
--    depois), e Origem e Campanhas usam ela: a mesma venda caía num canal em
--    Vendas e em outro em Campanhas. Agora a chegada anotada vem primeiro quando
--    não é acesso direto; a etiqueta da Tray só entra quando a chegada é direta
--    ou não existe (pedido de antes do coletor).
-- 2. historico_do_pedido ainda usava "a última chegada que não é direta" (0105)
--    e podia contradizer o bloco "De qual anúncio veio" da mesma gaveta. Agora
--    lê `origem_das_chegadas`, a mesma função de `origem_resolvida`.
--
-- As funções são recriadas inteiras a partir do que estava no banco em 29/11.

CREATE OR REPLACE FUNCTION public.resumo_de_vendas(p_de date, p_ate date)
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
  with base as (
    select t.*, case when c.canal is not null and c.canal <> 'direto' then '@' || c.canal else coalesce(nullif(t.utm_source, ''), '@' || c.canal, '') end as origem_final
    from public.tray_pedidos t
    left join public.canal_anotado_dos_pedidos(p_de, p_ate) c on c.pedido = t.pedido
    where t.dia between p_de and p_ate
  ),
  pagos as (
    select * from base where situacao = 'pago'
  )
  select jsonb_build_object(
    'totais', (
      select jsonb_build_object(
        'pagos', count(*) filter (where situacao = 'pago'),
        'valor_pago', coalesce(sum(total) filter (where situacao = 'pago'), 0),
        'aguardando', count(*) filter (where situacao = 'aguardando'),
        'valor_aguardando', coalesce(sum(total) filter (where situacao = 'aguardando'), 0),
        'cancelados', count(*) filter (where situacao = 'cancelado'),
        'valor_cancelado', coalesce(sum(total) filter (where situacao = 'cancelado'), 0),
        'frete', coalesce(sum(frete_valor) filter (where situacao = 'pago'), 0),
        'desconto', coalesce(sum(desconto) filter (where situacao = 'pago'), 0),
        'clientes', count(distinct coalesce(cliente_telefone, cliente_email, cliente_codigo))
                      filter (where situacao = 'pago'),
        'com_itens', count(*) filter (where situacao = 'pago' and itens is not null)
      )
      from base
    ),
    'por_dia', coalesce((
      select jsonb_agg(linha order by linha->>'dia')
      from (
        select jsonb_build_object(
          'dia', dia,
          'pagos', count(*) filter (where situacao = 'pago'),
          'valor_pago', coalesce(sum(total) filter (where situacao = 'pago'), 0),
          'aguardando', count(*) filter (where situacao = 'aguardando'),
          'valor_aguardando', coalesce(sum(total) filter (where situacao = 'aguardando'), 0),
          'cancelados', count(*) filter (where situacao = 'cancelado'),
          'valor_cancelado', coalesce(sum(total) filter (where situacao = 'cancelado'), 0)
        ) as linha
        from base
        group by dia
      ) d
    ), '[]'::jsonb),
    'por_hora', coalesce((
      select jsonb_agg(linha order by (linha->>'hora')::int)
      from (
        select jsonb_build_object('hora', hora, 'pagos', count(*), 'valor', sum(total)) as linha
        from (
          select extract(hour from feito_em at time zone 'America/Sao_Paulo')::int as hora, total
          from pagos
        ) x
        group by hora
      ) h
    ), '[]'::jsonb),
    'por_origem', coalesce((
      select jsonb_agg(linha)
      from (
        select jsonb_build_object(
          'origem', origem_final,
          'pagos', count(*) filter (where situacao = 'pago'),
          'valor', coalesce(sum(total) filter (where situacao = 'pago'), 0),
          'criados', count(*)
        ) as linha
        from base
        group by origem_final
      ) o
    ), '[]'::jsonb),
    'por_pagamento', coalesce((
      select jsonb_agg(linha order by (linha->>'valor')::numeric desc)
      from (
        select jsonb_build_object(
          'tipo', coalesce(pagamento_tipo, 'Sem informação'),
          'pagos', count(*) filter (where situacao = 'pago'),
          'valor', coalesce(sum(total) filter (where situacao = 'pago'), 0),
          'criados', count(*),
          'cancelados', count(*) filter (where situacao = 'cancelado')
        ) as linha
        from base
        group by coalesce(pagamento_tipo, 'Sem informação')
      ) f
    ), '[]'::jsonb),
    'produtos', coalesce((
      select jsonb_agg(linha order by (linha->>'valor')::numeric desc, (linha->>'quantidade')::numeric desc)
      from (
        select jsonb_build_object(
          'produto_tray_id', i.produto_tray_id,
          'nome', max(i.nome),
          'quantidade', sum(i.quantidade),
          'valor', sum(coalesce(i.preco, 0) * i.quantidade),
          'pedidos', count(distinct p.pedido),
          'url', max(pr.url),
          'imagem', max(pr.main_image_url)
        ) as linha
        from pagos p
        cross join lateral jsonb_to_recordset(coalesce(p.itens, '[]'::jsonb)) as i(
          produto_tray_id text, nome text, quantidade numeric, preco numeric
        )
        left join public.products pr on pr.tray_id = i.produto_tray_id
        group by i.produto_tray_id
        order by sum(coalesce(i.preco, 0) * i.quantidade) desc, sum(i.quantidade) desc
        limit 20
      ) t
    ), '[]'::jsonb),
    'pedidos', coalesce((
      select jsonb_agg(linha order by (linha->>'feito_em') desc)
      from (
        select jsonb_build_object(
          'pedido', pedido,
          'feito_em', feito_em,
          'cliente', cliente_nome,
          'cidade', cidade,
          'uf', uf,
          'total', total,
          'status', status,
          'situacao', situacao,
          'origem', origem_final,
          'pagamento', pagamento_tipo,
          'itens', (
            select string_agg(i.nome, ' + ')
            from jsonb_to_recordset(coalesce(itens, '[]'::jsonb)) as i(nome text)
          )
        ) as linha
        from base
        order by feito_em desc
        limit 40
      ) u
    ), '[]'::jsonb)
  );
$function$;

CREATE OR REPLACE FUNCTION public.raio_x_dos_pedidos(p_de date, p_ate date)
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
  with base as (
    select
      p.pedido, p.feito_em, p.total, p.situacao,
      coalesce(p.pagamento_tipo, '') as tipo,
      case when c.canal is not null and c.canal <> 'direto' then '@' || c.canal else coalesce(nullif(p.utm_source, ''), '@' || c.canal, '') end as origem,
      coalesce(p.cliente_telefone, p.cliente_email, p.cliente_codigo) as cliente
    from public.tray_pedidos p
    left join public.canal_anotado_dos_pedidos(p_de, p_ate) c on c.pedido = p.pedido
    where p.dia between p_de and p_ate
  ),
  ordenados as (
    select cliente, feito_em, lag(feito_em) over (partition by cliente order by feito_em) as anterior
    from base
    where cliente is not null
  )
  select jsonb_build_object(
    'totais', (
      select jsonb_build_object(
        'pedidos', count(*),
        'pagos', count(*) filter (where situacao = 'pago'),
        'cancelados', count(*) filter (where situacao = 'cancelado'),
        'aguardando', count(*) filter (where situacao = 'aguardando'),
        'valor_pago', coalesce(sum(total) filter (where situacao = 'pago'), 0),
        'valor_cancelado', coalesce(sum(total) filter (where situacao = 'cancelado'), 0),
        'clientes', count(distinct cliente),
        'clientes_que_pagaram', count(distinct cliente) filter (where situacao = 'pago')
      )
      from base
    ),
    'faixas', coalesce((
      select jsonb_agg(to_jsonb(f) order by f.faixa)
      from (
        select
          case when total < 300 then 1 when total < 500 then 2 when total < 800 then 3 when total < 1500 then 4 else 5 end as faixa,
          count(*) as pedidos,
          count(*) filter (where situacao = 'pago') as pagos,
          count(*) filter (where situacao = 'cancelado') as cancelados,
          coalesce(sum(total) filter (where situacao = 'pago'), 0) as valor_pago,
          coalesce(sum(total) filter (where situacao = 'cancelado'), 0) as valor_cancelado
        from base
        group by 1
      ) f
    ), '[]'::jsonb),
    'meios', coalesce((
      select jsonb_agg(to_jsonb(m))
      from (
        select
          tipo,
          count(*) as pedidos,
          count(*) filter (where situacao = 'pago') as pagos,
          count(*) filter (where situacao = 'cancelado') as cancelados,
          coalesce(sum(total) filter (where situacao = 'cancelado'), 0) as valor_cancelado
        from base
        group by tipo
      ) m
    ), '[]'::jsonb),
    'repetidos', (
      select jsonb_build_object('pedidos_a_mais', count(*), 'clientes', count(distinct cliente))
      from ordenados
      where anterior is not null and feito_em - anterior <= interval '72 hours'
    ),
    'por_origem', coalesce((
      select jsonb_agg(to_jsonb(o))
      from (
        select
          origem,
          count(*) as criados,
          count(*) filter (where situacao = 'pago') as pagos,
          count(*) filter (where situacao = 'cancelado') as cancelados,
          coalesce(sum(total) filter (where situacao = 'pago'), 0) as valor_pago,
          coalesce(sum(total) filter (where situacao = 'cancelado'), 0) as valor_cancelado
        from base
        group by origem
      ) o
    ), '[]'::jsonb)
  );
$function$;

CREATE OR REPLACE FUNCTION public.historico_do_pedido(p_numero bigint)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_quem uuid := (select auth.uid());
  v_ve boolean := coalesce(public.tem_acesso('lancar_venda') or public.tem_acesso('fabrica') or public.tem_acesso('vendas')
                          or public.tem_acesso('recuperacao') or public.tem_acesso('suporte'), false);
  v_ve_telefone boolean := coalesce(public.tem_acesso('lancar_venda') or public.tem_acesso('vendas')
                                    or public.tem_acesso('recuperacao') or public.tem_acesso('suporte'), false);
  v_ve_valor boolean := coalesce(public.tem_acesso('vendas'), false);
  v_marca boolean := coalesce(public.tem_acesso('lancar_venda'), false);
  v_atribui boolean := coalesce(public.tem_acesso('vendas') and public.tem_acesso('lancar_venda'), false);
  t public.tray_pedidos;
  v_etapa text;
  v_rastreio text;
  v_visitante uuid;
  v_chegou_em timestamptz;
  v_canal text;
  v_ids text[];
  v_plataforma text;
  v_campanha text;
  v_meu boolean := false;
begin
  if not v_ve then
    return null;
  end if;
  select * into t from public.tray_pedidos where pedido = p_numero;
  if not found then
    return jsonb_build_object('encontrado', false, 'numero', p_numero);
  end if;

  select f.etapa, nullif(btrim(f.rastreio), '') into v_etapa, v_rastreio from public.fabrica_pedidos f where f.pedido = t.pedido limit 1;

  -- O pedido é da própria pessoa (marcado como dela, ou com venda por fora dela ligada): ela vê o valor, como vê o das próprias vendas por fora (0105).
  v_meu := coalesce(
    (select pv.vendedor = v_quem from public.pedidos_vendedor pv where pv.pedido = t.pedido order by pv.id desc limit 1), false)
    or exists (select 1 from public.vendas_avulsas v where v.pedido_recuperado = t.pedido and v.estornada_em is null and v.vendedor_id = v_quem);

  -- Por onde chegou: a mesma conta de `origem_dos_pedidos` (0064), para um pedido só. A sessão vem antes do número.
  select coalesce(
    (select os.visitante from public.origem_sessoes os where os.sessao = t.sessao),
    (select op.visitante from public.origem_pedidos op
      where op.pedido = t.pedido and op.em between t.feito_em - interval '15 minutes' and t.feito_em + interval '3 days'
      order by op.em limit 1)
  ) into v_visitante;
  if v_visitante is not null then
    -- A MESMA régua de `origem_resolvida` (cartão 101): o clique em anúncio dos sete dias vem antes de chegada orgânica posterior.
    select o.chegou_em, o.canal, o.plataforma, coalesce(o.campanha_nome, o.anuncio_nome)
      into v_chegou_em, v_canal, v_plataforma, v_campanha
    from public.origem_das_chegadas(array[t.pedido], array[v_visitante], array[t.feito_em]) o
    where o.ref = t.pedido and o.canal is distinct from 'direto'
    limit 1;
  end if;

  return jsonb_build_object(
    'encontrado', true,
    'numero', t.pedido,
    'dia', t.dia,
    'feito_em', t.feito_em,
    'situacao', t.situacao,
    'status', t.status,
    'etapa', public.chat_etapa_do_pedido(t.situacao, t.status, v_etapa),
    'entrega', t.frete_tipo,
    'cidade', t.cidade,
    'uf', t.uf,
    'rastreio', coalesce(v_rastreio, nullif(btrim(t.envio_codigo), '')),
    'total', case when v_ve_valor or v_meu then t.total end,
    'pagamento', case when v_ve_valor or v_meu then t.pagamento_tipo end,
    'cliente', jsonb_build_object(
      'nome', t.cliente_nome,
      'telefone', case when v_ve_telefone then public.suporte_telefone(t.cliente_telefone) end,
      'ref', 'p' || t.pedido
    ),
    'pecas', coalesce((
      select jsonb_agg(jsonb_build_object(
        'nome', i->>'nome',
        'quantidade', i->>'quantidade',
        'foto', (select pr.main_image_url from public.products pr where pr.tray_id = i->>'produto_tray_id')))
      from jsonb_array_elements(case when jsonb_typeof(t.itens) = 'array' then t.itens else '[]'::jsonb end) i), '[]'::jsonb),
    'origem', jsonb_build_object(
      'utm_source', t.utm_source,
      'parceiro', t.parceiro,
      'canal_anotado', v_canal,
      'chegou_em', v_chegou_em,
      'plataforma', v_plataforma,
      'campanha', v_campanha
    ),
    'vendedor', (
      select jsonb_build_object('id', pv.vendedor, 'nome', public.chat_nome(pv.vendedor), 'por_nome', public.chat_nome(pv.por), 'em', pv.em, 'proprio', pv.por = pv.vendedor)
      from public.pedidos_vendedor pv where pv.pedido = t.pedido order by pv.id desc limit 1
    ),
    'vendas_por_fora', coalesce((
      select jsonb_agg(jsonb_build_object('nome', public.chat_nome(v.vendedor_id), 'em', v.feita_em) order by v.feita_em)
      from public.vendas_avulsas v where v.pedido_recuperado = t.pedido and v.estornada_em is null), '[]'::jsonb),
    'pode', jsonb_build_object(
      'marcar', v_marca,
      'atribuir', v_atribui,
      'fabrica', coalesce(public.tem_acesso('fabrica'), false),
      'ficha', coalesce(public.tem_acesso('lancar_venda'), false),
      'suporte', coalesce(public.tem_acesso('lancar_venda'), false)
    ),
    'vendedores', case when v_atribui then coalesce((
      select jsonb_agg(jsonb_build_object('id', pr.id, 'nome', coalesce(pr.full_name, 'Sem nome')) order by pr.full_name)
      from public.profiles pr
      where pr.is_active and public.pedido_pode_vender(pr.id)), '[]'::jsonb) end,
    'eu', v_quem,
    'eventos', coalesce((
      select jsonb_agg(e.j order by e.em desc, e.ordem desc)
      from (
        -- A loja.
        select t.feito_em as em, 1 as ordem, jsonb_build_object('tipo', 'criado', 'em', t.feito_em) as j
        union all
        select (t.pagamento_em + time '23:59') at time zone 'America/Sao_Paulo', 3,
               jsonb_build_object('tipo', 'pago', 'dia', t.pagamento_em)
        where t.pagamento_em is not null and t.situacao = 'pago'
        union all
        select t.status_mudou_em, 4, jsonb_build_object('tipo', 'status', 'em', t.status_mudou_em, 'de', t.status_anterior, 'para', t.status)
        where t.status_mudou_em is not null and t.status_anterior is not null
        union all
        select (t.envio_em + time '23:58') at time zone 'America/Sao_Paulo', 8,
               jsonb_build_object('tipo', 'envio', 'dia', t.envio_em, 'codigo', nullif(btrim(t.envio_codigo), ''))
        where t.envio_em is not null
        -- Por onde chegou.
        union all
        select v_chegou_em, 0, jsonb_build_object('tipo', 'chegada', 'em', v_chegou_em, 'canal', v_canal, 'plataforma', v_plataforma, 'campanha', v_campanha)
        where v_chegou_em is not null
        -- A fábrica: cada mudança de etapa, com quem mudou.
        union all
        select m.em, 5, jsonb_build_object('tipo', 'fabrica', 'em', m.em, 'de', m.de, 'para', m.para, 'quem', public.chat_nome(m.por))
        from public.fabrica_movimentos m where m.pedido = t.pedido
        -- A recuperação: o estado de agora, com quem cuidou.
        union all
        select r.atualizado_em, 2, jsonb_build_object('tipo', 'recuperacao', 'em', r.atualizado_em, 'estado', r.estado, 'nota', r.nota,
               'valor', case when v_ve_valor or v_meu then r.valor_fora end, 'quem', public.chat_nome(r.atualizado_por))
        from public.recuperacao_casos r where r.pedido = t.pedido
        -- A venda por fora ligada ao pedido.
        union all
        select v.feita_em, 3, jsonb_build_object('tipo', 'venda_fora', 'em', v.feita_em, 'quem', public.chat_nome(v.vendedor_id), 'forma', v.forma,
               'valor', case when v_ve_valor or v_meu then v.valor end)
        from public.vendas_avulsas v where v.pedido_recuperado = t.pedido and v.estornada_em is null
        -- O suporte: quem passou, quem assumiu, quem fechou.
        union all
        select sm.em, 6, jsonb_build_object('tipo', 'suporte', 'em', sm.em, 'caso', sc.id, 'assunto', sc.assunto, 'de', sm.de, 'para', sm.para,
               'nota', sm.nota, 'quem', public.chat_nome(sm.quem))
        from public.suporte_movimentos sm join public.suporte_casos sc on sc.id = sm.caso where sc.pedido = t.pedido
        -- Quem vendeu, marcado no painel.
        union all
        select pv.em, 7, jsonb_build_object('tipo', 'vendedor', 'em', pv.em, 'quem', public.chat_nome(pv.vendedor), 'por', public.chat_nome(pv.por), 'proprio', pv.por = pv.vendedor)
        from public.pedidos_vendedor pv where pv.pedido = t.pedido
        -- O chat: toda mensagem que marcou o pedido com /pedido. O chat é aberto ao time, então o trecho é o mesmo que está lá.
        union all
        select c.criada_em, 9, jsonb_build_object('tipo', 'chat', 'em', c.criada_em, 'sala', c.sala, 'mensagem', c.id, 'quem', public.chat_nome(c.autor),
               'texto', left(c.texto, 400))
        from public.chat_mensagens c
        where c.apagada_em is null and strpos(c.texto, '⟦o:' || t.pedido || '|') > 0
      ) e
    ), '[]'::jsonb)
  );
end
$function$;
