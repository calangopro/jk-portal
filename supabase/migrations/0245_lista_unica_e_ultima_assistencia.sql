-- 0245: a lista do dia é uma só para o time, e a venda é de quem deu a
-- última assistência (cartão 121).
--
-- 1. A LISTA ÚNICA. Até aqui a lista do dia era dividida por vendedor. Agora
--    qualquer vendedor atende qualquer cliente, e para dois não chamarem o
--    mesmo cliente ao mesmo tempo, quem toca em "Chamar no WhatsApp" segura o
--    cliente por 30 minutos (`prospeccao_reservas`, o mesmo número de
--    RESERVA_MINUTOS em `src/lib/clientes/prospeccao.ts`). Registrar o contato
--    solta a reserva. A reserva é só um aviso ao time: não registra contato e
--    não conta em espera nenhuma.
--
-- 2. A ÚLTIMA ASSISTÊNCIA. Regra do dono, absoluta: a venda (e a comissão) é
--    de quem vendeu, a última assistência antes da compra, nunca de quem só
--    chamou. `prospeccao_contato_antes`, que sugere o vendedor no pedido do
--    site e alimenta o placar, passa a escolher a assistência mais recente nos
--    30 dias antes da compra entre: a conversa registrada na lista do dia
--    ("falei" ou "vendeu"; "sem resposta" não é assistência) e o atendimento
--    na Kommo (a última mensagem da loja no negócio do cliente, pelo
--    responsável ligado em `kommo_mapa`). Continua sendo SUGESTÃO: quem marca o
--    vendedor do pedido é uma pessoa.

create table public.prospeccao_reservas (
  chave text primary key,
  ref text not null,
  vendedor uuid not null references auth.users (id),
  em timestamptz not null default now()
);
alter table public.prospeccao_reservas enable row level security;
revoke all on public.prospeccao_reservas from anon, authenticated;

-- Segura o cliente para quem vai chamar. Reserva de outra pessoa com menos de
-- 30 minutos não é tomada: devolve quem está chamando.
create or replace function public.prospeccao_reservar(p_ref text)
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
   where r.chave = v_chave and r.vendedor <> v_eu and r.em > now() - interval '30 minutes';
  if found then
    return jsonb_build_object('ok', false, 'motivo', 'reservado', 'por', public.chat_nome(v_outro), 'em', v_em);
  end if;
  insert into public.prospeccao_reservas (chave, ref, vendedor, em)
  values (v_chave, left(p_ref, 60), v_eu, now())
  on conflict (chave) do update set ref = excluded.ref, vendedor = excluded.vendedor, em = excluded.em;
  return jsonb_build_object('ok', true);
end;
$function$;
revoke all on function public.prospeccao_reservar(text) from public, anon;
grant execute on function public.prospeccao_reservar(text) to authenticated;

-- As reservas que ainda valem, para a lista tirar o cliente de quem não está chamando.
create or replace function public.prospeccao_reservas_ativas()
returns jsonb
language sql
stable
security definer
set search_path to ''
as $function$
  select case when coalesce(public.tem_acesso('lancar_venda'), false) then coalesce((
    select jsonb_agg(jsonb_build_object('chave', r.chave, 'vendedor', r.vendedor, 'em', r.em) order by r.em desc)
      from public.prospeccao_reservas r
     where r.em > now() - interval '30 minutes'
  ), '[]'::jsonb) end;
$function$;
revoke all on function public.prospeccao_reservas_ativas() from public, anon;
grant execute on function public.prospeccao_reservas_ativas() to authenticated;

-- A última assistência antes da compra (ver o topo). Mesma assinatura de antes:
-- `resultado` é 'falei' ou 'vendeu' (lista do dia) ou 'kommo' (atendimento na
-- Kommo), e `contato` só existe para a lista.
create or replace function public.prospeccao_contato_antes(p_chave text, p_quando timestamp with time zone)
 returns table(vendedor uuid, em timestamp with time zone, resultado text, contato bigint)
 language sql
 stable security definer
 set search_path to ''
as $function$
  select x.vendedor, x.em, x.resultado, x.contato
  from (
    select c.vendedor, c.em, c.resultado, c.id as contato
      from public.prospeccao_contatos c
     where p_chave is not null and c.chave = p_chave and c.desfeito_em is null
       and c.resultado in ('falei', 'vendeu')
       and c.fonte not in ('balcao_lead', 'balcao_data')
       and c.em <= p_quando and c.em > p_quando - interval '30 days'
    union all
    select m.profile_id, n.ultima_msg_loja_em, 'kommo', null::bigint
      from public.kommo_negocios n
      join public.kommo_contatos k on k.id = n.contato_id
      join public.kommo_mapa m on m.usuario_id = n.responsavel_id
     where p_chave is not null and k.telefone = p_chave and not n.apagado and not k.apagado
       and m.profile_id is not null
       and n.ultima_msg_loja_em is not null
       and n.ultima_msg_loja_em <= p_quando and n.ultima_msg_loja_em > p_quando - interval '30 days'
  ) x
  where coalesce(public.pedido_pode_vender(x.vendedor), false)
  order by x.em desc
  limit 1
$function$;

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

  -- Cartão 121: registrou o contato, a reserva de quem estava chamando acaba.
  delete from public.prospeccao_reservas where chave = v_chave;

  return jsonb_build_object('ok', true, 'id', v_id);
end;
$function$;
