-- 0215: prospecção ativa, a lista do dia do vendedor (cartão 106).
--
-- A lista é CONTA, como as oportunidades: o banco separa quem pode entrar
-- (as bases abaixo) e quem decide a ordem, o vendedor de cada nome, o texto e
-- o tamanho da fila é `src/lib/clientes/prospeccao.ts`, que tem teste.
--
-- As bases: quem comprou aliança de namoro e não comprou de noivado nem de
-- casamento (a escada do casal), quem comprou em prata e não comprou em ouro,
-- quem deixou o contato no pop-up, na bio ou no grupo e não comprou, e as
-- conversas do e-commerce na Kommo que fecharam sem retorno. Nada aqui é
-- recuperação de venda: são pessoas que já compraram ou deixaram contato.
--
-- O que se grava é pouco: cada contato feito pela lista (quem, quando, o
-- resultado) e quem não quer mais contato. O contato desfeito não se apaga:
-- ganha `desfeito_em`, como o resto do painel.
--
-- Ninguém lê nem grava direto: RLS ligada sem policy, e tudo passa pelas
-- funções, `security definer` com a área conferida por dentro.

create table public.prospeccao_contatos (
  id bigint generated always as identity primary key,
  -- O cliente: a mesma chave da ficha, `coalesce(telefone, email, codigo)`.
  chave text not null,
  fonte text not null check (fonte in ('oportunidade', 'escada', 'prata_para_ouro', 'contato_sem_compra', 'kommo_perdido')),
  -- O tipo da oportunidade, quando a fonte é uma oportunidade da tela por data.
  tipo text,
  -- De onde o nome veio na lista: p<pedido>, v<venda>, l<contato>, k<negócio da Kommo>.
  ref text not null,
  ocorrencia date,
  resultado text not null check (resultado in ('falei', 'sem_resposta', 'vendeu', 'nao_quer', 'numero_errado')),
  -- Fotografia do que a pessoa viu, para o histórico e o placar não dependerem da base de hoje.
  cliente_nome text check (char_length(cliente_nome) <= 160),
  motivo text check (char_length(motivo) <= 300),
  nota text check (char_length(nota) <= 300),
  vendedor uuid not null references auth.users (id),
  em timestamptz not null default now(),
  desfeito_em timestamptz
);

create index prospeccao_contatos_chave on public.prospeccao_contatos (chave, em desc) where desfeito_em is null;
create index prospeccao_contatos_vendedor on public.prospeccao_contatos (vendedor, em desc) where desfeito_em is null;

alter table public.prospeccao_contatos enable row level security;
revoke all on table public.prospeccao_contatos from anon, authenticated;

-- Quem pediu para não ser chamado, ou cujo número não é dele. Sai de toda lista.
create table public.clientes_sem_contato (
  chave text primary key,
  motivo text not null check (motivo in ('nao_quer', 'numero_errado')),
  contato bigint references public.prospeccao_contatos (id),
  por uuid references auth.users (id),
  em timestamptz not null default now(),
  desfeito_em timestamptz
);

alter table public.clientes_sem_contato enable row level security;
revoke all on table public.clientes_sem_contato from anon, authenticated;

-- -------------------------------------------------------------- as bases

-- `p_espera` e `p_janelas` vêm de `prospeccao.ts` (ESPERA e JANELAS), para os
-- prazos morarem num lugar só: quem muda um, muda ali.
create or replace function public.base_da_prospeccao(p_hoje date, p_espera jsonb, p_janelas jsonb, p_kommo_motivos text[], p_limite integer default 150)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_eu uuid := (select auth.uid());
  v_limite integer := least(greatest(coalesce(p_limite, 150), 1), 400);
  v_falei integer := coalesce((p_espera->>'falei')::integer, 45);
  v_vendeu integer := coalesce((p_espera->>'vendeu')::integer, 90);
  v_sem integer := coalesce((p_espera->>'sem_resposta')::integer, 3);
  v_seguidas integer := coalesce((p_espera->>'sem_resposta_seguidas')::integer, 3);
  v_longa integer := coalesce((p_espera->>'sem_resposta_longa')::integer, 60);
  v_r jsonb;
begin
  if v_eu is null or not coalesce(public.tem_acesso('lancar_venda'), false) then
    return null;
  end if;

  with
  -- Quem está esperando para ser chamado de novo, pelo último resultado.
  ult as (
    select c.chave,
           max(c.em) filter (where c.resultado = 'falei') as falei,
           max(c.em) filter (where c.resultado = 'vendeu') as vendeu,
           max(c.em) filter (where c.resultado = 'sem_resposta') as sem,
           count(*) filter (where c.resultado = 'sem_resposta' and c.em > now() - make_interval(days => v_longa)) as n_sem
    from public.prospeccao_contatos c
    where c.desfeito_em is null and c.em > now() - interval '400 days'
    group by c.chave
  ),
  fora as (
    select u.chave from ult u
    where u.falei > now() - make_interval(days => v_falei)
       or u.vendeu > now() - make_interval(days => v_vendeu)
       or u.sem > now() - make_interval(days => case when u.n_sem >= v_seguidas then v_longa else v_sem end)
    union
    select s.chave from public.clientes_sem_contato s where s.desfeito_em is null
  ),
  itens as (
    select coalesce(t.cliente_telefone, t.cliente_email, t.cliente_codigo) as chave, t.pedido, t.dia, t.total,
           i->>'nome' as nome, i->>'info' as info,
           lower(extensions.unaccent('extensions.unaccent'::regdictionary, coalesce(i->>'nome', ''))) as n
    from public.tray_pedidos t
    cross join lateral jsonb_array_elements(case when jsonb_typeof(t.itens) = 'array' then t.itens else '[]'::jsonb end) i
    where t.situacao = 'pago' and coalesce(nullif(i->>'preco', '')::numeric, 0) > 0
  ),
  -- O mesmo corte de `tipoDaPeca` (oportunidades.ts), só para separar os candidatos.
  -- Quem decide de verdade é o código, que recebe as peças de cada um.
  tipos as (
    select it.*,
      case
        when it.n ~ '^(caixinha|caixa|estojo|porta|embalagem|sacola|flanela)\M' then 'outra'
        when it.n ~ 'namoro|compromisso' then 'namoro'
        when it.n ~ 'casamento' then 'casamento'
        when it.n ~ 'noivado' then 'noivado'
        when it.n ~ 'alianca' then 'alianca'
        when it.n ~ '\m(anel|aneis)\M' then 'anel'
        else 'outra'
      end as tipo,
      (it.n ~ '\mprata\M') as prata,
      (it.n ~ '\mouro\M' and it.n !~ '\mprata\M|banhad|folhead|semijoia|filete|fio de ouro') as ouro
    from itens it
  ),
  por_cliente as (
    select tp.chave,
           max(tp.dia) filter (where tp.tipo = 'namoro') as namoro,
           bool_or(tp.tipo in ('casamento', 'noivado', 'alianca')) as adiante,
           max(tp.dia) filter (where tp.prata and tp.tipo <> 'outra') as prata,
           bool_or(tp.ouro) as ouro,
           max(tp.total) as gasto
    from tipos tp
    where tp.chave is not null
    group by tp.chave
  ),
  escada as (
    select pc.chave, pc.namoro as dia from por_cliente pc
    where pc.namoro between p_hoje - coalesce((p_janelas->>'escada_ate')::integer, 540) and p_hoje - coalesce((p_janelas->>'escada_de')::integer, 180)
      and not coalesce(pc.adiante, false)
      and not exists (select 1 from fora f where f.chave = pc.chave)
    order by pc.namoro
    limit v_limite
  ),
  prata as (
    select pc.chave, pc.prata as dia from por_cliente pc
    where pc.prata between p_hoje - coalesce((p_janelas->>'prata_ate')::integer, 365) and p_hoje - coalesce((p_janelas->>'prata_de')::integer, 180)
      and not coalesce(pc.ouro, false)
      and not exists (select 1 from escada e where e.chave = pc.chave)
      and not exists (select 1 from fora f where f.chave = pc.chave)
    order by pc.gasto desc nulls last
    limit v_limite
  ),
  -- O contato mais recente de cada número, sem compra paga depois dele.
  contatos as (
    select * from (
      select distinct on (l.whatsapp) l.*
      from public.leads l
      where l.whatsapp ~ '^55[0-9]{10,11}$'
        and l.criado_em >= now() - make_interval(days => coalesce((p_janelas->>'contato_ate')::integer, 90))
        and l.criado_em < now() - make_interval(days => coalesce((p_janelas->>'contato_de')::integer, 1))
      order by l.whatsapp, l.criado_em desc
    ) l
    where not exists (
        select 1 from public.tray_pedidos t
        where coalesce(t.cliente_telefone, t.cliente_email, t.cliente_codigo) = l.whatsapp
          and t.situacao = 'pago' and t.feito_em >= l.criado_em - interval '1 day')
      and not exists (
        select 1 from public.vendas_avulsas v
        where v.cliente_telefone = l.whatsapp and v.estornada_em is null and v.dia >= (l.criado_em at time zone 'America/Sao_Paulo')::date - 1)
      and not exists (select 1 from fora f where f.chave = l.whatsapp)
    order by l.criado_em desc
    limit v_limite
  ),
  kommo as (
    select * from (
      select distinct on (c.telefone) n.id, n.criado_em, n.motivo_compra, n.origem_cliente, n.utm_campaign,
             n.responsavel_id, mp.nome as perda, c.telefone, c.nome
      from public.kommo_negocios n
      join public.kommo_funis fu on fu.id = n.funil_id
      join public.kommo_motivos_perda mp on mp.id = n.motivo_perda_id
      join public.kommo_contatos c on c.id = n.contato_id
      where not n.apagado and fu.nome ilike 'ECOMM%' and mp.nome = any (p_kommo_motivos)
        and n.motivo_compra is not null and c.telefone ~ '^55[0-9]{10,11}$'
        and n.criado_em >= now() - make_interval(days => coalesce((p_janelas->>'kommo_ate')::integer, 150))
        and n.criado_em < now() - make_interval(days => coalesce((p_janelas->>'kommo_de')::integer, 20))
      order by c.telefone, n.criado_em desc
    ) k
    where not exists (
        select 1 from public.tray_pedidos t
        where coalesce(t.cliente_telefone, t.cliente_email, t.cliente_codigo) = k.telefone
          and t.situacao = 'pago' and t.feito_em >= k.criado_em - interval '1 day')
      and not exists (select 1 from public.leads l where l.whatsapp = k.telefone and l.criado_em > now() - interval '90 days')
      and not exists (select 1 from fora f where f.chave = k.telefone)
    order by k.criado_em desc
    limit v_limite
  ),
  -- Peças pagas de cada candidato das duas bases de compra, sem preço.
  pecas_de as (
    select x.chave, jsonb_agg(jsonb_build_object('pedido', tp.pedido, 'dia', tp.dia, 'nome', tp.nome,
             'info', case when tp.tipo = 'namoro' or tp.prata then tp.info end) order by tp.dia) as pecas
    from (select chave from escada union select chave from prata) x
    join tipos tp on tp.chave = x.chave
    group by x.chave
  ),
  -- Quem já cuida de cada candidato: a ficha, o último pedido marcado, a última venda por fora.
  donos as (
    select k.chave,
      (select f.responsavel_id from public.clientes_fichas f where f.chave = k.chave) as ficha,
      (select pv.vendedor from public.pedidos_vendedor pv
         join public.tray_pedidos t on t.pedido = pv.pedido
        where coalesce(t.cliente_telefone, t.cliente_email, t.cliente_codigo) = k.chave
        order by pv.em desc limit 1) as pedido,
      (select v.vendedor_id from public.vendas_avulsas v
        where v.cliente_telefone = k.chave and v.estornada_em is null
        order by v.dia desc limit 1) as por_fora
    from (select chave from escada union select chave from prata union select whatsapp from contatos) k
  )
  select jsonb_build_object(
    'eu', v_eu,
    'eu_nome', (select split_part(p.full_name, ' ', 1) from public.profiles p where p.id = v_eu),
    'ver_todos', coalesce(public.tem_acesso('vendas'), false),
    'vendedores', coalesce((
      select jsonb_agg(jsonb_build_object('id', p.id, 'nome', split_part(p.full_name, ' ', 1)) order by p.id)
      from public.profiles p where p.is_active and p.role = 'vendas'), '[]'::jsonb),
    'fora', coalesce((select jsonb_agg(f.chave) from fora f), '[]'::jsonb),
    'hoje', coalesce((
      select jsonb_agg(jsonb_build_object('id', c.id, 'chave', c.chave, 'fonte', c.fonte, 'tipo', c.tipo, 'ref', c.ref,
               'ocorrencia', c.ocorrencia, 'resultado', c.resultado, 'cliente', c.cliente_nome, 'motivo', c.motivo,
               'vendedor', c.vendedor, 'em', c.em) order by c.em)
      from public.prospeccao_contatos c
      where c.desfeito_em is null and (c.em at time zone 'America/Sao_Paulo')::date = p_hoje), '[]'::jsonb),
    'escada', coalesce((
      select jsonb_agg(public.resumo_do_cliente(e.chave) || jsonb_build_object('chave', e.chave, 'dia', e.dia,
               'pecas', (select pd.pecas from pecas_de pd where pd.chave = e.chave),
               'donos', (select to_jsonb(d) - 'chave' from donos d where d.chave = e.chave)))
      from escada e), '[]'::jsonb),
    'prata', coalesce((
      select jsonb_agg(public.resumo_do_cliente(p.chave) || jsonb_build_object('chave', p.chave, 'dia', p.dia,
               'pecas', (select pd.pecas from pecas_de pd where pd.chave = p.chave),
               'donos', (select to_jsonb(d) - 'chave' from donos d where d.chave = p.chave)))
      from prata p), '[]'::jsonb),
    'contatos', coalesce((
      select jsonb_agg(jsonb_build_object('ref', 'l' || l.id, 'chave', l.whatsapp, 'nome', l.nome, 'telefone', l.whatsapp,
               'momento', l.momento, 'origem', l.origem, 'campanha', l.campanha, 'posicao', l.posicao, 'criado_em', l.criado_em,
               'donos', (select to_jsonb(d) - 'chave' from donos d where d.chave = l.whatsapp)))
      from contatos l), '[]'::jsonb),
    'kommo', coalesce((
      select jsonb_agg(jsonb_build_object('ref', 'k' || k.id, 'chave', k.telefone, 'nome', k.nome, 'telefone', k.telefone,
               'motivo_compra', k.motivo_compra, 'perda', k.perda, 'origem', k.origem_cliente, 'campanha', k.utm_campaign,
               'criado_em', k.criado_em,
               'donos', jsonb_build_object('kommo', (select m.profile_id from public.kommo_mapa m where m.usuario_id = k.responsavel_id))))
      from kommo k), '[]'::jsonb)
  ) into v_r;

  return v_r;
end;
$$;

revoke all on function public.base_da_prospeccao(date, jsonb, jsonb, text[], integer) from public, anon;
grant execute on function public.base_da_prospeccao(date, jsonb, jsonb, text[], integer) to authenticated;

-- --------------------------------------------------------- o contato feito

create or replace function public.prospeccao_registrar(
  p_ref text, p_fonte text, p_tipo text, p_ocorrencia date, p_resultado text,
  p_cliente text default null, p_motivo text default null, p_nota text default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_eu uuid := (select auth.uid());
  v_hoje date := (now() at time zone 'America/Sao_Paulo')::date;
  v_chave text;
  v_id bigint;
begin
  if v_eu is null or not coalesce(public.tem_acesso('lancar_venda'), false) then
    return jsonb_build_object('ok', false, 'motivo', 'sem_acesso');
  end if;
  if p_fonte is null or p_fonte not in ('oportunidade', 'escada', 'prata_para_ouro', 'contato_sem_compra', 'kommo_perdido')
     or p_resultado is null or p_resultado not in ('falei', 'sem_resposta', 'vendeu', 'nao_quer', 'numero_errado')
     or char_length(coalesce(p_nota, '')) > 300 or char_length(coalesce(p_motivo, '')) > 300
     or (p_fonte = 'oportunidade' and (p_tipo is null or p_tipo not in (
       'aniversario_cliente', 'aniversario_par', 'aniversario_namoro', 'aniversario_casamento',
       'casamento_chegando', 'namoro_sem_noivado', 'um_ano_da_compra')
       or p_ocorrencia is null or p_ocorrencia not between v_hoje - 400 and v_hoje + 400)) then
    return jsonb_build_object('ok', false, 'motivo', 'dados');
  end if;

  v_chave := case
    when p_ref ~ '^k[1-9][0-9]{0,15}$' then (
      select c.telefone from public.kommo_negocios n join public.kommo_contatos c on c.id = n.contato_id
      where n.id = substr(p_ref, 2)::bigint)
    else public.cliente_da_ref(p_ref)
  end;
  if v_chave is null then
    return jsonb_build_object('ok', false, 'motivo', 'nao_encontrado');
  end if;

  insert into public.prospeccao_contatos (chave, fonte, tipo, ref, ocorrencia, resultado, cliente_nome, motivo, nota, vendedor)
  values (v_chave, p_fonte, case when p_fonte = 'oportunidade' then p_tipo end, p_ref,
          case when p_fonte = 'oportunidade' then p_ocorrencia end, p_resultado,
          left(nullif(btrim(p_cliente), ''), 160), left(nullif(btrim(p_motivo), ''), 300), nullif(btrim(p_nota), ''), v_eu)
  returning id into v_id;

  if p_resultado in ('nao_quer', 'numero_errado') then
    insert into public.clientes_sem_contato (chave, motivo, contato, por)
    values (v_chave, p_resultado, v_id, v_eu)
    on conflict (chave) do update set motivo = excluded.motivo, contato = excluded.contato, por = excluded.por, em = now(), desfeito_em = null;
  end if;

  -- A oportunidade da tela por data sai junto, menos quando ninguém respondeu.
  if p_fonte = 'oportunidade' and p_resultado <> 'sem_resposta' then
    insert into public.oportunidades_marcadas (chave, tipo, ocorrencia, decisao, nota, por)
    values (v_chave, p_tipo, p_ocorrencia, case when p_resultado in ('falei', 'vendeu') then 'falei' else 'nao_vale' end, 'Pela lista do dia', v_eu)
    on conflict (chave, tipo, ocorrencia)
    do update set decisao = excluded.decisao, nota = excluded.nota, por = excluded.por, em = now();
  end if;

  return jsonb_build_object('ok', true, 'id', v_id);
end;
$$;

revoke all on function public.prospeccao_registrar(text, text, text, date, text, text, text, text) from public, anon;
grant execute on function public.prospeccao_registrar(text, text, text, date, text, text, text, text) to authenticated;

-- Dedo erra de botão: o contato de hoje se desfaz, por quem fez ou pela gerência.
create or replace function public.prospeccao_desfazer(p_id bigint)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_eu uuid := (select auth.uid());
  v_hoje date := (now() at time zone 'America/Sao_Paulo')::date;
  c public.prospeccao_contatos%rowtype;
begin
  if v_eu is null or not coalesce(public.tem_acesso('lancar_venda'), false) then
    return jsonb_build_object('ok', false, 'motivo', 'sem_acesso');
  end if;
  select * into c from public.prospeccao_contatos where id = p_id and desfeito_em is null;
  if not found or (c.em at time zone 'America/Sao_Paulo')::date <> v_hoje then
    return jsonb_build_object('ok', false, 'motivo', 'nao_encontrado');
  end if;
  if c.vendedor <> v_eu and not coalesce(public.tem_acesso('vendas'), false) then
    return jsonb_build_object('ok', false, 'motivo', 'sem_acesso');
  end if;

  update public.prospeccao_contatos set desfeito_em = now() where id = p_id;
  update public.clientes_sem_contato set desfeito_em = now() where contato = p_id and desfeito_em is null;
  if c.fonte = 'oportunidade' then
    update public.oportunidades_marcadas set decisao = 'reaberta', nota = 'Desfeito na lista do dia', por = v_eu, em = now()
    where chave = c.chave and tipo = c.tipo and ocorrencia = c.ocorrencia and nota = 'Pela lista do dia';
  end if;
  return jsonb_build_object('ok', true);
end;
$$;

revoke all on function public.prospeccao_desfazer(bigint) from public, anon;
grant execute on function public.prospeccao_desfazer(bigint) to authenticated;

-- ------------------------------------- a tela por data respeita o "não quer"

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
        'por_fora', (
          select coalesce(jsonb_agg(jsonb_build_object('dia', v.dia, 'produto', v.produto) order by v.dia), '[]'::jsonb)
          from public.vendas_avulsas v
          where v.cliente_telefone = c.chave and v.estornada_em is null),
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
