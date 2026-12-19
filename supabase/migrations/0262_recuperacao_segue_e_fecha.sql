-- 0262: o negócio de recuperação anda e fecha sozinho, e o pós-venda cria o
-- negócio do pedido pago (cartão 151, fase 2).
--
-- Decidido com o Erick em 18/12/2026:
--   - no dia seguinte, o negócio que continua na etapa onde nasceu vai para a
--     etapa de segundo contato (`etapas.segundo`), onde o robô manda a segunda
--     mensagem;
--   - quando o cliente paga, o negócio fecha como ganho, com o valor e o
--     Pedido Tray. Se alguém conversou com o cliente depois que a recuperação
--     abriu (`prospeccao_contato_antes`: mensagem de uma pessoa na Kommo ou
--     conversa da lista do dia), o negócio passa para o nome dessa pessoa e a
--     venda conta para ela. Se ninguém conversou, é GANHO VAZIO: fecha como
--     ganho e não conta como venda de ninguém ("o Thiago só recebe venda que
--     ele realmente ajudou");
--   - sete dias sem pagar e sem conversa, fecha como perdido, "Sem retorno";
--   - o pós-venda (`pos_venda`) cria um negócio por pedido pago na etapa
--     `etapas.criar_em` (o que o N8N fazia, agora no contato que já existe e
--     com o Pedido Tray), e é esse negócio que anda pelos marcos.
--
-- Quem decide é a conta pura (`decidirSeguimento` e `decidirPosVenda` em
-- `src/lib/kommo/automacoes-regra.ts`); aqui o banco entrega os fatos.
--
-- O ganho vazio não pode virar venda: `kommo_vendas_candidatos` ignora o
-- negócio que tem a escrita `recuperacao:ganho_vazio:<negócio>` (em qualquer
-- estado: a escrita nasce antes de a Kommo mudar, então a rodada de vendas
-- nunca vê o ganho sem ver a escrita).
--
-- Tudo continua desligado até a diretoria ligar, e salvar desliga.

-- ------------------------------------------------------------------ conferência

create or replace function public.kommo_automacao_problema(p_id text, p_funil bigint, p_etapa bigint, p_etapas jsonb, p_responsavel bigint)
returns text
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_marco text;
  v_tipo text;
  v_etapa bigint;
  v_ordem integer;
  v_ultima integer := -1;
begin
  if p_id in ('balcao_pedido', 'balcao_lead') then
    if not exists (select 1 from public.balcao_kommo b where public.balcao_kommo_completa(b.loja, case when p_id = 'balcao_pedido' then 'pedido' else 'lead' end)) then
      return 'lojas';
    end if;
    return null;
  end if;
  if p_responsavel is not null and not exists (select 1 from public.kommo_usuarios u where u.id = p_responsavel and u.ativo) then
    return 'responsavel';
  end if;
  if p_id = 'tarefas' then
    if p_funil is not null and not exists (select 1 from public.kommo_funis f where f.id = p_funil and not f.arquivado) then
      return 'funil';
    end if;
    return null;
  end if;
  if p_funil is null or not exists (select 1 from public.kommo_funis f where f.id = p_funil and not f.arquivado) then
    return 'funil';
  end if;
  if p_id in ('recuperacao', 'sac') then
    if p_etapa is null or not exists (
      select 1 from public.kommo_etapas e where e.funil_id = p_funil and e.id = p_etapa and e.tipo in ('entrada', 'aberta')
    ) then
      return 'etapa';
    end if;
    if p_id = 'recuperacao' and p_etapas is not null and jsonb_typeof(p_etapas) = 'object' then
      foreach v_tipo in array array['pendente', 'cartao', 'vencido', 'pago_cancelado', 'segundo'] loop
        continue when not (p_etapas ? v_tipo) or jsonb_typeof(p_etapas -> v_tipo) = 'null';
        if jsonb_typeof(p_etapas -> v_tipo) <> 'number' then return 'etapas_tipo'; end if;
        if not exists (
          select 1 from public.kommo_etapas e
          where e.funil_id = p_funil and e.id = (p_etapas ->> v_tipo)::bigint and e.tipo in ('entrada', 'aberta')
        ) then
          return 'etapas_tipo';
        end if;
      end loop;
    end if;
    return null;
  end if;
  if p_etapas is null or jsonb_typeof(p_etapas) <> 'object' or not (p_etapas ?| array['pago', 'enviado', 'entregue']) then
    return 'etapas';
  end if;
  foreach v_marco in array array['pago', 'enviado', 'entregue'] loop
    continue when not (p_etapas ? v_marco) or jsonb_typeof(p_etapas -> v_marco) = 'null';
    if jsonb_typeof(p_etapas -> v_marco) <> 'number' then return 'etapas'; end if;
    v_etapa := (p_etapas ->> v_marco)::bigint;
    select e.ordem into v_ordem from public.kommo_etapas e where e.funil_id = p_funil and e.id = v_etapa and e.tipo in ('entrada', 'aberta');
    if v_ordem is null then return 'etapas'; end if;
    if v_ordem <= v_ultima then return 'ordem'; end if;
    v_ultima := v_ordem;
  end loop;
  if v_ultima < 0 then return 'etapas'; end if;
  -- A etapa onde o negócio do pedido pago nasce (0262).
  if p_etapas ? 'criar_em' and jsonb_typeof(p_etapas -> 'criar_em') <> 'null' then
    if jsonb_typeof(p_etapas -> 'criar_em') <> 'number' or not exists (
      select 1 from public.kommo_etapas e
      where e.funil_id = p_funil and e.id = (p_etapas ->> 'criar_em')::bigint and e.tipo in ('entrada', 'aberta')
    ) then
      return 'criar_em';
    end if;
  end if;
  return null;
end
$$;

-- ------------------------------------------------------------------ salvar

-- A da 0261, guardando também `segundo` (recuperação) e só as chaves
-- conhecidas do pós-venda (os três marcos e `criar_em`).
create or replace function public.kommo_automacao_salvar(p_id text, p_config jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_eu uuid := auth.uid();
  v_era boolean;
  v_funil bigint;
  v_etapa bigint;
  v_etapas jsonb;
  v_resp bigint;
  v_espera integer;
  v_limite integer;
  v_problema text;
begin
  if not coalesce(public.is_admin(), false) or v_eu is null then
    return jsonb_build_object('ok', false, 'erro', 'sem_acesso');
  end if;
  select a.ativa into v_era from public.kommo_automacoes a where a.id = p_id for update;
  if not found then return jsonb_build_object('ok', false, 'erro', 'nao_encontrada'); end if;

  begin
    v_funil := nullif(p_config ->> 'funil_id', '')::bigint;
    v_etapa := nullif(p_config ->> 'etapa_id', '')::bigint;
    v_resp := nullif(p_config ->> 'responsavel_id', '')::bigint;
    v_espera := coalesce(nullif(p_config ->> 'espera_min', '')::integer, 0);
    v_limite := coalesce(nullif(p_config ->> 'limite_por_hora', '')::integer, 10);
  exception when others then
    return jsonb_build_object('ok', false, 'erro', 'dados');
  end;
  v_etapas := case
    when p_id in ('pos_venda', 'recuperacao') and jsonb_typeof(p_config -> 'etapas') = 'object' then coalesce((
      select jsonb_object_agg(k, v) from jsonb_each(p_config -> 'etapas') as x(k, v)
      where jsonb_typeof(v) = 'number'
        and k = any (case when p_id = 'pos_venda'
                          then array['pago', 'enviado', 'entregue', 'criar_em']
                          else array['pendente', 'cartao', 'vencido', 'pago_cancelado', 'segundo'] end)
    ), '{}'::jsonb)
    else '{}'::jsonb
  end;
  if p_id <> 'recuperacao' and p_id <> 'sac' then v_etapa := null; end if;
  if p_id not in ('recuperacao', 'sac') then v_resp := null; end if;
  if v_espera < 0 or v_espera > 1440 then return jsonb_build_object('ok', false, 'erro', 'espera'); end if;
  if v_limite < 1 or v_limite > 60 then return jsonb_build_object('ok', false, 'erro', 'limite'); end if;

  v_problema := public.kommo_automacao_problema(p_id, v_funil, v_etapa, v_etapas, v_resp);
  -- Salva mesmo incompleta (para a diretoria montar aos poucos); só não liga.
  update public.kommo_automacoes a
  set funil_id = v_funil, etapa_id = v_etapa, etapas = v_etapas, responsavel_id = v_resp,
      espera_min = v_espera, limite_por_hora = v_limite,
      ativa = false, ativada_por = null, ativada_em = null,
      editada_por = v_eu, editada_em = now()
  where a.id = p_id;
  return jsonb_build_object('ok', true, 'desligou', coalesce(v_era, false), 'problema', v_problema);
end
$$;

-- ------------------------------------------------------------------ candidatos

create or replace function public.kommo_avisos_candidatos()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with ativas as (select * from public.kommo_automacoes a where a.ativa),
  rec as (select * from ativas where id = 'recuperacao'),
  pos as (select * from ativas where id = 'pos_venda'),
  sac as (select * from ativas where id = 'sac'),
  -- A regra da fila de recuperação (0058): pedido cancelado ou esperando
  -- pagamento, por cliente, sem pedido pago desde duas horas antes da primeira
  -- tentativa, sem caso pago por fora ou descartado, sem venda por fora.
  -- O pedido que TEVE pagamento e foi cancelado depois fica de fora (0261):
  -- ele tem a lista dele, logo abaixo.
  janela as (
    select p.*, coalesce(p.cliente_telefone, p.cliente_email, p.cliente_codigo) as cliente
    from public.tray_pedidos p
    where exists (select 1 from rec)
      and p.dia > (now() at time zone 'America/Sao_Paulo')::date - 14
  ),
  por_cliente as (
    select cliente, min(feito_em) as primeira, max(feito_em) as ultima, count(*) as tentativas, max(total) as maior_valor,
           (array_agg(pedido order by feito_em desc))[1] as pedido_ref, max(cliente_telefone) as telefone, array_agg(pedido) as pedidos
    from janela
    where situacao in ('cancelado', 'aguardando') and pagamento_em is null and cliente is not null
    group by cliente
  ),
  recuperacao as (
    select jsonb_build_object(
      'cliente', c.cliente,
      'pedido', c.pedido_ref,
      'tentativas', c.tentativas,
      'valor', c.maior_valor,
      'primeira', c.primeira,
      'nome', r.cliente_nome,
      'telefone', r.cliente_telefone,
      'email', r.cliente_email,
      'aguardando', r.situacao = 'aguardando',
      'situacao', r.situacao,
      'status', r.status,
      'pagamento_tipo', r.pagamento_tipo,
      'pago', false,
      'itens', (select string_agg(i.nome, ' + ') from jsonb_to_recordset(coalesce(r.itens, '[]'::jsonb)) as i(nome text, preco numeric) where coalesce(i.preco, 0) > 0)
    ) as x
    from por_cliente c
    join public.tray_pedidos r on r.pedido = c.pedido_ref
    cross join rec
    where c.primeira >= rec.ativada_em
      and c.ultima <= now() - make_interval(mins => rec.espera_min)
      and not exists (
        select 1 from public.tray_pedidos q
        where coalesce(q.cliente_telefone, q.cliente_email, q.cliente_codigo) = c.cliente
          and q.situacao = 'pago' and q.feito_em >= c.primeira - interval '2 hours'
      )
      and not exists (
        select 1 from public.recuperacao_casos s
        where s.pedido = any (c.pedidos) and s.estado in ('pago_por_fora', 'descartado')
      )
      and not exists (
        select 1 from public.vendas_avulsas v
        where v.estornada_em is null
          and (v.pedido_recuperado = any (c.pedidos)
               or (c.telefone is not null and v.cliente_telefone = c.telefone and v.feita_em >= c.primeira - interval '2 hours'))
      )
      -- Um negócio de recuperação por cliente a cada 30 dias, venha de qual pedido vier
      -- (só a recuperação comum: o pago e cancelado é outro caso).
      and not exists (
        select 1 from public.kommo_escritas e
        where e.automacao = 'recuperacao' and e.chave like 'recuperacao:pedido:%'
          and e.cliente = c.cliente and e.criado_em > now() - interval '30 days'
      )
    order by c.ultima
    limit 50
  ),
  -- Pedido pago e cancelado depois (0261): só com a etapa dele escolhida, um
  -- negócio por pedido.
  pago_cancelado as (
    select jsonb_build_object(
      'cliente', coalesce(p.cliente_telefone, p.cliente_email, p.cliente_codigo),
      'pedido', p.pedido,
      'tentativas', 1,
      'valor', p.total,
      'nome', p.cliente_nome,
      'telefone', p.cliente_telefone,
      'email', p.cliente_email,
      'aguardando', false,
      'situacao', p.situacao,
      'status', p.status,
      'pagamento_tipo', p.pagamento_tipo,
      'pago', true,
      'itens', (select string_agg(i.nome, ' + ') from jsonb_to_recordset(coalesce(p.itens, '[]'::jsonb)) as i(nome text, preco numeric) where coalesce(i.preco, 0) > 0)
    ) as x
    from public.tray_pedidos p
    cross join rec
    where jsonb_typeof(rec.etapas -> 'pago_cancelado') = 'number'
      and p.situacao = 'cancelado' and p.pagamento_em is not null
      and p.dia > (now() at time zone 'America/Sao_Paulo')::date - 30
      and coalesce(p.cliente_telefone, p.cliente_email, p.cliente_codigo) is not null
      and coalesce(p.status_mudou_em, p.feito_em) >= rec.ativada_em
      and coalesce(p.status_mudou_em, p.feito_em) <= now() - make_interval(mins => rec.espera_min)
      and not exists (
        select 1 from public.tray_pedidos q
        where coalesce(q.cliente_telefone, q.cliente_email, q.cliente_codigo) = coalesce(p.cliente_telefone, p.cliente_email, p.cliente_codigo)
          and q.pedido <> p.pedido and q.situacao = 'pago' and q.feito_em >= p.feito_em - interval '2 hours'
      )
      and not exists (
        select 1 from public.recuperacao_casos s
        where s.pedido = p.pedido and s.estado in ('pago_por_fora', 'descartado')
      )
      and not exists (select 1 from public.kommo_escritas e where e.chave = 'recuperacao:pago_cancelado:' || p.pedido)
    order by coalesce(p.status_mudou_em, p.feito_em)
    limit 50
  ),
  -- O seguimento (0262): os negócios que a recuperação comum criou e seguem
  -- abertos no funil dela, com o pagamento (se veio) e a última assistência
  -- DEPOIS de o negócio nascer. Negócio que já tem escrita de fechamento
  -- (ganho, ganho vazio ou perdido), em qualquer estado, não volta: um
  -- fechamento só, nunca dois caminhos diferentes para o mesmo negócio.
  seguimento as (
    select jsonb_build_object(
      'negocio_id', n.id,
      'etapa_id', n.etapa_id,
      'criado_em', w.criado_em,
      'cliente', w.cliente,
      'pedido_ref', r.pedido,
      'nome', r.cliente_nome,
      'pago', case when pg.pedido is null then null
                   else jsonb_build_object('pedido', pg.pedido, 'total', pg.total, 'quando', pg.quando) end,
      'ajudou', case when aj.em is null then null
                     else jsonb_build_object('usuario_id', km.usuario_id, 'nome', pf.full_name, 'em', aj.em, 'por', aj.resultado) end
    ) as x
    from public.kommo_escritas w
    join public.kommo_negocios n on n.id = w.negocio_id
    join public.tray_pedidos r on r.pedido = nullif(substring(w.chave from '^recuperacao:pedido:(\d+)$'), '')::bigint
    cross join rec
    left join lateral (
      select q.pedido, q.total, coalesce(q.status_mudou_em, q.feito_em) as quando
      from public.tray_pedidos q
      where coalesce(q.cliente_telefone, q.cliente_email, q.cliente_codigo) = w.cliente
        and q.situacao = 'pago' and q.feito_em >= r.feito_em - interval '2 hours'
      order by q.feito_em
      limit 1
    ) pg on true
    left join lateral (
      select a.vendedor, a.em, a.resultado
      from public.prospeccao_contato_antes(w.cliente, coalesce(pg.quando, now())) a
      where a.em >= w.criado_em
    ) aj on true
    left join lateral (
      select m.usuario_id
      from public.kommo_mapa m
      join public.kommo_usuarios u on u.id = m.usuario_id and u.ativo
      where m.profile_id = aj.vendedor
      order by m.usuario_id
      limit 1
    ) km on true
    left join public.profiles pf on pf.id = aj.vendedor
    where w.automacao = 'recuperacao' and w.estado = 'ok' and w.chave like 'recuperacao:pedido:%'
      and w.criado_em > now() - interval '45 days'
      and not n.apagado and n.funil_id = rec.funil_id and n.etapa_id not in (142, 143)
      and not exists (
        select 1 from public.kommo_escritas e2
        where e2.chave in ('recuperacao:ganho:' || n.id, 'recuperacao:ganho_vazio:' || n.id, 'recuperacao:perdido:' || n.id)
      )
    order by w.criado_em
    limit 100
  ),
  pos_venda as (
    select jsonb_build_object(
      'pedido', p.pedido,
      'cliente', coalesce(p.cliente_telefone, p.cliente_email, p.cliente_codigo),
      'nome', p.cliente_nome,
      'telefone', p.cliente_telefone,
      'email', p.cliente_email,
      'total', p.total,
      'situacao', p.situacao,
      'status', p.status,
      'itens', (select string_agg(i.nome, ' + ') from jsonb_to_recordset(coalesce(p.itens, '[]'::jsonb)) as i(nome text, preco numeric) where coalesce(i.preco, 0) > 0),
      'quantidade', (select sum(coalesce(i.quantidade, 1)) from jsonb_to_recordset(coalesce(p.itens, '[]'::jsonb)) as i(preco numeric, quantidade numeric) where coalesce(i.preco, 0) > 0),
      -- O negócio deste pedido no funil (o que o próprio pós-venda criou), pelo Pedido Tray.
      'do_pedido', (
        select jsonb_build_object('id', n.id, 'funil_id', n.funil_id, 'etapa_id', n.etapa_id, 'responsavel_id', n.responsavel_id,
                                  'ordem', (select e2.ordem from public.kommo_etapas e2 where e2.funil_id = n.funil_id and e2.id = n.etapa_id))
        from public.kommo_negocios n
        where not n.apagado and n.funil_id = pos.funil_id
          and regexp_replace(coalesce(n.pedido_tray, ''), '\D', '', 'g') = p.pedido::text
        order by n.id desc
        limit 1
      ),
      'negocio', coalesce(
        -- O negócio que a própria recuperação criou para este cliente, se ainda estiver aberto no funil.
        (select jsonb_build_object('id', n.id, 'funil_id', n.funil_id, 'etapa_id', n.etapa_id, 'responsavel_id', n.responsavel_id,
                                   'ordem', (select e2.ordem from public.kommo_etapas e2 where e2.funil_id = n.funil_id and e2.id = n.etapa_id))
         from public.kommo_escritas w
         join public.kommo_negocios n on n.id = w.negocio_id
         where w.automacao = 'recuperacao' and w.estado = 'ok' and w.chave like 'recuperacao:pedido:%'
           and w.cliente = coalesce(p.cliente_telefone, p.cliente_email, p.cliente_codigo)
           and not n.apagado and n.etapa_id not in (142, 143) and n.funil_id = pos.funil_id
         order by w.id desc limit 1),
        public.kommo_avisos_negocio_do_cliente(p.cliente_telefone, p.cliente_email, pos.funil_id)
      )
    ) as x
    from public.tray_pedidos p
    cross join pos
    where p.situacao = 'pago'
      and coalesce(p.status_mudou_em, p.feito_em) >= pos.ativada_em
      and p.dia > (now() at time zone 'America/Sao_Paulo')::date - 60
    order by coalesce(p.status_mudou_em, p.feito_em)
    limit 300
  ),
  casos as (
    select jsonb_build_object(
      'caso', c.id,
      'assunto', c.assunto,
      'urgente', c.urgente,
      'pedido', c.pedido,
      'nome', coalesce(c.cliente_nome, p.cliente_nome),
      'telefone', coalesce(c.cliente_telefone, p.cliente_telefone),
      'email', p.cliente_email,
      'no_sac', public.kommo_avisos_negocio_do_cliente(coalesce(c.cliente_telefone, p.cliente_telefone), p.cliente_email, sac.funil_id)
    ) as x
    from public.suporte_casos c
    left join public.tray_pedidos p on p.pedido = c.pedido
    cross join sac
    where c.aberto_em >= sac.ativada_em
      and c.aberto_em <= now() - make_interval(mins => sac.espera_min)
      and c.estado in ('na_fila', 'com_suporte')
      and not exists (select 1 from public.kommo_escritas e where e.chave = 'sac:caso:' || c.id)
    order by c.aberto_em
    limit 50
  )
  select jsonb_build_object(
    'automacoes', coalesce((select jsonb_agg(jsonb_build_object(
        'id', a.id, 'funil_id', a.funil_id, 'etapa_id', a.etapa_id, 'etapas', a.etapas, 'responsavel_id', a.responsavel_id,
        'espera_min', a.espera_min, 'limite_por_hora', a.limite_por_hora, 'ativada_em', a.ativada_em)) from ativas a), '[]'::jsonb),
    'etapas', coalesce((select jsonb_agg(jsonb_build_object('funil_id', e.funil_id, 'id', e.id, 'ordem', e.ordem))
                        from public.kommo_etapas e where e.funil_id in (select funil_id from ativas where funil_id is not null)), '[]'::jsonb),
    'recuperacao', coalesce((select jsonb_agg(x) from recuperacao), '[]'::jsonb),
    'recuperacao_pago_cancelado', coalesce((select jsonb_agg(x) from pago_cancelado), '[]'::jsonb),
    'recuperacao_seguimento', coalesce((select jsonb_agg(x) from seguimento), '[]'::jsonb),
    'motivo_sem_retorno', (select m.id from public.kommo_motivos_perda m where lower(btrim(m.nome)) = 'sem retorno' order by m.id limit 1),
    'pos_venda', coalesce((select jsonb_agg(x) from pos_venda), '[]'::jsonb),
    'sac', coalesce((select jsonb_agg(x) from casos), '[]'::jsonb)
  );
$$;

-- ------------------------------------------------------------------ vendas

-- A da 0222, sem o ganho vazio: o negócio que a recuperação fechou porque o
-- cliente pagou sozinho não conta como venda de ninguém.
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
      and not exists (select 1 from public.kommo_escritas g where g.chave = 'recuperacao:ganho_vazio:' || n.id)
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

-- As permissões continuam as da 0173 e da 0165 (create or replace não mexe
-- nelas); repetidas aqui para quem ler só este arquivo.
revoke execute on function public.kommo_automacao_problema(text, bigint, bigint, jsonb, bigint) from public, anon, authenticated;
revoke execute on function public.kommo_avisos_candidatos() from public, anon, authenticated;
grant execute on function public.kommo_avisos_candidatos() to service_role;
revoke execute on function public.kommo_automacao_salvar(text, jsonb) from public, anon;
grant execute on function public.kommo_automacao_salvar(text, jsonb) to authenticated;
