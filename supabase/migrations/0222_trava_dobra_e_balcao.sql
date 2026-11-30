-- 0222: travas contra a mesma venda contada duas vezes, "para conferir" que fecha,
-- funis das lojas fora da Kommo do e-commerce e o balcão nas oportunidades e na
-- recuperação (cartão 104).
--
-- (1) A venda por fora ligada a um pedido que a loja também recebeu ("pagou por
--     fora" e depois o pedido compensou) somava duas vezes na meta, na sala de
--     vendas e no resultado do mês. Só o ranking tinha a trava. Agora
--     `resumo_por_fora` tira essas do dinheiro (e mostra à parte, em `em_dobro`),
--     e `registrar_venda_avulsa` recusa "pagou por fora" de pedido já pago.
-- (2) A trava "já está na loja" pedia o total igual ao centavo, e o total da loja
--     tem frete: a venda paga por link do site, sem o número do pedido, passava.
--     Agora aceita com ou sem frete e 3% de folga.
-- (3) "Para conferir" nunca fechava: não havia como dizer que estava conferida, e
--     a lista saía das últimas 40 vendas. Agora há `venda_avulsa_conferida` e a
--     lista `para_conferir` vem inteira.
-- (4) Os funis "<LOJA> | WHATS" casavam com o filtro de funil de venda da Kommo do
--     e-commerce: só "ECOMM" entra agora (`FUNIL_DE_VENDA` em `src/lib/kommo/vendas.ts`,
--     a mesma expressão: mudou uma, muda a outra).
-- (5) A compra no balcão da loja física entra nas oportunidades (não oferece
--     aliança de casamento a quem já comprou no balcão) e na fila de recuperação
--     (quem travou no site e comprou no balcão sai da fila).

alter table public.vendas_avulsas
  add column if not exists conferida_em timestamptz,
  add column if not exists conferida_por uuid references auth.users (id);

-- O pedido da loja está pago? Só um sim ou não, sem valor nem cliente.
create or replace function public.venda_em_dobro(p_pedido bigint)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.tray_pedidos t where t.pedido = p_pedido and t.situacao = 'pago');
$$;

revoke all on function public.venda_em_dobro(bigint) from public, anon;
grant execute on function public.venda_em_dobro(bigint) to authenticated;

-- "Conferida": a venda que parecia repetida foi olhada por alguém que vê todas as vendas.
create or replace function public.venda_avulsa_conferida(p_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_eu uuid := (select auth.uid());
begin
  if v_eu is null or not coalesce(public.tem_acesso('vendas'), false) then
    return jsonb_build_object('ok', false, 'motivo', 'sem_acesso');
  end if;
  update public.vendas_avulsas set conferida_em = now(), conferida_por = v_eu
  where id = p_id and conferir is not null and conferida_em is null;
  if not found then
    return jsonb_build_object('ok', false, 'motivo', 'nao_encontrada');
  end if;
  return jsonb_build_object('ok', true);
end;
$$;

revoke all on function public.venda_avulsa_conferida(uuid) from public, anon;
grant execute on function public.venda_avulsa_conferida(uuid) to authenticated;

create or replace function public.resumo_por_fora(p_de date, p_ate date)
 returns jsonb
 language sql
 stable
 set search_path to ''
as $function$
  with base as (
    select v.*, coalesce(split_part(p.full_name, ' ', 1), 'Sem nome') as vendedor,
           -- Cartão 104: a venda ligada a um pedido que a loja também recebeu é o mesmo dinheiro.
           (v.pedido_recuperado is not null and public.venda_em_dobro(v.pedido_recuperado)) as em_dobro
    from public.vendas_avulsas v
    left join public.profiles p on p.id = v.vendedor_id
    where v.dia between p_de and p_ate and v.estornada_em is null
  ),
  dinheiro as (select * from base where not em_dobro)
  select jsonb_build_object(
    -- O dinheiro que entrou POR FORA: sem o que a loja já contou (meta, sala de vendas, resultado do mês).
    'vendas', (select count(*) from dinheiro),
    'valor', (select coalesce(sum(valor), 0) from dinheiro),
    'em_dobro', (select jsonb_build_object('vendas', count(*), 'valor', coalesce(sum(valor), 0)) from base where em_dobro),
    'a_conferir', (select count(*) from base where conferir is not null and conferida_em is null),
    -- O ranking credita quem vendeu pela venda por fora (e tira o pedido da parte da loja): aqui fica tudo.
    'por_vendedor', coalesce((
      select jsonb_agg(l order by (l->>'valor')::numeric desc)
      from (
        select jsonb_build_object(
          'vendedor_id', vendedor_id, 'vendedor', max(vendedor), 'vendas', count(*), 'valor', sum(valor),
          'recuperadas', count(*) filter (where canal = 'recuperacao' or pedido_recuperado is not null),
          'valor_recuperado', coalesce(sum(valor) filter (where canal = 'recuperacao' or pedido_recuperado is not null), 0)
        ) as l
        from base group by vendedor_id
      ) x
    ), '[]'::jsonb),
    'por_dia', coalesce((
      select jsonb_agg(l order by l->>'dia')
      from (select jsonb_build_object('dia', dia, 'vendas', count(*), 'valor', sum(valor)) as l from dinheiro group by dia) x
    ), '[]'::jsonb),
    'por_forma', coalesce((
      select jsonb_agg(l order by (l->>'valor')::numeric desc)
      from (select jsonb_build_object('forma', forma, 'vendas', count(*), 'valor', sum(valor)) as l from dinheiro group by forma) x
    ), '[]'::jsonb),
    'ultimas', coalesce((
      select jsonb_agg(l order by (l->>'feita_em') desc)
      from (
        select jsonb_build_object(
          'id', id, 'feita_em', feita_em, 'dia', dia, 'vendedor', vendedor, 'valor', valor, 'forma', forma,
          'canal', canal, 'cliente', cliente_nome, 'produto', produto, 'conferir', conferir, 'em_dobro', em_dobro
        ) as l
        from base order by feita_em desc limit 40
      ) x
    ), '[]'::jsonb),
    -- Cartão 104: o "para conferir" inteiro, sem o corte das últimas 40, e só o que ninguém conferiu.
    'para_conferir', coalesce((
      select jsonb_agg(l order by (l->>'feita_em') desc)
      from (
        select jsonb_build_object(
          'id', id, 'feita_em', feita_em, 'dia', dia, 'vendedor', vendedor, 'valor', valor, 'forma', forma,
          'canal', canal, 'cliente', cliente_nome, 'produto', produto, 'conferir', conferir, 'em_dobro', em_dobro
        ) as l
        from base where conferir is not null and conferida_em is null order by feita_em desc limit 300
      ) x
    ), '[]'::jsonb)
  );
$function$;

create or replace function public.registrar_venda_avulsa(p_valor numeric, p_forma text, p_canal text, p_cliente_nome text DEFAULT NULL::text, p_telefone text DEFAULT NULL::text, p_produto text DEFAULT NULL::text, p_observacao text DEFAULT NULL::text, p_dia date DEFAULT NULL::date, p_vendedor uuid DEFAULT NULL::uuid, p_pedido_recuperado bigint DEFAULT NULL::bigint, p_forcar boolean DEFAULT false)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_eu       uuid := (select auth.uid());
  v_hoje     date := (now() at time zone 'America/Sao_Paulo')::date;
  v_dia      date;
  v_vendedor uuid;
  v_conferir text;
  v_texto    text;
  v_pedido   bigint;
  v_id       uuid;
begin
  if v_eu is null or not coalesce(public.tem_acesso('lancar_venda'), false) then
    return jsonb_build_object('ok', false, 'motivo', 'sem_acesso');
  end if;
  if p_valor is null or p_valor <= 0 then
    return jsonb_build_object('ok', false, 'motivo', 'valor');
  end if;

  -- Só quem vê todas as vendas lança em nome de outra pessoa.
  v_vendedor := case when p_vendedor is not null and coalesce(public.tem_acesso('vendas'), false) then p_vendedor else v_eu end;

  -- O dia da venda: hoje quando não vem, e até 365 dias para trás. Fora disso a venda não entra.
  v_dia := coalesce(p_dia, v_hoje);
  if v_dia > v_hoje or v_dia < v_hoje - 365 then
    return jsonb_build_object('ok', false, 'motivo', 'dia', 'desde', to_char(v_hoje - 365, 'YYYY-MM-DD'));
  end if;

  -- Cartão 104: "pagou por fora" de um pedido que a loja já recebeu conta o mesmo dinheiro duas vezes. Nem forçado.
  if p_pedido_recuperado is not null and public.venda_em_dobro(p_pedido_recuperado) then
    return jsonb_build_object('ok', false, 'motivo', 'ja_na_loja', 'parecida_com', 'pedido ' || p_pedido_recuperado || ' da loja, que já está pago', 'pedido', p_pedido_recuperado);
  end if;

  if p_telefone is null then
    if v_dia < v_hoje - 2 then
      if not p_forcar then return jsonb_build_object('ok', false, 'motivo', 'sem_telefone'); end if;
      v_conferir := 'Venda antiga sem telefone: não deu para conferir com a loja';
    end if;
  else
    select 'venda de ' || coalesce(split_part(p.full_name, ' ', 1), 'outra pessoa') || ' em ' || to_char(v.dia, 'DD/MM')
      into v_texto
    from public.vendas_avulsas v
    left join public.profiles p on p.id = v.vendedor_id
    where v.estornada_em is null and v.cliente_telefone = p_telefone and v.valor = p_valor
      and v.dia between v_dia - 7 and v_dia + 7
    order by abs(v.dia - v_dia)
    limit 1;
    if found then
      if not p_forcar then return jsonb_build_object('ok', false, 'motivo', 'repetida', 'parecida_com', v_texto); end if;
      v_conferir := 'Parecida com ' || v_texto;
    else
      select 'pedido ' || t.pedido || ' da loja, de ' || to_char(t.dia, 'DD/MM'), t.pedido
        into v_texto, v_pedido
      from public.tray_pedidos t
      -- O total da loja tem o frete e o desconto: a trava aceita o valor da venda com ou sem frete, com 3% de folga (cartão 104).
      where t.situacao = 'pago' and t.cliente_telefone = p_telefone
        and p_valor between (t.total - coalesce(t.frete_valor, 0)) * 0.97 and t.total * 1.03
        and t.dia between v_dia - 10 and v_dia + 10
      order by abs(t.dia - v_dia)
      limit 1;
      if found then
        if not p_forcar then
          return jsonb_build_object('ok', false, 'motivo', 'ja_na_loja', 'parecida_com', v_texto, 'pedido', v_pedido);
        end if;
        v_conferir := 'Parecida com o ' || v_texto;
      end if;
    end if;
  end if;

  insert into public.vendas_avulsas (
    dia, vendedor_id, valor, forma, canal, cliente_nome, cliente_telefone, produto,
    pedido_recuperado, observacao, conferir, lancada_por
  ) values (
    v_dia, v_vendedor, round(p_valor, 2), p_forma, p_canal, nullif(btrim(p_cliente_nome), ''), p_telefone,
    nullif(btrim(p_produto), ''), p_pedido_recuperado, nullif(btrim(p_observacao), ''), v_conferir, v_eu
  )
  returning id into v_id;

  return jsonb_build_object('ok', true, 'id', v_id, 'conferir', v_conferir);
end;
$function$;

create or replace function public.kommo_vendas_candidatos(p_limite integer DEFAULT 200)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  with cfg as (select desde from public.kommo_vendas_config where id = 1),
  base as (
    -- (a) em ganho num funil de venda, desde a data ligada, ainda sem registro ativo.
    -- A expressão do funil de venda é a mesma de `funilDeVenda` (`src/lib/kommo/vendas.ts`).
    select n.id
    from public.kommo_negocios n
    join public.kommo_funis f on f.id = n.funil_id
    left join public.kommo_vendas v on v.negocio_id = n.id
    where not n.apagado and n.etapa_id = 142
      and f.nome ~* '^\s*ecomm.*(whats|recupera)' and f.nome !~* '(p[oó]s|sac|pdv)'
      and coalesce(n.fechado_em, n.etapa_desde, n.atualizado_na_kommo) >= (select desde from cfg)
      and (v.negocio_id is null
           or v.estado in ('aguardando_pedido', 'desfeita')
           or (v.estado = 'conferir' and v.motivo in ('sem_vendedor', 'vendedor_sem_acesso', 'sem_valor', 'pedido_ambiguo', 'erro', 'pedido_nao_encontrado')))
    union
    -- (b) o que o painel já registrou ou está esperando: a rodada confere se continua em ganho.
    select v.negocio_id
    from public.kommo_vendas v
    where v.estado in ('marcada', 'registrada', 'aguardando_pedido')
       or (v.estado = 'conferir' and v.motivo not in ('desfeito_marcado', 'desfeito_estorno'))
  )
  select coalesce(jsonb_agg(c order by c ->> 'negocio_id'), '[]'::jsonb)
  from (
    select jsonb_build_object(
      'negocio_id', b.id,
      'nome', n.nome,
      'valor', n.valor,
      'funil', f.nome,
      'etapa_id', n.etapa_id,
      'apagado', coalesce(n.apagado, true),
      'existe', n.id is not null,
      'fechado_em', coalesce(n.fechado_em, n.etapa_desde),
      'pedido_tray', n.pedido_tray,
      'motivo_compra', n.motivo_compra,
      'campos', coalesce(n.campos, '[]'::jsonb),
      'responsavel_id', n.responsavel_id,
      'papel', m.papel,
      'profile_id', m.profile_id,
      'pode_vender', coalesce(public.pedido_pode_vender(m.profile_id), false),
      'estado', v.estado,
      'motivo', v.motivo,
      'ganho_em', v.ganho_em
    ) as c
    from (select id from base limit greatest(1, least(p_limite, 500))) b
    left join public.kommo_negocios n on n.id = b.id
    left join public.kommo_funis f on f.id = n.funil_id
    left join public.kommo_mapa m on m.usuario_id = n.responsavel_id
    left join public.kommo_vendas v on v.negocio_id = b.id
  ) x;
$function$;

create or replace function public.base_de_oportunidades(p_de date, p_ate date, p_marcos integer[])
 returns jsonb
 language sql
 stable security definer
 set search_path to ''
as $function$
  with pode as (select public.tem_acesso('lancar_venda') as sim),
  limites as (select p_de as de, least(p_ate, p_de + 400) as ate),
  janela as (
    -- Os dias do ano da janela, em MM-DD. 28 e 29 de fevereiro andam juntos:
    -- a data que cai num cai no outro conforme o ano.
    select array(
      select distinct to_char(d, 'MM-DD')
      from limites, generate_series(limites.de::timestamp, limites.ate::timestamp, interval '1 day') d
    ) as dias
  ),
  dias as (
    select case when j.dias && array['02-28', '02-29'] then j.dias || array['02-28', '02-29'] else j.dias end as lista
    from janela j
  ),
  pagos as (
    select coalesce(t.cliente_telefone, t.cliente_email, t.cliente_codigo) as chave, t.dia, t.itens
    from public.tray_pedidos t
    where (select sim from pode) and t.situacao = 'pago'
  ),
  candidatos as (
    select f.chave
    from public.clientes_fichas f, dias
    where (select sim from pode) and (
      right(f.aniversario, 5) = any (dias.lista) or right(f.aniversario_par, 5) = any (dias.lista)
      or right(f.data_namoro, 5) = any (dias.lista) or right(f.data_casamento, 5) = any (dias.lista))
    union
    select p.chave
    from pagos p, limites
    where p.dia < limites.ate and exists (
      select 1
      from unnest(p_marcos) m, generate_series(0, greatest((limites.ate - p.dia) / 365, 0) + 1) k
      where (p.dia + make_interval(months => m + 12 * k))::date between limites.de and limites.ate)
    union
    select p.chave
    from pagos p, dias
    where jsonb_typeof(p.itens) = 'array' and exists (
      select 1
      from jsonb_array_elements(p.itens) i,
           regexp_matches(coalesce(i->>'info', ''), '([0-9]{1,2})\s*[./-]\s*([0-9]{1,2})', 'g') as m
      where lpad(m[2], 2, '0') || '-' || lpad(m[1], 2, '0') = any (dias.lista))
    union
    select v.cliente_telefone
    from public.vendas_avulsas v, limites
    where (select sim from pode) and v.estornada_em is null and v.cliente_telefone is not null
      and v.dia < limites.ate and exists (
        select 1
        from unnest(p_marcos) m, generate_series(0, greatest((limites.ate - v.dia) / 365, 0) + 1) k
        where (v.dia + make_interval(months => m + 12 * k))::date between limites.de and limites.ate)
  )
  select jsonb_build_object(
    'eu', (select auth.uid()),
    'clientes', coalesce((
      select jsonb_agg(public.resumo_do_cliente(c.chave) || jsonb_build_object(
        'ficha', (
          select jsonb_build_object(
            'fase', f.fase, 'par_nome', f.par_nome,
            'aniversario', f.aniversario, 'aniversario_par', f.aniversario_par,
            'data_namoro', f.data_namoro, 'data_casamento', f.data_casamento,
            'datas_recusadas', f.datas_recusadas)
          from public.clientes_fichas f where f.chave = c.chave),
        -- Só compra paga, e só o nome e o que cada peça pedia: sem preço nenhum.
        'compras', (
          select coalesce(jsonb_agg(jsonb_build_object(
            'pedido', t.pedido, 'dia', t.dia, 'frete', t.frete_tipo, 'cidade', t.cidade, 'uf', t.uf,
            'pecas', case when jsonb_typeof(t.itens) = 'array' then (
              select coalesce(jsonb_agg(jsonb_build_object('nome', i->>'nome', 'info', i->>'info')), '[]'::jsonb)
              from jsonb_array_elements(t.itens) i
              where coalesce(nullif(i->>'preco', '')::numeric, 0) > 0) end
          ) order by t.dia), '[]'::jsonb)
          from public.tray_pedidos t
          where coalesce(t.cliente_telefone, t.cliente_email, t.cliente_codigo) = c.chave and t.situacao = 'pago'),
        -- A venda por fora e, desde a 0222, a compra no balcão da loja física: quem comprou a aliança de
        -- casamento no balcão não recebe "casamento chegando" com a oferta do que já tem.
        'por_fora', (
          select coalesce(jsonb_agg(jsonb_build_object('dia', x.dia, 'produto', x.produto) order by x.dia), '[]'::jsonb)
          from (
            select v.dia, v.produto from public.vendas_avulsas v
            where v.cliente_telefone = c.chave and v.estornada_em is null
            union all
            select (lp.criado_em at time zone 'America/Sao_Paulo')::date,
                   (select string_agg(pc->>'nome', ' + ') from jsonb_array_elements(lp.pecas) pc)
            from public.loja_pedidos lp
            where lp.cliente_telefone = c.chave and lp.cancelado_em is null
          ) x),
        'marcadas', (
          select coalesce(jsonb_agg(jsonb_build_object('tipo', m.tipo, 'ocorrencia', m.ocorrencia, 'decisao', m.decisao)), '[]'::jsonb)
          from public.oportunidades_marcadas m where m.chave = c.chave)
      ))
      from candidatos c
      where c.chave is not null
        -- Quem pediu para não ser chamado (ou cujo número é de outra pessoa) sai daqui também (0215).
        and not exists (select 1 from public.clientes_sem_contato s where s.chave = c.chave and s.desfeito_em is null)
    ), '[]'::jsonb)
  );
$function$;

create or replace function public.fila_de_recuperacao(p_dias integer DEFAULT 14)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  with janela as (
    select p.*, coalesce(p.cliente_telefone, p.cliente_email, p.cliente_codigo) as cliente
    from public.tray_pedidos p
    where p.dia > (now() at time zone 'America/Sao_Paulo')::date - greatest(least(p_dias, 90), 1)
      and public.tem_acesso('recuperacao')
  ),
  por_cliente as (
    select
      cliente,
      count(*) as tentativas,
      min(feito_em) as primeira,
      max(feito_em) as ultima,
      max(total) as maior_valor,
      (array_agg(pedido order by feito_em desc))[1] as pedido_ref,
      max(cliente_telefone) as telefone_cliente,
      array_agg(pedido) as pedidos
    from janela
    where situacao in ('cancelado', 'aguardando') and cliente is not null
    group by cliente
  ),
  casos as (
    select
      c.pedido_ref as pedido,
      c.tentativas,
      c.primeira,
      c.ultima,
      c.maior_valor,
      r.cliente_nome as cliente,
      r.cliente_telefone as telefone,
      r.cliente_email as email,
      r.cidade,
      r.uf,
      r.status,
      (r.situacao = 'aguardando') as aguardando,
      r.pagamento_tipo as pagamento,
      coalesce(r.utm_source, '') as origem,
      (
        select string_agg(i.nome, ' + ')
        from jsonb_to_recordset(coalesce(r.itens, '[]'::jsonb)) as i(nome text, preco numeric)
        where coalesce(i.preco, 0) > 0
      ) as itens,
      pg.pedido as pago_pedido,
      pg.total as pago_valor,
      pg.feito_em as pago_em,
      e.nota,
      coalesce(av.valor, case when pg.pedido is null then bl.total end, e.valor_fora) as valor_fora,
      e.atualizado_em as estado_em,
      coalesce(av.quem, case when pg.pedido is null then bl.loja end, e.quem) as quem,
      case
        when pg.pedido is not null then 'recuperado'
        when av.valor is not null then 'pago_por_fora'
        -- Cartão 104: comprou no balcão de uma loja física depois de travar no site.
        when bl.total is not null then 'pago_por_fora'
        when e.estado in ('em_contato', 'pago_por_fora', 'descartado') then e.estado
        else 'a_recuperar'
      end as fase
    from por_cliente c
    join public.tray_pedidos r on r.pedido = c.pedido_ref
    left join lateral (
      select q.pedido, q.total, q.feito_em
      from public.tray_pedidos q
      where coalesce(q.cliente_telefone, q.cliente_email, q.cliente_codigo) = c.cliente
        and q.situacao = 'pago'
        and q.feito_em >= c.primeira - interval '2 hours'
      order by q.feito_em
      limit 1
    ) pg on true
    left join lateral (
      select s.estado, s.nota, s.valor_fora, s.atualizado_em,
             (select split_part(p.full_name, ' ', 1) from public.profiles p where p.id = s.atualizado_por) as quem
      from public.recuperacao_casos s
      where s.pedido = any (c.pedidos)
      order by s.atualizado_em desc
      limit 1
    ) e on true
    left join lateral (
      select v.valor,
             (select split_part(p.full_name, ' ', 1) from public.profiles p where p.id = v.vendedor_id) as quem
      from public.vendas_avulsas v
      where v.estornada_em is null
        and (
          v.pedido_recuperado = any (c.pedidos)
          or (c.telefone_cliente is not null and v.cliente_telefone = c.telefone_cliente
              and v.feita_em >= c.primeira - interval '2 hours')
        )
      order by v.feita_em
      limit 1
    ) av on true
    left join lateral (
      select lp.total, lp.loja
      from public.loja_pedidos lp
      where c.telefone_cliente is not null and lp.cliente_telefone = c.telefone_cliente
        and lp.cancelado_em is null and lp.criado_em >= c.primeira - interval '2 hours'
      order by lp.criado_em
      limit 1
    ) bl on true
  ),
  com_valor as (
    select
      casos.*,
      case fase
        when 'recuperado' then pago_valor
        when 'pago_por_fora' then valor_fora
        else maior_valor
      end as valor
    from casos
  )
  select jsonb_build_object(
    'dias', greatest(least(p_dias, 90), 1),
    'resumo', coalesce((
      select jsonb_object_agg(fase, jsonb_build_object('clientes', clientes, 'valor', valor))
      from (
        select fase, count(*) as clientes, coalesce(sum(valor), 0) as valor
        from com_valor
        group by fase
      ) t
    ), '{}'::jsonb),
    'casos', coalesce((
      select jsonb_agg(to_jsonb(l) order by l.valor desc, l.ultima desc)
      from (select * from com_valor order by valor desc limit 400) l
    ), '[]'::jsonb)
  );
$function$;
