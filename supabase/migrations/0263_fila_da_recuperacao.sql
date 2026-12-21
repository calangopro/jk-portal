-- 0263: a fila dos vendedores da recuperação (cartão 151, 19/12/2026).
--
-- Pedido do Erick: a recuperação deixa de ir toda para o Thiago e entra numa
-- fila, um cliente de cada vez para cada vendedor, copiando o robô "Fila de
-- vendedores | E-commerce" da Kommo (docs/kommo.md): contato interno fica de
-- fora; cliente com negócio aberto no funil dono vai para o vendedor dele;
-- contato com o campo "Vendedor" vai para esse vendedor; o resto vai pela vez,
-- no horário do robô (sábado sem quem não trabalha no sábado; fora do horário,
-- para quem a tela escolher). A conta é pura, em `escolherVendedor`
-- (src/lib/kommo/automacoes-regra.ts).
--
-- 1. `kommo_automacoes.fila`: quem está na fila (na ordem da vez), quem
--    trabalha no sábado, quem pega o fora do horário e o funil dono. Com a
--    fila, o responsável fixo não vale (salvar zera `responsavel_id`).
-- 2. `kommo_fila_vez`: quem pegou o último negócio pela vez. Só a chave de
--    serviço lê e grava, e só pelas duas funções.
-- 3. `kommo_automacao_salvar` guarda a fila conferida (todo vendedor ativo na
--    Kommo), e salvar continua desligando a automação.
-- 4. `kommo_automacoes_lista` devolve a fila para a tela.

alter table public.kommo_automacoes add column if not exists fila jsonb;

create table if not exists public.kommo_fila_vez (
  fila text primary key,
  ultimo bigint not null,
  em timestamptz not null default now()
);
alter table public.kommo_fila_vez enable row level security;
revoke all on public.kommo_fila_vez from anon, authenticated;

create or replace function public.kommo_fila_ultimo(p_fila text)
returns bigint
language sql
stable
security definer
set search_path = ''
as $$
  select v.ultimo from public.kommo_fila_vez v where v.fila = p_fila;
$$;

create or replace function public.kommo_fila_marcar(p_fila text, p_usuario bigint)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.kommo_fila_vez (fila, ultimo, em) values (p_fila, p_usuario, now())
  on conflict (fila) do update set ultimo = excluded.ultimo, em = excluded.em;
$$;

revoke all on function public.kommo_fila_ultimo(text) from public, anon, authenticated;
revoke all on function public.kommo_fila_marcar(text, bigint) from public, anon, authenticated;
grant execute on function public.kommo_fila_ultimo(text) to service_role;
grant execute on function public.kommo_fila_marcar(text, bigint) to service_role;

-- ------------------------------------------------------------------ salvar

-- A da 0262, guardando também a fila da recuperação.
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
  v_fila jsonb := null;
  v_membros jsonb;
  v_pedidos integer;
  v_fora bigint;
  v_dono bigint;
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

  -- A fila (0263): só na recuperação. Todo vendedor precisa estar ativo na Kommo; a ordem é a da vez.
  if p_id = 'recuperacao' and jsonb_typeof(p_config -> 'fila') = 'object' then
    if jsonb_typeof(p_config -> 'fila' -> 'membros') <> 'array' then
      return jsonb_build_object('ok', false, 'erro', 'fila');
    end if;
    begin
      select count(*) into v_pedidos from jsonb_array_elements(p_config -> 'fila' -> 'membros');
      select coalesce(jsonb_agg(jsonb_build_object('id', m.id, 'sabado', m.sabado) order by m.ord), '[]'::jsonb)
      into v_membros
      from (
        select distinct on ((x ->> 'id')::bigint) (x ->> 'id')::bigint as id,
               coalesce((x ->> 'sabado')::boolean, true) as sabado, t.ord
        from jsonb_array_elements(p_config -> 'fila' -> 'membros') with ordinality as t(x, ord)
        where jsonb_typeof(x) = 'object'
        order by (x ->> 'id')::bigint, t.ord
      ) m
      where exists (select 1 from public.kommo_usuarios u where u.id = m.id and u.ativo);
      v_fora := nullif(p_config -> 'fila' ->> 'fora_do_horario', '')::bigint;
      v_dono := nullif(p_config -> 'fila' ->> 'funil_dono', '')::bigint;
    exception when others then
      return jsonb_build_object('ok', false, 'erro', 'fila');
    end;
    if jsonb_array_length(v_membros) = 0 or jsonb_array_length(v_membros) <> v_pedidos then
      return jsonb_build_object('ok', false, 'erro', 'fila');
    end if;
    if v_fora is not null and not exists (select 1 from public.kommo_usuarios u where u.id = v_fora and u.ativo) then
      return jsonb_build_object('ok', false, 'erro', 'fila');
    end if;
    if v_dono is not null and not exists (select 1 from public.kommo_funis f where f.id = v_dono and not f.arquivado) then
      return jsonb_build_object('ok', false, 'erro', 'fila');
    end if;
    v_fila := jsonb_build_object('membros', v_membros, 'fora_do_horario', v_fora, 'funil_dono', v_dono);
    v_resp := null;
  end if;

  v_problema := public.kommo_automacao_problema(p_id, v_funil, v_etapa, v_etapas, v_resp);
  -- Salva mesmo incompleta (para a diretoria montar aos poucos); só não liga.
  update public.kommo_automacoes a
  set funil_id = v_funil, etapa_id = v_etapa, etapas = v_etapas, responsavel_id = v_resp, fila = v_fila,
      espera_min = v_espera, limite_por_hora = v_limite,
      ativa = false, ativada_por = null, ativada_em = null,
      editada_por = v_eu, editada_em = now()
  where a.id = p_id;
  return jsonb_build_object('ok', true, 'desligou', coalesce(v_era, false), 'problema', v_problema);
end
$$;

-- ------------------------------------------------------------------ lista da tela

-- A da 0173, com a fila.
create or replace function public.kommo_automacoes_lista()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select case when not coalesce(public.is_admin(), false) then null else jsonb_build_object(
    'tem_chave', exists (select 1 from public.integration_tokens t where t.provider = 'kommo'),
    'automacoes', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', a.id,
        'ativa', a.ativa,
        'funil_id', a.funil_id,
        'etapa_id', a.etapa_id,
        'etapas', a.etapas,
        'responsavel_id', a.responsavel_id,
        'fila', a.fila,
        'espera_min', a.espera_min,
        'limite_por_hora', a.limite_por_hora,
        'ativada_em', a.ativada_em,
        'ativada_por', (select coalesce(nullif(p.full_name, ''), split_part(p.email, '@', 1)) from public.profiles p where p.id = a.ativada_por),
        'editada_em', a.editada_em,
        'editada_por', (select coalesce(nullif(p.full_name, ''), split_part(p.email, '@', 1)) from public.profiles p where p.id = a.editada_por),
        'problema', public.kommo_automacao_problema(a.id, a.funil_id, a.etapa_id, a.etapas, a.responsavel_id),
        'feitas_30d', (select count(*) from public.kommo_escritas e where e.automacao = a.id and e.estado = 'ok' and e.criado_em > now() - interval '30 days'),
        'falhas_30d', (select count(*) from public.kommo_escritas e where e.automacao = a.id and e.estado in ('recusada', 'erro', 'enviando') and e.criado_em > now() - interval '30 days')
      ) order by array_position(array['recuperacao', 'pos_venda', 'sac', 'tarefas'], a.id))
      from public.kommo_automacoes a
    ), '[]'::jsonb),
    'funis', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', f.id,
        'nome', f.nome,
        'etapas', coalesce((
          select jsonb_agg(jsonb_build_object('id', e.id, 'nome', e.nome, 'ordem', e.ordem, 'tipo', e.tipo) order by e.ordem, e.id)
          from public.kommo_etapas e where e.funil_id = f.id
        ), '[]'::jsonb)
      ) order by f.ordem, f.id)
      from public.kommo_funis f where not f.arquivado
    ), '[]'::jsonb),
    'usuarios', coalesce((
      select jsonb_agg(jsonb_build_object('id', u.id, 'nome', u.nome) order by u.nome)
      from public.kommo_usuarios u where u.ativo
    ), '[]'::jsonb),
    'escritas', coalesce((
      select jsonb_agg(x order by (x ->> 'id')::bigint desc)
      from (
        select jsonb_build_object(
          'id', e.id,
          'automacao', e.automacao,
          'acao', e.acao,
          'estado', e.estado,
          'referencia', e.referencia,
          'rotulo', e.rotulo,
          'negocio_id', e.negocio_id,
          'http', e.http,
          'erro', e.erro,
          'antes', e.antes,
          'depois', e.depois,
          'criado_em', e.criado_em,
          'terminado_em', e.terminado_em,
          'feita_por', (select coalesce(nullif(p.full_name, ''), split_part(p.email, '@', 1)) from public.profiles p where p.id = e.feita_por)
        ) as x
        from public.kommo_escritas e
        order by e.id desc
        limit 150
      ) t
    ), '[]'::jsonb)
  ) end;
$$;
