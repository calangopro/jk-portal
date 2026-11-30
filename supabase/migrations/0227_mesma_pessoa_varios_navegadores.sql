-- 0227: os navegadores da mesma pessoa na origem do pedido (cartão 119).
--
-- O clique no anúncio acontece no navegador do Instagram; a compra, muitas
-- vezes, no Safari ou pela busca do Google. Para o coletor são dois visitantes
-- (dois cookies), e a venda saía como "Google" ou "acesso direto". O Meta acha
-- a pessoa pela conta; aqui, a pessoa é o telefone ou o e-mail de um pedido ou
-- de um cadastro (grupo, bio, pop-up).
--
-- `origem_identidades` liga visitante a uma chave (o telefone ou o e-mail, em
-- md5, nunca em texto), a partir de:
--   - pedidos: a sessão da Tray do pedido (`origem_sessoes`) e o telefone e o
--     e-mail do cliente;
--   - cadastros: o visitante gravado no cadastro (`leads.visitante`, que a 0226
--     do cartão 108 criou e a rota /api/leads preenche) ou, nos antigos, o
--     clique do anúncio (fbclid ou gclid) casado com o clique anotado pelo coletor.
--
-- `origem_das_chegadas` passa a olhar também os OUTROS visitantes da mesma
-- pessoa, mas só para clique em ANÚNCIO nos sete dias antes do pedido. Chave
-- que liga mais de seis visitantes é ignorada. Medido de 13 a 29/11: 6 de 132
-- pedidos pagos tinham outro navegador da mesma pessoa, 3 com clique em anúncio.

-- A coluna e o índice vêm da 0226 (cartão 108); repetidos aqui só para esta migration não depender da ordem.
alter table public.leads add column if not exists visitante uuid;
create index if not exists leads_visitante_idx on public.leads (visitante) where visitante is not null;
create index if not exists origem_toques_clique_id_idx on public.origem_toques (clique_id) where clique_id is not null;

create or replace view public.origem_identidades as
  with tel as (
    select o.visitante, right(regexp_replace(coalesce(t.cliente_telefone, ''), '\D', '', 'g'), 11) as t, lower(btrim(coalesce(t.cliente_email, ''))) as e
    from public.tray_pedidos t
    join public.origem_sessoes o on o.sessao = t.sessao
    where t.sessao is not null
    union all
    select l.visitante, right(regexp_replace(coalesce(l.whatsapp, ''), '\D', '', 'g'), 11), lower(btrim(coalesce(l.email, '')))
    from public.leads l
    where l.visitante is not null
    union all
    select o.visitante, right(regexp_replace(coalesce(l.whatsapp, ''), '\D', '', 'g'), 11), lower(btrim(coalesce(l.email, '')))
    from public.leads l
    join public.origem_toques o on o.clique_id = coalesce(l.fbclid, l.gclid)
    where l.visitante is null and coalesce(l.fbclid, l.gclid) is not null
  )
  select distinct visitante, 'tel:' || md5(t) as chave from tel where length(t) >= 10
  union
  select distinct visitante, 'email:' || md5(e) from tel where e like '%_@_%.__%';

comment on view public.origem_identidades is
  'Visitante do coletor ligado a uma pessoa (md5 do telefone ou do e-mail), pelos pedidos e pelos cadastros. Só funções do banco leem (0227).';
revoke all on public.origem_identidades from anon, authenticated;

CREATE OR REPLACE FUNCTION public.origem_das_chegadas(p_ref bigint[], p_visitante uuid[], p_em timestamp with time zone[])
 RETURNS TABLE(ref bigint, canal text, source text, medium text, campaign text, content text, term text, clique text, entrada text, aparelho text, chegou_em timestamp with time zone, chegadas integer, plataforma text, campanha_id text, conjunto_id text, anuncio_id text, campanha_nome text, conjunto_nome text, anuncio_nome text, campanha_por text, conjunto_por text, anuncio_por text)
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
  with ped as (
    select m.ref, m.visitante, m.em as feito_em
    from unnest(p_ref, p_visitante, p_em) as m(ref, visitante, em)
  ),
  -- Cada nome que cada item já teve. Primeiro junta (poucas centenas de linhas), depois normaliza.
  catalogo as materialized (
    select d.plataforma, d.nivel, d.item_id, d.campanha_id, d.conjunto_id, d.nome, d.visto_em, public.so_letras(d.nome) as chave
    from (
      select a.plataforma, a.nivel, a.item_id, a.campanha_id, a.conjunto_id, a.nome, max(a.dia) as visto_em
      from public.anuncios_itens a
      group by a.plataforma, a.nivel, a.item_id, a.campanha_id, a.conjunto_id, a.nome
    ) d
  ),
  -- Cartão 119: os outros navegadores da mesma pessoa. A pessoa é o telefone ou
  -- o e-mail de um pedido ou de um cadastro; chave ligada a mais de seis
  -- visitantes é ignorada (telefone da loja, de vendedor, digitado errado).
  ident as materialized (
    select i.visitante, i.chave from public.origem_identidades i
  ),
  chave_ok as materialized (
    select i.chave from ident i group by i.chave having count(distinct i.visitante) between 2 and 6
  ),
  ligados as materialized (
    select ped.ref, array_agg(distinct i2.visitante) as outros
    from ped
    join ident i1 on i1.visitante = ped.visitante
    join chave_ok k on k.chave = i1.chave
    join ident i2 on i2.chave = i1.chave and i2.visitante <> ped.visitante
    group by ped.ref
  ),
  nomes as materialized (
    select distinct on (k.nivel, k.item_id) k.nivel, k.item_id, k.nome
    from catalogo k
    order by k.nivel, k.item_id, k.visto_em desc
  ),
  com_toque as (
    select
      ped.*,
      u.canal as canal_do_toque, u.ids, u.source, u.medium, u.campaign, u.content, u.term, u.clique, u.entrada, u.aparelho,
      coalesce(u.em, v.ultima) as chegou_em,
      coalesce(v.n, 0) as chegadas
    from ped
    left join ligados lg on lg.ref = ped.ref
    left join lateral (
      select t.canal, t.ids, t.source, t.medium, t.campaign, t.content, t.term, t.clique, t.entrada, t.aparelho, t.em
      from public.origem_toques t
      where (
          (t.visitante = ped.visitante
            and t.em between ped.feito_em - interval '30 days' and ped.feito_em + interval '15 minutes')
          -- De OUTRO navegador da mesma pessoa só entra clique em anúncio dos sete dias antes (cartão 119):
          -- é o caso do clique no navegador do Instagram e da compra no Safari. Chegada orgânica de lá não muda nada.
          or (lg.outros is not null and t.visitante = any (lg.outros)
            and t.em between ped.feito_em - interval '7 days' and ped.feito_em
            and (
              lower(btrim(coalesce(t.medium, ''))) ~ '^(paid|paga?|cpc|cpm|cpv|ppc|ads?|anuncios?|display|pmax|shopping)([_-].*)?$'
              or lower(coalesce(t.clique, '')) in ('gclid', 'gbraid', 'wbraid')
              or (cardinality(t.ids) > 0 and exists (select 1 from catalogo k where k.item_id = any (t.ids)))
            ))
        )
        and t.canal <> 'direto'
      order by
        -- O clique em ANÚNCIO dos últimos sete dias vem na frente de qualquer chegada orgânica posterior.
        -- É a mesma regra de `ehAnuncio`, em `src/lib/origem/pedidos.ts`: mudou uma, muda a outra.
        (t.em >= ped.feito_em - interval '7 days' and (
          lower(btrim(coalesce(t.medium, ''))) ~ '^(paid|paga?|cpc|cpm|cpv|ppc|ads?|anuncios?|display|pmax|shopping)([_-].*)?$'
          or lower(coalesce(t.clique, '')) in ('gclid', 'gbraid', 'wbraid')
          or (cardinality(t.ids) > 0 and exists (select 1 from catalogo k where k.item_id = any (t.ids)))
        )) desc,
        t.em desc
      limit 1
    ) u on true
    left join lateral (
      select count(*)::int as n, max(t.em) as ultima
      from public.origem_toques t
      where t.visitante = ped.visitante
        and t.em between ped.feito_em - interval '30 days' and ped.feito_em + interval '15 minutes'
    ) v on true
  ),
  casado as (
    select
      c.*,
      coalesce(pn.plataforma, cn.plataforma) as plataforma,
      camp.id as campanha_id,
      conj.id as conjunto_id,
      anun.id as anuncio_id,
      case when pn.item_id is not null then 'numero' when cn.item_id is not null then 'nome' end as campanha_por,
      case
        when conj.id is null then null
        when pn.nivel in ('conjunto', 'anuncio') then 'numero'
        when sn.n = 1 then 'nome'
        when su.n = 1 then 'unico'
        else 'anuncio'
      end as conjunto_por,
      case
        when anun.id is null then null
        when pn.nivel = 'anuncio' then 'numero'
        when an.n = 1 then 'nome'
        else 'unico'
      end as anuncio_por
    from com_toque c
    -- 1. Pelo número: o item mais específico que algum número da UTM aponta.
    left join lateral (
      select k.plataforma, k.nivel, k.item_id, k.campanha_id, k.conjunto_id
      from catalogo k
      where cardinality(c.ids) > 0 and k.item_id = any (c.ids)
      order by case k.nivel when 'anuncio' then 1 when 'conjunto' then 2 else 3 end, k.visto_em desc
      limit 1
    ) pn on true
    -- 2. A campanha pelo nome, só quando nenhum número apontou nada.
    left join lateral (
      select k.plataforma, k.item_id
      from catalogo k
      where pn.item_id is null and c.campaign is not null and k.nivel = 'campanha' and k.chave <> ''
        and k.chave = public.so_letras(c.campaign)
        and k.plataforma = case c.canal_do_toque when 'meta' then 'meta' when 'google_ads' then 'google' else k.plataforma end
      order by k.visto_em desc
      limit 1
    ) cn on true
    cross join lateral (
      select coalesce(case pn.nivel when 'campanha' then pn.item_id else pn.campanha_id end, cn.item_id) as id
    ) camp
    -- 3. O conjunto pelo nome, dentro da campanha.
    left join lateral (
      select min(k.item_id) as item_id, count(distinct k.item_id) as n
      from catalogo k
      where camp.id is not null and c.term is not null and k.nivel = 'conjunto' and k.campanha_id = camp.id and k.chave <> ''
        and (k.chave = public.so_letras(c.term)
             or (char_length(c.term) >= 190 and k.chave like public.so_letras(c.term) || '%'))
    ) sn on true
    -- 5a. Campanha com um conjunto só.
    left join lateral (
      select min(k.item_id) as item_id, count(distinct k.item_id) as n
      from catalogo k
      where camp.id is not null and k.nivel = 'conjunto' and k.campanha_id = camp.id
    ) su on true
    cross join lateral (
      select coalesce(
        case pn.nivel when 'conjunto' then pn.item_id when 'anuncio' then pn.conjunto_id end,
        case when sn.n = 1 then sn.item_id end,
        case when su.n = 1 then su.item_id end
      ) as id
    ) conj0
    -- 4. O anúncio pelo nome, dentro da campanha e, se já se sabe, do conjunto.
    left join lateral (
      select min(k.item_id) as item_id, min(k.conjunto_id) as conjunto_id, count(distinct k.item_id) as n
      from catalogo k
      where camp.id is not null and c.content is not null and k.nivel = 'anuncio' and k.campanha_id = camp.id and k.chave <> ''
        and (conj0.id is null or k.conjunto_id = conj0.id)
        and (k.chave = public.so_letras(c.content)
             or (char_length(c.content) >= 190 and k.chave like public.so_letras(c.content) || '%'))
    ) an on true
    -- 5b. Conjunto com um anúncio só.
    left join lateral (
      select min(k.item_id) as item_id, count(distinct k.item_id) as n
      from catalogo k
      where conj0.id is not null and k.nivel = 'anuncio' and k.conjunto_id = conj0.id
    ) au on true
    cross join lateral (
      select coalesce(
        case when pn.nivel = 'anuncio' then pn.item_id end,
        case when an.n = 1 then an.item_id end,
        case when au.n = 1 then au.item_id end
      ) as id
    ) anun
    cross join lateral (
      select coalesce(conj0.id, case when an.n = 1 then an.conjunto_id end) as id
    ) conj
  )
  select
    m.ref,
    case when m.canal_do_toque is not null then m.canal_do_toque when m.chegadas > 0 then 'direto' end as canal,
    m.source, m.medium, m.campaign, m.content, m.term,
    m.clique, m.entrada, m.aparelho, m.chegou_em, m.chegadas,
    m.plataforma, m.campanha_id, m.conjunto_id, m.anuncio_id,
    (select n.nome from nomes n where n.nivel = 'campanha' and n.item_id = m.campanha_id) as campanha_nome,
    (select n.nome from nomes n where n.nivel = 'conjunto' and n.item_id = m.conjunto_id) as conjunto_nome,
    (select n.nome from nomes n where n.nivel = 'anuncio' and n.item_id = m.anuncio_id) as anuncio_nome,
    m.campanha_por, m.conjunto_por, m.anuncio_por
  from casado m;
$function$;


-- Na gaveta: o clique em anúncio que veio de OUTRO navegador da mesma pessoa, nos sete dias antes do pedido.
create or replace function public.chegadas_da_pessoa(p_numero bigint)
 returns jsonb
 language sql
 stable
 security definer
 set search_path to ''
as $function$
  with pode as (
    select coalesce((select public.tem_acesso('vendas')), false)
        or coalesce((select public.tem_acesso('trafego')), false)
        or coalesce((select public.tem_acesso('lancar_venda')), false)
        or coalesce((select public.tem_acesso('recuperacao')), false)
        or coalesce((select public.tem_acesso('suporte')), false) as sim
  ),
  p as (
    select t.pedido, t.feito_em, os.visitante
    from public.tray_pedidos t
    join public.origem_sessoes os on os.sessao = t.sessao, pode
    where pode.sim and t.pedido = p_numero
  ),
  ident as materialized (select i.visitante, i.chave from public.origem_identidades i),
  chave_ok as (select i.chave from ident i group by i.chave having count(distinct i.visitante) between 2 and 6),
  outros as (
    select distinct i2.visitante
    from p
    join ident i1 on i1.visitante = p.visitante
    join chave_ok k on k.chave = i1.chave
    join ident i2 on i2.chave = i1.chave and i2.visitante <> p.visitante
  )
  select coalesce(jsonb_agg(jsonb_build_object(
    'em', t.em, 'canal', t.canal, 'source', t.source, 'medium', t.medium, 'campaign', t.campaign, 'content', t.content,
    'clique', t.clique, 'entrada', t.entrada, 'aparelho', t.aparelho
  ) order by t.em desc), '[]'::jsonb)
  from p
  join public.origem_toques t on t.visitante in (select visitante from outros)
  where t.em between p.feito_em - interval '7 days' and p.feito_em
    and (
      lower(btrim(coalesce(t.medium, ''))) ~ '^(paid|paga?|cpc|cpm|cpv|ppc|ads?|anuncios?|display|pmax|shopping)([_-].*)?$'
      or lower(coalesce(t.clique, '')) in ('gclid', 'gbraid', 'wbraid')
      or cardinality(t.ids) > 0
    );
$function$;

revoke all on function public.chegadas_da_pessoa(bigint) from public, anon;
grant execute on function public.chegadas_da_pessoa(bigint) to authenticated;
