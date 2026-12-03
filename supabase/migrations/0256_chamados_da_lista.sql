-- 0256: a aba "Chamei" da lista do dia (cartão 139).
--
-- Pedido do Thiago (vendedor): todo cliente em que ele tocou em "Chamar no
-- WhatsApp" aparece numa aba própria, para depois marcar como foi (sem
-- resposta, sem interesse, falei, vendeu). Medido antes: 6 clientes chamados
-- e 1 resultado registrado em 7 dias. O vendedor chama, sai para o WhatsApp,
-- e o registro se perde.
--
-- A reserva da 0245 vira o CHAMADO:
--  1. Ela guarda a fotografia do item (`item`: fonte, tipo, data, nome,
--     telefone, título, motivo e a frase), para a aba mostrar o cliente mesmo
--     depois de ele sair da conta da lista, e `primeira_em`, quando a pessoa
--     chamou pela primeira vez.
--  2. Ela segura o cliente até o resultado ser registrado, no máximo 3 dias
--     desde o último toque (era 30 minutos). Quem já mandou mensagem está
--     esperando a resposta: outro vendedor chamando no meio é contato em
--     dobro. São os mesmos 3 dias da espera do "sem resposta"
--     (`PRAZO_DO_CHAMADO_DIAS` em `src/lib/clientes/prospeccao.ts`).
--  3. O chamado fica na aba de quem chamou por até 14 dias, mesmo depois de
--     soltar o cliente para o time (`CHAMADO_NA_ABA_DIAS`). Registrar o
--     resultado (`prospeccao_registrar`, que já apaga a reserva) tira da aba.
--     "Não chamei" (`prospeccao_soltar`) devolve o cliente para a lista.

alter table public.prospeccao_reservas
  add column primeira_em timestamptz,
  add column item jsonb;
update public.prospeccao_reservas set primeira_em = em where primeira_em is null;
alter table public.prospeccao_reservas
  alter column primeira_em set not null,
  alter column primeira_em set default now();
create index prospeccao_reservas_vendedor on public.prospeccao_reservas (vendedor, em desc);

-- A assinatura muda (o item vem junto), então a antiga sai: as duas juntas
-- deixariam a chamada com um argumento ambígua.
drop function if exists public.prospeccao_reservar(text);

create or replace function public.prospeccao_reservar(p_ref text, p_item jsonb default null)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_eu uuid := (select auth.uid());
  v_chave text;
  v_outro uuid;
  v_em timestamptz;
  v_item jsonb;
begin
  if v_eu is null or not coalesce(public.tem_acesso('lancar_venda'), false) then
    return jsonb_build_object('ok', false, 'motivo', 'sem_acesso');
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
  select r.vendedor, r.em into v_outro, v_em
    from public.prospeccao_reservas r
   where r.chave = v_chave and r.vendedor <> v_eu and r.em > now() - interval '3 days';
  if found then
    return jsonb_build_object('ok', false, 'motivo', 'reservado', 'por', public.chat_nome(v_outro), 'em', v_em);
  end if;

  -- A fotografia do item é só o que a tela mostrou à própria pessoa: cada
  -- campo com tamanho limitado, e o resultado continua conferido por
  -- `prospeccao_registrar` na hora de registrar.
  if jsonb_typeof(p_item) = 'object'
     and p_item->>'fonte' in ('oportunidade', 'escada', 'prata_para_ouro', 'contato_sem_compra', 'kommo_perdido') then
    v_item := jsonb_strip_nulls(jsonb_build_object(
      'fonte', p_item->>'fonte',
      'tipo', left(p_item->>'tipo', 40),
      'ocorrencia', case when p_item->>'ocorrencia' ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' then p_item->>'ocorrencia' end,
      'cliente', left(nullif(btrim(p_item->>'cliente'), ''), 160),
      'telefone', case when p_item->>'telefone' ~ '^55[0-9]{10,11}$' then p_item->>'telefone' end,
      'titulo', left(nullif(btrim(p_item->>'titulo'), ''), 120),
      'motivo', left(nullif(btrim(p_item->>'motivo'), ''), 600),
      'frase', left(nullif(btrim(p_item->>'frase'), ''), 1000)
    ));
  end if;

  insert into public.prospeccao_reservas as r (chave, ref, vendedor, em, primeira_em, item)
  values (v_chave, left(p_ref, 60), v_eu, now(), now(), v_item)
  on conflict (chave) do update set
    ref = excluded.ref,
    item = coalesce(excluded.item, r.item),
    primeira_em = case when r.vendedor = excluded.vendedor then r.primeira_em else now() end,
    vendedor = excluded.vendedor,
    em = excluded.em;

  -- O que passou de 14 dias sem resultado sai (a aba não guarda mais que isso).
  delete from public.prospeccao_reservas where em < now() - interval '14 days';
  return jsonb_build_object('ok', true);
end;
$function$;
revoke all on function public.prospeccao_reservar(text, jsonb) from public, anon;
grant execute on function public.prospeccao_reservar(text, jsonb) to authenticated;

-- Os chamados que ainda contam para a lista: os da própria pessoa (até 14
-- dias, eles estão na aba dela) e os dos outros com menos de 3 dias. `dia` é
-- o dia de São Paulo do primeiro toque, para a lista contar o chamado de hoje
-- como feito.
create or replace function public.prospeccao_reservas_ativas()
returns jsonb
language sql
stable
security definer
set search_path to ''
as $function$
  select case when coalesce(public.tem_acesso('lancar_venda'), false) then coalesce((
    select jsonb_agg(jsonb_build_object(
             'chave', r.chave, 'vendedor', r.vendedor, 'em', r.em,
             'dia', (r.primeira_em at time zone 'America/Sao_Paulo')::date) order by r.em desc)
      from public.prospeccao_reservas r
     where r.em > now() - interval '14 days'
       and (r.vendedor = (select auth.uid()) or r.em > now() - interval '3 days')
  ), '[]'::jsonb) end;
$function$;
revoke all on function public.prospeccao_reservas_ativas() from public, anon;
grant execute on function public.prospeccao_reservas_ativas() to authenticated;

-- A aba "Chamei": os chamados da própria pessoa, sem resultado, dos últimos 14 dias.
create or replace function public.prospeccao_meus_chamados()
returns jsonb
language sql
stable
security definer
set search_path to ''
as $function$
  select case when coalesce(public.tem_acesso('lancar_venda'), false) then coalesce((
    select jsonb_agg(jsonb_build_object(
             'chave', r.chave, 'ref', r.ref, 'em', r.em, 'primeira_em', r.primeira_em, 'item', r.item)
             order by r.primeira_em)
      from public.prospeccao_reservas r
     where r.vendedor = (select auth.uid())
       and r.em > now() - interval '14 days'
  ), '[]'::jsonb) end;
$function$;
revoke all on function public.prospeccao_meus_chamados() from public, anon;
grant execute on function public.prospeccao_meus_chamados() to authenticated;

-- "Não chamei": devolve o cliente para a lista do time. Só o próprio chamado.
create or replace function public.prospeccao_soltar(p_chave text)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_eu uuid := (select auth.uid());
begin
  if v_eu is null or not coalesce(public.tem_acesso('lancar_venda'), false) then
    return jsonb_build_object('ok', false, 'motivo', 'sem_acesso');
  end if;
  delete from public.prospeccao_reservas where chave = p_chave and vendedor = v_eu;
  if not found then
    return jsonb_build_object('ok', false, 'motivo', 'nao_encontrado');
  end if;
  return jsonb_build_object('ok', true);
end;
$function$;
revoke all on function public.prospeccao_soltar(text) from public, anon;
grant execute on function public.prospeccao_soltar(text) to authenticated;
