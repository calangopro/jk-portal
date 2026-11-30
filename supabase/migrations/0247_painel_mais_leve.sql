-- Cartão 79: painel lento e travando.
--
-- Medido em 30/11/2026: o banco roda na máquina Nano do Supabase (454 MB de memória) com cerca de 740 MB em swap.
-- A mesma consulta da Kommo levou 1.829 ms na primeira vez e 10 ms logo depois: o tempo é a máquina trazendo do
-- disco a memória que foi para o swap, não a conta. Enquanto a máquina não sobe, o que ajuda é chamar menos o
-- banco e encostar em menos páginas. Esta migration faz três coisas.

-- 1) kommo_alertas aceita a chave de serviço. O resultado não depende de quem pergunta (a função só confere se a
--    pessoa pode ver), então o servidor do painel guarda a resposta por um minuto e serve a todos que podem ver
--    (`lib/painel/guardados.ts`), em vez de a Visão geral, a tela Hoje e o Funil calcularem de novo a cada visita.
--    Quem confere o acesso antes de servir é o código, pelo perfil (a mesma tabela `acessos_por_papel`).
--    `auth.role()` lê o papel do token, e não `current_user`, que dentro de `security definer` é o dono da função.
create or replace function public.kommo_alertas(p_atencao_min integer default 30, p_ruim_min integer default 120)
 returns jsonb
 language plpgsql
 stable security definer
 set search_path to ''
as $function$
declare
  v_atencao interval := make_interval(mins => greatest(1, coalesce(p_atencao_min, 30)));
  v_ruim interval := make_interval(mins => greatest(1, coalesce(p_ruim_min, 120)));
  v jsonb;
begin
  if not (coalesce((select auth.role()) = 'service_role', false)
          or coalesce(public.is_admin(), false)
          or coalesce(public.tem_acesso('vendas'), false)) then
    return null;
  end if;
  with abertos as (
    select n.funil_id, n.etapa_id, n.etapa_desde, n.valor,
           n.ultima_msg_cliente_em, n.ultima_msg_loja_em, x.fase
      from public.kommo_negocios n
      left join public.fases_da_kommo x on x.funil_id = n.funil_id and x.etapa_id = n.etapa_id
     where not n.apagado and n.etapa_id not in (142, 143)
  )
  select jsonb_build_object(
    'lido_em', (select ultima_leitura_em from public.kommo_estado where id = 1),
    'esperando', (
      select jsonb_build_object(
        'total', count(*),
        'atencao', count(*) filter (where etapa_desde < now() - v_atencao),
        'ruim', count(*) filter (where etapa_desde < now() - v_ruim),
        'valor', coalesce(sum(valor) filter (where etapa_desde < now() - v_atencao), 0),
        'mais_antigo_min', round((extract(epoch from now() - min(etapa_desde)) / 60)::numeric, 0))
      from abertos where fase = 'esperando_vendedor'
    ),
    'sem_resposta', (
      select jsonb_build_object(
        'total', count(*),
        'atencao', count(*) filter (where ultima_msg_cliente_em < now() - v_atencao),
        'ruim', count(*) filter (where ultima_msg_cliente_em < now() - v_ruim),
        'valor', coalesce(sum(valor) filter (where ultima_msg_cliente_em < now() - v_atencao), 0),
        'mais_antigo_min', round((extract(epoch from now() - min(ultima_msg_cliente_em)) / 60)::numeric, 0))
      from abertos
     where ultima_msg_cliente_em > coalesce(ultima_msg_loja_em, '-infinity'::timestamptz)
       and coalesce(fase, '') not in ('ganho', 'perdido', 'pos_venda')
    ),
    'etapas_sem_fase', (select count(distinct (funil_id, etapa_id)) from abertos where fase is null)
  ) into v;
  return v;
end $function$;

-- 2) Os negócios abertos são 6,5 mil de 32,6 mil. O índice parcial, com as colunas que a conta lê, deixa a leitura
--    encostar só neles, em vez de varrer a tabela inteira (2.187 páginas) a cada chamada.
create index if not exists kommo_negocios_abertos_alertas
  on public.kommo_negocios (funil_id, etapa_id)
  include (etapa_desde, valor, ultima_msg_cliente_em, ultima_msg_loja_em)
  where not apagado and etapa_id not in (142, 143);

-- 3) O histórico do relógio (cron.job_run_details) nunca era limpo: 91 mil linhas e 16 MB, com uma linha nova a cada
--    rodada (179 por hora). Fica só o que serve para conferir uma rotina: os últimos 3 dias.
delete from cron.job_run_details where end_time < now() - interval '3 days';

select cron.unschedule(jobid) from cron.job where jobname = 'limpar-historico-do-relogio';
select cron.schedule(
  'limpar-historico-do-relogio',
  '55 4 * * *',
  $$delete from cron.job_run_details where end_time < now() - interval '3 days'$$
);
