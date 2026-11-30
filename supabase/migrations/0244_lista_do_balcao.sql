-- 0244: a lista do dia da loja física, no balcão (cartão 116).
--
-- A lista do dia (cartão 106) é dos vendedores da loja online. A loja física
-- ganha a dela, na tela do Balcão, com o MESMO registro de contato
-- (`prospeccao_contatos`): os leads do balcão que não compraram (três toques,
-- no dia 1, no 7 e no 21, como o contato sem compra da loja online) e os
-- aniversários das datas especiais dos pedidos da loja nos próximos 7 dias.
-- Cada conta de loja vê só a loja dela (`balcao_pode`); gerência e diretoria
-- escolhem a loja.
--
-- O contato do balcão conta na espera dos vendedores (o mesmo cliente não é
-- chamado duas vezes), mas fica FORA do placar de prospecção (é do e-commerce)
-- e não sugere vendedor no pedido do site (`prospeccao_contato_antes` já exige
-- quem lança venda). Em 30/11/2026 o balcão tinha zero leads e zero pedidos.

alter table public.prospeccao_contatos drop constraint prospeccao_contatos_fonte_check;
alter table public.prospeccao_contatos add constraint prospeccao_contatos_fonte_check
  check (fonte = any (array['oportunidade', 'escada', 'prata_para_ouro', 'contato_sem_compra', 'kommo_perdido', 'balcao_lead', 'balcao_data']::text[]));

-- As referências do balcão: `bl` mais o id do lead, `bp` mais o id do pedido.
create or replace function public.cliente_da_ref(p_ref text)
 returns text
 language sql
 stable
 set search_path to ''
as $function$
  select case
    when p_ref ~ '^p[1-9][0-9]{0,14}$' then (
      select coalesce(t.cliente_telefone, t.cliente_email, t.cliente_codigo)
      from public.tray_pedidos t
      where t.pedido = substr(p_ref, 2)::bigint)
    when p_ref ~ '^v[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then (
      select v.cliente_telefone from public.vendas_avulsas v where v.id = substr(p_ref, 2)::uuid)
    when p_ref ~ '^l[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then (
      select l.whatsapp from public.leads l where l.id = substr(p_ref, 2)::uuid)
    when p_ref ~ '^bl[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then (
      select l.cliente_telefone from public.loja_leads l where l.id = substr(p_ref, 3)::uuid)
    when p_ref ~ '^bp[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then (
      select p.cliente_telefone from public.loja_pedidos p where p.id = substr(p_ref, 3)::uuid)
  end;
$function$;

-- A loja de uma referência do balcão (nula para as outras).
create or replace function public.loja_da_ref_do_balcao(p_ref text)
 returns text
 language sql
 stable
 security definer
 set search_path to ''
as $function$
  select case
    when p_ref ~ '^bl[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then (
      select l.loja from public.loja_leads l where l.id = substr(p_ref, 3)::uuid)
    when p_ref ~ '^bp[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then (
      select p.loja from public.loja_pedidos p where p.id = substr(p_ref, 3)::uuid)
  end;
$function$;
revoke all on function public.loja_da_ref_do_balcao(text) from public, anon;
grant execute on function public.loja_da_ref_do_balcao(text) to authenticated, service_role;

create or replace function public.prospeccao_registrar(p_ref text, p_fonte text, p_tipo text, p_ocorrencia date, p_resultado text, p_cliente text DEFAULT NULL::text, p_motivo text DEFAULT NULL::text, p_nota text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_eu uuid := (select auth.uid());
  v_hoje date := (now() at time zone 'America/Sao_Paulo')::date;
  v_chave text;
  v_id bigint;
begin
  -- Cartão 116: a loja registra o contato da lista do balcão (fontes balcao_*), só de lead ou pedido da loja dela;
  -- as outras fontes continuam de quem lança venda.
  if v_eu is null or (
       case when p_fonte in ('balcao_lead', 'balcao_data')
            then not coalesce(public.balcao_pode(public.loja_da_ref_do_balcao(p_ref)), false)
            else not coalesce(public.tem_acesso('lancar_venda'), false) end) then
    return jsonb_build_object('ok', false, 'motivo', 'sem_acesso');
  end if;
  if p_fonte is null or p_fonte not in ('oportunidade', 'escada', 'prata_para_ouro', 'contato_sem_compra', 'kommo_perdido', 'balcao_lead', 'balcao_data')
     or p_resultado is null or p_resultado not in ('falei', 'sem_resposta', 'vendeu', 'nao_quer', 'numero_errado')
     or char_length(coalesce(p_nota, '')) > 300 or char_length(coalesce(p_motivo, '')) > 300
     or (p_fonte = 'oportunidade' and (p_tipo is null or p_tipo not in (
       'aniversario_cliente', 'aniversario_par', 'aniversario_namoro', 'aniversario_casamento',
       'casamento_chegando', 'namoro_sem_noivado', 'um_ano_da_compra')
       or p_ocorrencia is null or p_ocorrencia not between v_hoje - 400 and v_hoje + 400))
     or (p_fonte = 'balcao_lead' and p_ref !~ '^bl[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$')
     or (p_fonte = 'balcao_data' and (p_ref !~ '^bp[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
                                      or p_ocorrencia is null or p_ocorrencia not between v_hoje - 30 and v_hoje + 30)) then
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
  values (v_chave, p_fonte, case when p_fonte = 'oportunidade' then p_tipo when p_fonte = 'balcao_data' then 'data_especial' end, p_ref,
          case when p_fonte in ('oportunidade', 'balcao_data') then p_ocorrencia end, p_resultado,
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
$function$;

create or replace function public.prospeccao_desfazer(p_id bigint)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_eu uuid := (select auth.uid());
  v_hoje date := (now() at time zone 'America/Sao_Paulo')::date;
  c public.prospeccao_contatos%rowtype;
begin
  if v_eu is null or not (coalesce(public.tem_acesso('lancar_venda'), false) or coalesce(public.tem_acesso('balcao'), false)) then
    return jsonb_build_object('ok', false, 'motivo', 'sem_acesso');
  end if;
  select * into c from public.prospeccao_contatos where id = p_id and desfeito_em is null;
  -- Cartão 116: contato do balcão se desfaz por quem pode a loja dele; os outros, só por quem lança venda.
  if found and (case when c.fonte in ('balcao_lead', 'balcao_data')
                     then not coalesce(public.balcao_pode(public.loja_da_ref_do_balcao(c.ref)), false)
                     else not coalesce(public.tem_acesso('lancar_venda'), false) end) then
    return jsonb_build_object('ok', false, 'motivo', 'sem_acesso');
  end if;
  if not found or (c.em at time zone 'America/Sao_Paulo')::date <> v_hoje then
    return jsonb_build_object('ok', false, 'motivo', 'nao_encontrado');
  end if;
  if c.vendedor <> v_eu and not coalesce(public.tem_acesso('vendas'), false)
     and not (c.fonte in ('balcao_lead', 'balcao_data') and public.minha_loja() is not null) then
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
$function$;

create or replace function public.placar_de_prospeccao(p_de date, p_ate date)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if not coalesce(public.tem_acesso('vendas'), false) then
    return null;
  end if;
  return (
    with contatos as (
      select c.vendedor,
             count(*) as contatos,
             count(distinct c.chave) as clientes,
             count(*) filter (where c.resultado = 'falei') as falei,
             count(*) filter (where c.resultado = 'sem_resposta') as sem_resposta,
             count(*) filter (where c.resultado = 'vendeu') as vendeu,
             count(*) filter (where c.resultado in ('nao_quer', 'numero_errado')) as sairam
      from public.prospeccao_contatos c
      where c.desfeito_em is null and (c.em at time zone 'America/Sao_Paulo')::date between p_de and p_ate
        and c.fonte not in ('balcao_lead', 'balcao_data')
      group by c.vendedor
    ),
    compras as (
      select t.pedido, t.total, s.vendedor as sugerido,
             (select pv.vendedor from public.pedidos_vendedor pv where pv.pedido = t.pedido order by pv.id desc limit 1) as marcado
      from public.tray_pedidos t
      cross join lateral public.prospeccao_contato_antes(
        coalesce(t.cliente_telefone, t.cliente_email, t.cliente_codigo),
        coalesce(t.feito_em, ((t.dia + 1)::timestamp at time zone 'America/Sao_Paulo'))) s
      where t.situacao = 'pago' and t.dia between p_de and p_ate
    ),
    por_compra as (
      select c.sugerido as vendedor, count(*) as pedidos, coalesce(sum(c.total), 0) as valor,
             count(*) filter (where c.marcado = c.sugerido) as marcados,
             count(*) filter (where c.marcado is null) as sem_vendedor
      from compras c
      group by c.sugerido
    ),
    juntos as (
      select coalesce(a.vendedor, b.vendedor) as vendedor, a.contatos, a.clientes, a.falei, a.sem_resposta, a.vendeu, a.sairam,
             b.pedidos, b.valor, b.marcados, b.sem_vendedor
      from contatos a
      full join por_compra b on b.vendedor = a.vendedor
    )
    select jsonb_build_object(
      'por_vendedor', coalesce((
        select jsonb_agg(jsonb_build_object(
          'vendedor_id', j.vendedor,
          'vendedor', coalesce(split_part(pr.full_name, ' ', 1), 'Sem nome'),
          'contatos', coalesce(j.contatos, 0),
          'clientes', coalesce(j.clientes, 0),
          'falei', coalesce(j.falei, 0),
          'sem_resposta', coalesce(j.sem_resposta, 0),
          'vendeu', coalesce(j.vendeu, 0),
          'sairam', coalesce(j.sairam, 0),
          'compras', coalesce(j.pedidos, 0),
          'compras_valor', coalesce(j.valor, 0),
          'compras_marcadas', coalesce(j.marcados, 0),
          'compras_sem_vendedor', coalesce(j.sem_vendedor, 0)
        ) order by coalesce(j.pedidos, 0) desc, coalesce(j.contatos, 0) desc)
        from juntos j
        left join public.profiles pr on pr.id = j.vendedor
      ), '[]'::jsonb)
    )
  );
end;
$function$;

-- A lista do dia da loja. Os toques do lead e as esperas são os da lista da
-- loja online (dia 1, 7 e 21 desde o lead, e 6 e 14 dias desde o toque
-- anterior); o aniversário da data especial vale do dia até 7 dias antes, a
-- partir do primeiro aniversário (a data em si é o evento da compra).
create or replace function public.lista_do_balcao(p_loja text default null)
returns jsonb
language plpgsql
stable
security definer
set search_path to ''
as $$
declare
  v_hoje date := (now() at time zone 'America/Sao_Paulo')::date;
  v_loja text := coalesce(public.minha_loja(), nullif(btrim(coalesce(p_loja, '')), ''));
begin
  if not coalesce(public.tem_acesso('balcao'), false) then
    raise exception 'Seu acesso não abre o balcão.' using errcode = '42501';
  end if;
  if v_loja is null or not coalesce(public.balcao_pode(v_loja), false) then
    return jsonb_build_object('loja', v_loja, 'itens', '[]'::jsonb);
  end if;
  return jsonb_build_object('loja', v_loja, 'hoje', v_hoje, 'itens', coalesce((
    select jsonb_agg(i.item order by i.peso desc, i.desde)
    from (
      select jsonb_build_object(
               'ref', 'bl' || l.id::text, 'fonte', 'balcao_lead', 'ocorrencia', null,
               'cliente_nome', l.cliente_nome, 'telefone', l.cliente_telefone,
               'interesse', coalesce(nullif(btrim(l.interesse), ''), l.tipo_produto), 'motivo_da_compra', l.motivo,
               'desde', (l.criado_em at time zone 'America/Sao_Paulo')::date, 'toque', t.toques + 1,
               'ultimo', t.ultimo) as item,
             80 - t.toques * 6 as peso,
             (l.criado_em at time zone 'America/Sao_Paulo')::date as desde
        from public.loja_leads l
        cross join lateral (
          select count(*)::integer as toques,
                 max((c.em at time zone 'America/Sao_Paulo')::date) as ultimo,
                 coalesce(bool_or(c.resultado in ('vendeu', 'nao_quer', 'numero_errado')), false) as parou
            from public.prospeccao_contatos c
           where c.ref = 'bl' || l.id::text and c.desfeito_em is null) t
       where l.loja = v_loja
         and l.cliente_telefone is not null
         and (l.criado_em at time zone 'America/Sao_Paulo')::date between v_hoje - 90 and v_hoje - 1
         and not t.parou and t.toques < 3
         and v_hoje - (l.criado_em at time zone 'America/Sao_Paulo')::date >= (array[1, 7, 21])[t.toques + 1]
         and (t.ultimo is null or v_hoje - t.ultimo >= (array[1, 6, 14])[t.toques + 1])
         and not exists (
           select 1 from public.loja_pedidos p
            where p.cliente_telefone = l.cliente_telefone and p.cancelado_em is null and p.criado_em > l.criado_em)
         and not exists (select 1 from public.clientes_sem_contato s where s.chave = l.cliente_telefone and s.desfeito_em is null)
      union all
      select jsonb_build_object(
               'ref', 'bp' || p.id::text, 'fonte', 'balcao_data', 'ocorrencia', o.dia,
               'cliente_nome', p.cliente_nome, 'telefone', p.cliente_telefone,
               'interesse', null, 'motivo_da_compra', p.motivo, 'numero', p.numero,
               'data_especial', p.data_especial, 'desde', o.dia, 'toque', 1, 'ultimo', null) as item,
             90 - (o.dia - v_hoje) as peso,
             o.dia as desde
        from public.loja_pedidos p
        cross join lateral (
          select case when a.este >= v_hoje then a.este else (p.data_especial + make_interval(years => a.anos + 1))::date end as dia
            from (select (p.data_especial + make_interval(years => (extract(year from v_hoje) - extract(year from p.data_especial))::integer))::date as este,
                         (extract(year from v_hoje) - extract(year from p.data_especial))::integer as anos) a
        ) o
       where p.loja = v_loja
         and p.cancelado_em is null
         and p.data_especial is not null
         and p.cliente_telefone is not null
         and o.dia between v_hoje and v_hoje + 7
         and o.dia > p.data_especial
         and not exists (
           select 1 from public.prospeccao_contatos c
            where c.ref = 'bp' || p.id::text and c.ocorrencia = o.dia and c.desfeito_em is null)
         and not exists (select 1 from public.clientes_sem_contato s where s.chave = p.cliente_telefone and s.desfeito_em is null)
    ) i
  ), '[]'::jsonb));
end $$;

revoke all on function public.lista_do_balcao(text) from public, anon;
grant execute on function public.lista_do_balcao(text) to authenticated;

-- Contato do balcão não põe ninguém como "quem cuida" da ficha: o cliente é da
-- loja física, e quem registra pode ser alguém da diretoria olhando a loja.
create or replace function public.ficha_cuidar_pelo_contato()
 returns trigger
 language plpgsql
 security definer
 set search_path to ''
as $function$
begin
  if new.resultado in ('falei', 'vendeu') and new.fonte not in ('balcao_lead', 'balcao_data') then
    perform public.ficha_cuidar_se_vazio(new.chave, new.vendedor);
  end if;
  return null;
end;
$function$;
