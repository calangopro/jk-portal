-- 0220: a venda do site vai para quem fez o contato (cartão 107).
--
-- Contato registrado pela lista do dia (0215) seguido de compra paga no site
-- em até 30 dias SUGERE o vendedor no pedido: a tela de pedidos do site mostra
-- quem chamou o cliente e quando, e um toque marca. Ninguém é marcado sozinho:
-- quem confirma é o vendedor ("Fui eu que vendi") ou a gerência.
--
-- Junto: o placar de prospecção (contatos, respostas e compras depois do
-- contato, por vendedor) e o "quem cuida" da ficha preenchido sozinho pela
-- primeira venda marcada, pela venda por fora e pelo contato da lista.
--
-- O prazo de 30 dias mora aqui e em `PRAZO_DA_ATRIBUICAO` (prospeccao.ts):
-- mudou um, muda o outro.

-- O último contato que conta (falei, vendeu, sem resposta) nos 30 dias antes
-- de um instante, de alguém que ainda registra venda. Só as funções daqui chamam.
create or replace function public.prospeccao_contato_antes(p_chave text, p_quando timestamptz)
returns table (vendedor uuid, em timestamptz, resultado text, contato bigint)
language sql
stable
security definer
set search_path = ''
as $$
  select c.vendedor, c.em, c.resultado, c.id
  from public.prospeccao_contatos c
  where p_chave is not null and c.chave = p_chave and c.desfeito_em is null
    and c.resultado in ('falei', 'vendeu', 'sem_resposta')
    and c.em <= p_quando and c.em > p_quando - interval '30 days'
    and coalesce(public.pedido_pode_vender(c.vendedor), false)
  order by c.em desc
  limit 1
$$;

revoke all on function public.prospeccao_contato_antes(text, timestamptz) from public, anon, authenticated;

-- ------------------------------------------------ pedidos do site, com a sugestão

create or replace function public.pedidos_do_site(p_busca text DEFAULT NULL::text, p_filtro text DEFAULT 'sem_vendedor'::text, p_de date DEFAULT NULL::date, p_ate date DEFAULT NULL::date, p_situacao text DEFAULT 'pago'::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_eu uuid := (select auth.uid());
  v_ve_valor boolean := coalesce(public.tem_acesso('vendas'), false);
  v_atribui boolean := coalesce(public.tem_acesso('vendas') and public.tem_acesso('lancar_venda'), false);
  v_hoje date := (now() at time zone 'America/Sao_Paulo')::date;
  v_de date := coalesce(p_de, v_hoje - 30);
  v_ate date := coalesce(p_ate, v_hoje);
  v_busca text := btrim(coalesce(p_busca, ''));
  v_digitos text := regexp_replace(btrim(coalesce(p_busca, '')), '\D', '', 'g');
  v_palavras text[];
  v_tipo text;
begin
  if not coalesce(public.tem_acesso('lancar_venda'), false) then
    return null;
  end if;
  if p_filtro is null or p_filtro not in ('sem_vendedor', 'meus', 'todos', 'meus_contatos') then
    p_filtro := 'sem_vendedor';
  end if;
  -- O que foi digitado: número de pedido (até 7 dígitos), telefone (8 ou mais) ou texto.
  if v_busca = '' then
    v_tipo := 'nada';
  elsif v_busca ~ '^#?\s*[0-9]{1,7}$' then
    v_tipo := 'pedido';
  elsif v_busca ~ '^[0-9()+.\s-]+$' and char_length(v_digitos) >= 8 then
    v_tipo := 'telefone';
  else
    v_tipo := 'texto';
    v_palavras := array(
      select extensions.unaccent('extensions.unaccent'::regdictionary, lower(p))
      from regexp_split_to_table(v_busca, '\s+') p
      where char_length(p) >= 2
      limit 6);
  end if;

  return (
    with base as (
      select t.pedido, t.dia, t.feito_em, t.situacao, t.cliente_nome, t.cidade, t.uf, t.total, t.itens, t.cliente_telefone,
             coalesce(t.cliente_telefone, t.cliente_email, t.cliente_codigo) as chave,
             (select pv.vendedor from public.pedidos_vendedor pv where pv.pedido = t.pedido order by pv.id desc limit 1) as marcado,
             (select v.vendedor_id from public.vendas_avulsas v where v.pedido_recuperado = t.pedido and v.estornada_em is null order by v.feita_em limit 1) as por_fora
      from public.tray_pedidos t
      where (v_tipo = 'pedido' or t.dia between v_de and v_ate)
        and (p_situacao = 'todos' or t.situacao = 'pago')
        and case v_tipo
          when 'pedido' then t.pedido::text like regexp_replace(v_busca, '\D', '', 'g') || '%'
          when 'telefone' then regexp_replace(coalesce(t.cliente_telefone, ''), '\D', '', 'g') like '%' || right(v_digitos, 11) || '%'
          when 'texto' then (
            select bool_and(alvo.texto like '%' || w || '%')
            from unnest(v_palavras) w,
                 (select extensions.unaccent('extensions.unaccent'::regdictionary, lower(
                    coalesce(t.cliente_nome, '') || ' ' || coalesce(t.cidade, '') || ' ' ||
                    coalesce((select string_agg(i->>'nome', ' ') from jsonb_array_elements(case when jsonb_typeof(t.itens) = 'array' then t.itens else '[]'::jsonb end) i), '')
                  )) as texto) alvo
          ) is not false
          else true end
    ),
    com_vendedor as (
      select b.*, coalesce(b.marcado, b.por_fora) as vendedor, (b.marcado is null and b.por_fora is not null) as so_por_fora
      from base b
    ),
    -- O contato da lista do dia nos 30 dias antes do pedido (0220): só para pedido sem vendedor.
    com_contato as (
      select c.*, s.vendedor as sugerido, s.em as sugerido_em, s.resultado as sugerido_resultado
      from com_vendedor c
      left join lateral (
        select x.vendedor, x.em, x.resultado
        from public.prospeccao_contato_antes(c.chave, coalesce(c.feito_em, ((c.dia + 1)::timestamp at time zone 'America/Sao_Paulo'))) x
      ) s on c.vendedor is null
    ),
    filtrado as (
      select c.*, count(*) over () as encontrados
      from com_contato c
      where case p_filtro
        when 'sem_vendedor' then c.vendedor is null
        when 'meus' then c.vendedor = v_eu
        when 'meus_contatos' then c.vendedor is null and c.sugerido = v_eu
        else true end
      order by c.feito_em desc nulls last, c.pedido desc
      limit 120
    )
    select jsonb_build_object(
      'eu', v_eu,
      'de', v_de,
      'ate', v_ate,
      'busca', v_tipo,
      'encontrados', coalesce((select max(encontrados) from filtrado), 0),
      'pode', jsonb_build_object('atribuir', v_atribui, 've_valor', v_ve_valor),
      'vendedores', case when v_atribui then coalesce((
        select jsonb_agg(jsonb_build_object('id', pr.id, 'nome', coalesce(pr.full_name, 'Sem nome')) order by pr.full_name)
        from public.profiles pr where pr.is_active and public.pedido_pode_vender(pr.id)), '[]'::jsonb) end,
      'pedidos', coalesce((
        select jsonb_agg(jsonb_build_object(
          'numero', f.pedido,
          'dia', f.dia,
          'feito_em', f.feito_em,
          'situacao', f.situacao,
          'cliente', f.cliente_nome,
          'cidade', f.cidade,
          'uf', f.uf,
          'pecas', coalesce((
            select jsonb_agg(x.nome) from (
              select i->>'nome' as nome
              from jsonb_array_elements(case when jsonb_typeof(f.itens) = 'array' then f.itens else '[]'::jsonb end) i
              limit 3) x), '[]'::jsonb),
          'n_pecas', case when jsonb_typeof(f.itens) = 'array' then jsonb_array_length(f.itens) else 0 end,
          'vendedor', case when f.vendedor is not null then jsonb_build_object('id', f.vendedor, 'nome', public.chat_nome(f.vendedor)) end,
          'so_por_fora', f.so_por_fora,
          'meu', f.vendedor = v_eu,
          'sugerido', case when f.sugerido is not null then jsonb_build_object(
            'id', f.sugerido, 'nome', public.chat_nome(f.sugerido), 'em', f.sugerido_em, 'resultado', f.sugerido_resultado) end,
          -- A régua do valor: só o pedido que é da própria pessoa, ou para quem vê o faturamento.
          'total', case when v_ve_valor or f.vendedor = v_eu then f.total end
        ) order by f.feito_em desc nulls last, f.pedido desc)
        from filtrado f), '[]'::jsonb)
    )
  );
end
$function$;

-- ------------------------------------------------------------ o placar

create or replace function public.placar_de_prospeccao(p_de date, p_ate date)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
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
$$;

revoke all on function public.placar_de_prospeccao(date, date) from public, anon;
grant execute on function public.placar_de_prospeccao(date, date) to authenticated;

-- ------------------------------------------- quem cuida, preenchido sozinho

-- Só preenche o que está vazio: o que alguém escolheu na ficha não muda.
create or replace function public.ficha_cuidar_se_vazio(p_chave text, p_vendedor uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_mudou boolean := false;
begin
  if p_chave is null or char_length(p_chave) < 3 or char_length(p_chave) > 200 or p_vendedor is null
     or not coalesce(public.pedido_pode_vender(p_vendedor), false) then
    return;
  end if;
  insert into public.clientes_fichas (chave, responsavel_id)
  values (p_chave, p_vendedor)
  on conflict (chave) do nothing;
  if found then
    v_mudou := true;
  else
    update public.clientes_fichas set responsavel_id = p_vendedor, atualizado_em = now()
    where chave = p_chave and responsavel_id is null;
    v_mudou := found;
  end if;
  if v_mudou then
    insert into public.clientes_fichas_alteracoes (chave, por, mudou)
    values (p_chave, null, jsonb_build_object('responsavel_id', p_vendedor, 'pelo_painel', true));
  end if;
end;
$$;

revoke all on function public.ficha_cuidar_se_vazio(text, uuid) from public, anon, authenticated;

create or replace function public.ficha_cuidar_pelo_pedido()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform public.ficha_cuidar_se_vazio(
    (select coalesce(t.cliente_telefone, t.cliente_email, t.cliente_codigo) from public.tray_pedidos t where t.pedido = new.pedido),
    new.vendedor);
  return null;
end;
$$;

create or replace function public.ficha_cuidar_pela_venda()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.estornada_em is null then
    perform public.ficha_cuidar_se_vazio(new.cliente_telefone, new.vendedor_id);
  end if;
  return null;
end;
$$;

create or replace function public.ficha_cuidar_pelo_contato()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.resultado in ('falei', 'vendeu') then
    perform public.ficha_cuidar_se_vazio(new.chave, new.vendedor);
  end if;
  return null;
end;
$$;

revoke all on function public.ficha_cuidar_pelo_pedido() from public, anon, authenticated;
revoke all on function public.ficha_cuidar_pela_venda() from public, anon, authenticated;
revoke all on function public.ficha_cuidar_pelo_contato() from public, anon, authenticated;

create trigger pedidos_vendedor_cuida after insert on public.pedidos_vendedor
  for each row execute function public.ficha_cuidar_pelo_pedido();
create trigger vendas_avulsas_cuida after insert on public.vendas_avulsas
  for each row execute function public.ficha_cuidar_pela_venda();
create trigger prospeccao_contatos_cuida after insert on public.prospeccao_contatos
  for each row execute function public.ficha_cuidar_pelo_contato();

-- O que já existe: a marcação mais recente de cada cliente, de pedido ou de venda por fora.
select count(*) from (
  select public.ficha_cuidar_se_vazio(x.chave, x.vendedor)
  from (
    select distinct on (y.chave) y.chave, y.vendedor
    from (
      select coalesce(t.cliente_telefone, t.cliente_email, t.cliente_codigo) as chave, pv.vendedor, pv.em
      from public.pedidos_vendedor pv join public.tray_pedidos t on t.pedido = pv.pedido
      union all
      select v.cliente_telefone, v.vendedor_id, v.feita_em
      from public.vendas_avulsas v where v.estornada_em is null and v.cliente_telefone is not null
    ) y
    where y.chave is not null
    order by y.chave, y.em desc
  ) x
) z;
