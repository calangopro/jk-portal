-- Fila da fábrica por período (cartão 123).
--
-- A tela da fila ganhou Hoje, Ontem e Personalizado ao lado de 15, 30 e 60
-- dias. A função antiga só aceitava "os últimos N dias"; a nova recebe as duas
-- pontas (dia de São Paulo, inclusive) e vale pelo dia do pedido pago, da venda
-- por fora ou da OS aberta à mão, como antes.
--
-- A regra de quem fica fora do período não mudou: o que a fábrica já pegou
-- (nem na entrada, nem nas etapas finais) continua na fila, e o que está numa
-- etapa final só aparece se for do período.
--
-- `fila_da_fabrica(p_dias)` continua existindo, com a mesma resposta, e agora
-- só chama a nova com (hoje - N + 1, hoje): o quadro, Na fábrica, o resumo, a
-- Visão geral e a tela Hoje seguem chamando por dias, sem mudar nada.
--
-- O corpo é o da 0195, trocando só a janela. A área continua conferida por
-- dentro em `coalesce(..., false)`.

create or replace function public.fila_da_fabrica_entre(p_de date, p_ate date)
returns jsonb
language sql
stable
security definer
set search_path to ''
as $$
  with pode as (select coalesce(public.tem_acesso('fabrica') or public.tem_acesso('lancar_venda') or public.tem_acesso('vendas'), false) as sim),
  -- O período, as duas pontas inclusive (cartão 123). Pontas trocadas se acertam; mais de 366 dias encurta o começo.
  pontas as (select least(coalesce(p_de, p_ate), coalesce(p_ate, p_de)) as de, greatest(coalesce(p_de, p_ate), coalesce(p_ate, p_de)) as ate),
  dias as (select greatest(de, ate - 365) as de, ate, (ate - greatest(de, ate - 365) + 1) as n from pontas),
  finais as (select e.chave from public.fabrica_etapas e where e.papel = 'final'),
  -- Fora da janela, só fica o que a fábrica já pegou: nem na entrada, nem fora.
  pegou as (select chave from finais union all select 'a_produzir'),
  da_loja as (
    select
      p.pedido::text as ref, 'loja'::text as origem, p.pedido, p.dia, p.feito_em, p.status as status_da_loja,
      p.cliente_nome as cliente, p.cidade, p.uf, p.frete_tipo as entrega, null::text as endereco, null::text as vendedor,
      p.envio_codigo, p.itens,
      f.id as fid, null::bigint as pedido_origem, f.os, f.tipo, f.prioridade, f.prazo,
      f.etapa_em, f.rastreio, f.nota, f.atualizado_por,
      case
        when f.etapa in (select chave from finais) then f.etapa
        when upper(coalesce(p.status, '')) in ('ENVIADO', 'FINALIZADO', 'PROBLEMAS NA ENTREGA') then 'enviado'
        else coalesce(f.etapa, 'a_produzir')
      end as etapa,
      null::bigint as kommo, false as desfeito,
      null::text as relato, null::text[] as fotos, null::text as transcricao, null::text as loja, null::text as numero_papel
    from public.tray_pedidos p
    left join public.fabrica_pedidos f on f.pedido = p.pedido
    cross join dias d
    where (select sim from pode)
      and p.situacao = 'pago'
      and (p.dia between d.de and d.ate or (f.etapa is not null and f.etapa not in (select chave from pegou)))
  ),
  por_fora as (
    select
      'v' || v.id::text as ref, 'por_fora'::text as origem, null::bigint as pedido, v.dia, v.feita_em as feito_em, null::text as status_da_loja,
      v.cliente_nome as cliente, vp.cidade, vp.uf, vp.entrega, vp.endereco,
      (select nullif(split_part(coalesce(x.full_name, ''), ' ', 1), '') from public.profiles x where x.id = v.vendedor_id) as vendedor,
      null::text as envio_codigo, vp.pecas as itens,
      f.id as fid, null::bigint as pedido_origem, f.os, f.tipo, f.prioridade, f.prazo,
      f.etapa_em, f.rastreio, f.nota, f.atualizado_por,
      coalesce(f.etapa, 'a_produzir') as etapa,
      fk.negocio_id as kommo,
      (fk.venda is not null and (
        v.estornada_em is not null
        or exists (select 1 from public.kommo_vendas kv
                   where kv.venda_id = v.id and (kv.estado = 'desfeita' or kv.motivo in ('desfeito_estorno', 'desfeito_marcado')))
      )) as desfeito,
      null::text as relato, null::text[] as fotos, null::text as transcricao, null::text as loja, null::text as numero_papel
    from public.vendas_producao vp
    join public.vendas_avulsas v on v.id = vp.venda
    left join public.fabrica_pedidos f on f.venda = v.id
    left join public.fabrica_kommo fk on fk.venda = v.id
    cross join dias d
    where (select sim from pode)
      and (v.estornada_em is null
           or (fk.venda is not null and f.etapa is not null and f.etapa not in (select chave from pegou)))
      and (v.dia between d.de and d.ate or (f.etapa is not null and f.etapa not in (select chave from pegou)))
  ),
  avulsos as (
    select
      'a' || a.id::text as ref, 'avulso'::text as origem, null::bigint as pedido,
      ((a.criado_em at time zone 'America/Sao_Paulo')::date) as dia, a.criado_em as feito_em, null::text as status_da_loja,
      a.cliente_nome as cliente, a.cidade, a.uf, a.entrega, a.endereco,
      (select nullif(split_part(coalesce(x.full_name, ''), ' ', 1), '') from public.profiles x where x.id = a.criado_por) as vendedor,
      null::text as envio_codigo, a.pecas as itens,
      f.id as fid, a.pedido_origem, f.os, f.tipo, f.prioridade, f.prazo,
      f.etapa_em, f.rastreio, f.nota, f.atualizado_por,
      f.etapa,
      null::bigint as kommo, false as desfeito,
      a.relato, a.fotos, a.transcricao, a.loja, a.numero_papel
    from public.fabrica_avulsos a
    join public.fabrica_pedidos f on f.avulso = a.id
    cross join dias d
    where (select sim from pode)
      and (((a.criado_em at time zone 'America/Sao_Paulo')::date) between d.de and d.ate or f.etapa not in (select chave from pegou))
      -- Loja física (0195): quem está ligado a uma loja vê as OS dela; fábrica e diretoria veem todas.
      and (coalesce(public.tem_acesso('fabrica') or public.is_admin(), false) or public.minha_loja() is null or a.loja is null or a.loja = public.minha_loja())
  ),
  janela as (select * from da_loja union all select * from por_fora union all select * from avulsos),
  -- O que entrou só por ter linha antiga e já saiu não precisa aparecer.
  visiveis as (
    select j.* from janela j cross join dias d
    where j.etapa not in (select chave from finais) or j.dia between d.de and d.ate
  ),
  pronto as (
    select
      v.*,
      (select coalesce(jsonb_agg(jsonb_build_object(
          'nome', i->>'nome',
          'quantidade', i->>'quantidade',
          'referencia', i->>'referencia',
          'info', i->>'info',
          'produto', i->>'produto_tray_id',
          'foto', (select pr.main_image_url from public.products pr where pr.tray_id = i->>'produto_tray_id')
        )), '[]'::jsonb)
       from jsonb_array_elements(case when jsonb_typeof(v.itens) = 'array' then v.itens else '[]'::jsonb end) i) as pecas,
      (select pr.full_name from public.profiles pr where pr.id = v.atualizado_por) as movido_por,
      (select coalesce(jsonb_agg(jsonb_build_object(
          'id', al.id, 'texto', al.texto, 'em', al.pedido_em,
          'por', (select split_part(coalesce(x.full_name, ''), ' ', 1) from public.profiles x where x.id = al.pedido_por),
          'ciente_em', al.ciente_em,
          'ciente_por', (select split_part(coalesce(x.full_name, ''), ' ', 1) from public.profiles x where x.id = al.ciente_por)
        ) order by al.pedido_em), '[]'::jsonb)
       from public.fabrica_alteracoes al where al.fabrica_id = v.fid) as alteracoes
    from visiveis v
  )
  select jsonb_build_object(
    'dias', (select n from dias),
    'de', (select de from dias),
    'ate', (select ate from dias),
    'pode_mover', coalesce(public.tem_acesso('fabrica'), false),
    'etapas', case when (select sim from pode) then (
      select coalesce(jsonb_agg(jsonb_build_object(
        'chave', e.chave, 'nome', e.nome, 'frase', e.frase, 'cor', e.cor, 'ativa', e.ativa, 'papel', e.papel
      ) order by e.ordem), '[]'::jsonb) from public.fabrica_etapas e) else '[]'::jsonb end,
    'pedidos', coalesce((
      select jsonb_agg(jsonb_build_object(
        'ref', ref,
        'origem', origem,
        'pedido', pedido,
        'pedido_origem', pedido_origem,
        'os', os,
        'tipo', coalesce(tipo, 'venda_nova'),
        'prioridade', coalesce(prioridade, 'normal'),
        'prazo', prazo,
        'dia', dia,
        'feito_em', feito_em,
        'status_da_loja', status_da_loja,
        'etapa', etapa,
        'etapa_em', etapa_em,
        'movido_por', movido_por,
        'cliente', cliente,
        'cidade', cidade,
        'uf', uf,
        'entrega', entrega,
        'endereco', endereco,
        'vendedor', vendedor,
        'rastreio', coalesce(nullif(rastreio, ''), nullif(envio_codigo, '')),
        'nota', nota,
        'pecas', pecas,
        'kommo', kommo,
        'desfeito_na_kommo', desfeito,
        'alteracoes', alteracoes,
        'relato', relato,
        'fotos', coalesce(to_jsonb(fotos), '[]'::jsonb),
        'transcricao', transcricao,
        'loja', loja,
        'numero_papel', numero_papel
      ) order by feito_em)
      from pronto
    ), '[]'::jsonb)
  )
$$;

create or replace function public.fila_da_fabrica(p_dias integer default 15)
returns jsonb
language sql
stable
security definer
set search_path to ''
as $$
  select public.fila_da_fabrica_entre(
    (now() at time zone 'America/Sao_Paulo')::date - (greatest(least(p_dias, 120), 1) - 1),
    (now() at time zone 'America/Sao_Paulo')::date
  )
$$;

revoke all on function public.fila_da_fabrica_entre(date, date) from public, anon;
revoke all on function public.fila_da_fabrica(integer) from public, anon;
grant execute on function public.fila_da_fabrica_entre(date, date) to authenticated;
grant execute on function public.fila_da_fabrica(integer) to authenticated;
