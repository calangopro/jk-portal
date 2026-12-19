-- 0261: a recuperação por tipo (cartão 151).
--
-- O carrinho abandonado e a recuperação entravam na Kommo pelo N8N da
-- Conversity, sem acesso nosso: contato novo a cada carrinho, robô de
-- madrugada, e nada para pagamento vencido, cartão recusado ou pedido pago e
-- cancelado. O portal passa a ser a ponte. Esta é a fase 1: a automação
-- `recuperacao` (0173) ganha os TIPOS de cada caso, cada um na sua etapa.
--
-- Os tipos saem do pedido de referência, pela conta pura de
-- `src/lib/kommo/automacoes-regra.ts` (`tipoDaRecuperacao`); aqui o banco só
-- entrega o que a conta precisa (situação, status, meio de pagamento e se
-- houve pagamento). Medido em 18/12/2026, 120 dias: `CANCELADO AUT` é a
-- maior parte (no cartão, recusa; no Pix e no boleto, vencimento), esperando
-- pagamento quase não fica (4 pedidos), e a Tray NÃO tem status de reembolso:
-- o pedido pago e cancelado depois aparece como cancelado com a data de
-- pagamento preenchida (7 em 120 dias).
--
-- O que muda:
--   - `kommo_automacoes.etapas` passa a guardar, na recuperação, a etapa de
--     cada tipo (pendente, cartao, vencido, pago_cancelado). Tipo sem etapa
--     cai na etapa geral (`etapa_id`), menos o pago e cancelado, que só entra
--     com etapa própria: ele não pode nascer na etapa do robô de "termine o
--     pagamento";
--   - o pedido pago e cancelado sai da conta da recuperação comum (pagou, não
--     é "não pagou") e vira uma lista própria, um negócio por pedido;
--   - a trava de um negócio por cliente a cada 30 dias passa a olhar só a
--     recuperação comum, e o pós-venda só pega o negócio dela.
--
-- Continua tudo como na 0173: a automação está desligada, ligar é da
-- diretoria, salvar desliga, só vale o que acontecer depois de ligar, uma
-- escrita por evento e teto por hora. O horário (9h às 20h) mora no código
-- (`HORARIO_DA_RECUPERACAO`), na rodada.

-- ------------------------------------------------------------------ conferência

-- A da 0201, com a etapa de cada tipo da recuperação conferida no funil.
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
      foreach v_tipo in array array['pendente', 'cartao', 'vencido', 'pago_cancelado'] loop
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
  return null;
end
$$;

-- ------------------------------------------------------------------ salvar

-- A da 0173, guardando as etapas por tipo da recuperação (só as quatro chaves).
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
    when p_id = 'pos_venda' then coalesce(p_config -> 'etapas', '{}'::jsonb)
    when p_id = 'recuperacao' and jsonb_typeof(p_config -> 'etapas') = 'object' then coalesce((
      select jsonb_object_agg(k, v) from jsonb_each(p_config -> 'etapas') as x(k, v)
      where k in ('pendente', 'cartao', 'vencido', 'pago_cancelado') and jsonb_typeof(v) = 'number'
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
  -- negócio por pedido. O momento é a troca de status (ou o pedido, quando a
  -- leitura já o viu cancelado). Sai quando o cliente pagou outro pedido desde
  -- duas horas antes (trocou de peça, refez o pedido) ou quando a fila de
  -- recuperação já decidiu o caso.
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
  pos_venda as (
    select jsonb_build_object(
      'pedido', p.pedido,
      'cliente', coalesce(p.cliente_telefone, p.cliente_email, p.cliente_codigo),
      'nome', p.cliente_nome,
      'situacao', p.situacao,
      'status', p.status,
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
    'pos_venda', coalesce((select jsonb_agg(x) from pos_venda), '[]'::jsonb),
    'sac', coalesce((select jsonb_agg(x) from casos), '[]'::jsonb)
  );
$$;

-- As permissões da 0173 continuam (create or replace não mexe nelas): a
-- rodada é só da chave de serviço, a tela só de quem está logado e é diretoria.
revoke execute on function public.kommo_automacao_problema(text, bigint, bigint, jsonb, bigint) from public, anon, authenticated;
revoke execute on function public.kommo_avisos_candidatos() from public, anon, authenticated;
grant execute on function public.kommo_avisos_candidatos() to service_role;
revoke execute on function public.kommo_automacao_salvar(text, jsonb) from public, anon;
grant execute on function public.kommo_automacao_salvar(text, jsonb) to authenticated;
