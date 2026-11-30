-- 0228: conserto da 0227 (cartão 119). `origem_das_chegadas` roda com a
-- permissão de quem chama (não é security definer), e a 0227 fez ela ler a
-- view `origem_identidades`, que é fechada para o papel `authenticated`: toda
-- tela que lia a origem dos pedidos passou a receber "permission denied".
--
-- Agora quem lê a view é `visitantes_ligados`, security definer, que devolve
-- só os OUTROS visitantes ligados a cada visitante pedido (uuid com uuid),
-- nunca a chave (o md5 do telefone ou do e-mail). A regra continua a mesma:
-- chave ligada a mais de seis visitantes é ignorada.

create or replace function public.visitantes_ligados(p_visitantes uuid[])
 returns table (visitante uuid, outros uuid[])
 language sql
 stable
 security definer
 set search_path to ''
as $function$
  with ident as materialized (
    select i.visitante, i.chave from public.origem_identidades i
  ),
  chave_ok as materialized (
    select i.chave from ident i group by i.chave having count(distinct i.visitante) between 2 and 6
  )
  select i1.visitante, array_agg(distinct i2.visitante)
  from ident i1
  join chave_ok k on k.chave = i1.chave
  join ident i2 on i2.chave = i1.chave and i2.visitante <> i1.visitante
  where i1.visitante = any (p_visitantes)
  group by i1.visitante;
$function$;

revoke all on function public.visitantes_ligados(uuid[]) from public, anon;
grant execute on function public.visitantes_ligados(uuid[]) to authenticated;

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
  ligados as materialized (
    select ped.ref, l.outros
    from ped
    join public.visitantes_ligados((select array_agg(p2.visitante) from ped p2 where p2.visitante is not null)) l on l.visitante = ped.visitante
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
