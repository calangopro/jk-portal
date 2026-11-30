-- 0226: contatos do pop-up e da bio com o visitante do coletor e a cadência de três toques (cartão 108).
--
-- (1) O contato passa a guardar o visitante do coletor de origem (`leads.visitante`,
--     lido do cookie `jk_v` em /api/leads). É o que deixa a lista do dia dizer o
--     que a pessoa olhou: as páginas de produto em que ela chegou.
-- (2) A lista do dia trata o contato sem compra em CADÊNCIA: três toques, no dia
--     1, no dia 7 e no dia 21, divididos entre os vendedores como antes. Os prazos
--     vêm de `JANELAS` (prospeccao.ts), como os outros.
-- Medido em 29/11: 377 contatos desde outubro, 22 compraram.

alter table public.leads add column if not exists visitante uuid;
create index if not exists leads_visitante_idx on public.leads (visitante) where visitante is not null;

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
  -- Cartão 108: a cadência do contato sem compra, em dias desde o contato (D+1, D+7, D+21).
  v_t1 integer := coalesce((p_janelas->>'contato_de')::integer, 1);
  v_t2 integer := coalesce((p_janelas->>'toque_2')::integer, 7);
  v_t3 integer := coalesce((p_janelas->>'toque_3')::integer, 21);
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
  -- Todos da escada, sem o teto: é o que tira essas pessoas da base de prata.
  escada_toda as (
    select pc.chave, pc.namoro as dia from por_cliente pc
    where pc.namoro between p_hoje - coalesce((p_janelas->>'escada_ate')::integer, 540) and p_hoje - coalesce((p_janelas->>'escada_de')::integer, 180)
      and not coalesce(pc.adiante, false)
  ),
  escada as (
    select e.chave, e.dia from escada_toda e
    where not exists (select 1 from fora f where f.chave = e.chave)
    order by e.dia
    limit v_limite
  ),
  prata as (
    select pc.chave, pc.prata as dia from por_cliente pc
    where pc.prata between p_hoje - coalesce((p_janelas->>'prata_ate')::integer, 365) and p_hoje - coalesce((p_janelas->>'prata_de')::integer, 180)
      and not coalesce(pc.ouro, false)
      and not exists (select 1 from escada_toda e where e.chave = pc.chave)
      and not exists (select 1 from fora f where f.chave = pc.chave)
    order by pc.gasto desc nulls last
    limit v_limite
  ),
  -- O contato mais recente de cada número, sem compra paga depois dele, em CADÊNCIA (cartão 108):
  -- três toques, no dia 1, no dia 7 e no dia 21 desde o contato. O toque seguinte espera também o
  -- mesmo intervalo desde o anterior, para o contato antigo não receber os três de uma vez. A espera
  -- geral (falei, sem resposta) não vale aqui: a cadência é a espera. Para no "vendeu", no "não
  -- quer contato" e no "número errado".
  contatos as (
    select * from (
      select l.*,
             (select count(*) from public.prospeccao_contatos c
               where c.chave = l.whatsapp and c.fonte = 'contato_sem_compra' and c.desfeito_em is null and c.em >= l.criado_em) as toques,
             (select max(c.em) from public.prospeccao_contatos c
               where c.chave = l.whatsapp and c.fonte = 'contato_sem_compra' and c.desfeito_em is null and c.em >= l.criado_em) as ultimo_toque,
             extract(epoch from now() - l.criado_em) / 86400 as dias
      from (
        select distinct on (l.whatsapp) l.*
        from public.leads l
        where l.whatsapp ~ '^55[0-9]{10,11}$'
          and l.criado_em >= now() - make_interval(days => coalesce((p_janelas->>'contato_ate')::integer, 90))
          and l.criado_em < now() - make_interval(days => v_t1)
        order by l.whatsapp, l.criado_em desc
      ) l
    ) l
    where l.toques < 3
      and (l.toques = 0
           or (l.toques = 1 and l.dias >= v_t2 and l.ultimo_toque < now() - make_interval(days => v_t2 - v_t1))
           or (l.toques = 2 and l.dias >= v_t3 and l.ultimo_toque < now() - make_interval(days => v_t3 - v_t2)))
      and not exists (
        select 1 from public.tray_pedidos t
        where coalesce(t.cliente_telefone, t.cliente_email, t.cliente_codigo) = l.whatsapp
          and t.situacao = 'pago' and t.feito_em >= l.criado_em - interval '1 day')
      and not exists (
        select 1 from public.vendas_avulsas v
        where v.cliente_telefone = l.whatsapp and v.estornada_em is null and v.dia >= (l.criado_em at time zone 'America/Sao_Paulo')::date - 1)
      and not exists (select 1 from public.clientes_sem_contato s where s.chave = l.whatsapp and s.desfeito_em is null)
      and not exists (
        select 1 from public.prospeccao_contatos c
        where c.chave = l.whatsapp and c.desfeito_em is null and c.resultado = 'vendeu' and c.em >= l.criado_em)
      -- Quem foi chamado hoje por qualquer base não volta no mesmo dia.
      and not exists (
        select 1 from public.prospeccao_contatos c
        where c.chave = l.whatsapp and c.desfeito_em is null and (c.em at time zone 'America/Sao_Paulo')::date = p_hoje)
    order by l.toques, l.criado_em desc
    limit v_limite
  ),
  -- O que a pessoa olhou: as páginas de produto em que ela chegou, pelo visitante do coletor (cartão 108).
  olhou as (
    select l.whatsapp, jsonb_agg(jsonb_build_object('nome', x.nome, 'visitas', x.visitas) order by x.visitas desc, x.ultima desc) as lista
    from contatos l
    join lateral (
      select p.name as nome, count(*) as visitas, max(o.em) as ultima
      from public.origem_toques o
      join public.products p on p.url = 'https://www.jkaliancas.com.br' || o.entrada
      where l.visitante is not null and o.visitante = l.visitante and o.em > now() - interval '45 days'
      group by p.name
      order by count(*) desc, max(o.em) desc
      limit 3
    ) x on true
    group by l.whatsapp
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
    -- Cartão 108: só quem não quer contato ou tem número errado. A cadência olha esta lista, e não a espera geral.
    'bloqueados', coalesce((select jsonb_agg(s.chave) from public.clientes_sem_contato s where s.desfeito_em is null), '[]'::jsonb),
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
               'toque', l.toques + 1, 'olhou', (select o.lista from olhou o where o.whatsapp = l.whatsapp),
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

