-- 0252: Garantia com um QR só, impresso pela gráfica (cartão 128).
--
-- Até aqui cada garantia tinha o próprio QR, impresso na hora (cartão 65 e o
-- adesivo do 127). Agora todo cartão de garantia sai da gráfica com o MESMO
-- QR, que abre jkaliancas.com.br/guias/garantia. Lá o cliente digita o
-- CELULAR da compra e o NÚMERO do pedido da loja ou da OS, e o banco acha a
-- garantia dele. O código de 10 letras continua existindo por dentro.
--
-- A GARANTIA NASCE SOZINHA: quando o trabalho chega a uma etapa final da
-- fábrica (enviado, entregue), e também na primeira busca que acertar celular
-- e número, para os pedidos antigos e os que ainda não saíram. Sem celular no
-- trabalho, não nasce (ninguém conseguiria abrir).
--
-- A TRAVA: cada tentativa errada conta contra o celular E contra o número
-- digitados. Cinco erros na mesma hora em qualquer dos dois travam a busca por
-- uma hora. Quem sabe o número de um pedido (são sequenciais) ainda precisa do
-- celular de 11 dígitos da mesma pessoa, e quem sabe o celular precisa do
-- número. As tentativas ficam 2 dias e saem.
--
-- Quem acerta celular e número completos já provou mais do que os 4 últimos
-- números: a página abre a parte pessoal direto, com esses 4 números.

create table public.garantia_tentativas (
  id    bigint generated always as identity primary key,
  chave text not null check (chave ~ '^(tel|num):[0-9]{1,15}$'),
  em    timestamptz not null default now()
);
create index garantia_tentativas_chave on public.garantia_tentativas (chave, em desc);
comment on table public.garantia_tentativas is 'Buscas erradas da garantia pelo celular e número (0252). Só para a trava; somem em 2 dias.';
alter table public.garantia_tentativas enable row level security;

-- Cria (ou devolve) a garantia de uma linha da fábrica. Sem conferir acesso:
-- quem chama é a função de emitir (que confere), o gatilho e a busca pública.
-- Devolve nulo quando o trabalho não tem celular.
create or replace function public.garantia_criar(p_fabrica_id bigint)
returns text
language plpgsql
security definer
set search_path to ''
as $$
declare
  v_f      public.fabrica_pedidos;
  v_codigo text;
  v_letras text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  v_nome   text;
  v_tel    text;
  v_pecas  jsonb;
begin
  select g.codigo into v_codigo from public.garantias g where g.fabrica_id = p_fabrica_id;
  if v_codigo is not null then return v_codigo; end if;

  select * into v_f from public.fabrica_pedidos f where f.id = p_fabrica_id;
  if not found then return null; end if;
  if v_f.pedido is not null then
    select t.cliente_nome, t.cliente_telefone, t.itens into v_nome, v_tel, v_pecas from public.tray_pedidos t where t.pedido = v_f.pedido;
  elsif v_f.venda is not null then
    select v.cliente_nome, v.cliente_telefone, vp.pecas into v_nome, v_tel, v_pecas
    from public.vendas_avulsas v join public.vendas_producao vp on vp.venda = v.id where v.id = v_f.venda;
  else
    select a.cliente_nome, a.cliente_telefone, a.pecas into v_nome, v_tel, v_pecas from public.fabrica_avulsos a where a.id = v_f.avulso;
  end if;
  if coalesce(v_tel, '') !~ '^55[0-9]{10,11}$' then
    return null;
  end if;

  -- O sorteio usa gen_random_bytes (pgcrypto), próprio para segredo; a 0194 usava random().
  loop
    v_codigo := (select string_agg(substr(v_letras, 1 + (get_byte(b, i) % 32), 1), '')
                 from (select extensions.gen_random_bytes(10) as b) x, generate_series(0, 9) i);
    exit when not exists (select 1 from public.garantias g where g.codigo = v_codigo);
  end loop;

  insert into public.garantias (codigo, fabrica_id, os, pedido, cliente_nome, cliente_telefone, pecas, emitida_por)
  values (
    v_codigo, p_fabrica_id, v_f.os, coalesce(v_f.pedido, (select a.pedido_origem from public.fabrica_avulsos a where a.id = v_f.avulso)),
    v_nome, v_tel,
    coalesce((select jsonb_agg(jsonb_build_object('nome', i->>'nome', 'quantidade', coalesce((i->>'quantidade')::int, 1), 'info', i->>'info'))
              from jsonb_array_elements(case when jsonb_typeof(v_pecas) = 'array' then v_pecas else '[]'::jsonb end) i), '[]'::jsonb),
    (select auth.uid())
  )
  on conflict (fabrica_id) do nothing;
  select g.codigo into v_codigo from public.garantias g where g.fabrica_id = p_fabrica_id;
  return v_codigo;
end
$$;

-- O botão "Garantia" continua igual por fora; por dentro usa garantia_criar.
create or replace function public.fabrica_emitir_garantia(p_ref text)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $$
declare
  v_id     bigint;
  v_tinha  boolean;
  v_codigo text;
begin
  if not coalesce(public.tem_acesso('fabrica') or public.tem_acesso('lancar_venda'), false) then
    raise exception 'Seu acesso não emite garantia.' using errcode = '42501';
  end if;
  v_id := public.fabrica_garantir_linha(p_ref);
  v_tinha := exists (select 1 from public.garantias g where g.fabrica_id = v_id);
  v_codigo := public.garantia_criar(v_id);
  if v_codigo is null then
    raise exception 'Este trabalho não tem o telefone do cliente: sem ele a garantia não abre para ninguém.' using errcode = '22023';
  end if;
  return jsonb_build_object('ok', true, 'codigo', v_codigo, 'nova', not v_tinha);
end
$$;

-- A garantia nasce sozinha quando o trabalho chega a uma etapa final.
create or replace function public.fabrica_garantia_ao_sair()
returns trigger
language plpgsql
security definer
set search_path to ''
as $$
begin
  if new.etapa is distinct from old.etapa
     and exists (select 1 from public.fabrica_etapas e where e.chave = new.etapa and e.papel = 'final') then
    perform public.garantia_criar(new.id);
  end if;
  return new;
end
$$;

drop trigger if exists fabrica_garantia_ao_sair on public.fabrica_pedidos;
create trigger fabrica_garantia_ao_sair
  after update of etapa on public.fabrica_pedidos
  for each row execute function public.fabrica_garantia_ao_sair();

-- A busca pública: celular e número do pedido ou da OS. Só a chave de serviço chama.
create or replace function public.garantia_achar(p_telefone text, p_numero text)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $$
declare
  v_tel   text := regexp_replace(coalesce(p_telefone, ''), '[^0-9]', '', 'g');
  v_num   text := regexp_replace(coalesce(p_numero, ''), '[^0-9]', '', 'g');
  v_n     bigint;
  v_id    bigint;
  v_codigo text;
begin
  if v_tel !~ '^55' and char_length(v_tel) between 10 and 11 then v_tel := '55' || v_tel; end if;
  if v_tel !~ '^55[0-9]{10,11}$' or v_num !~ '^[0-9]{1,12}$' then
    return jsonb_build_object('ok', false, 'motivo', 'formato');
  end if;
  v_n := v_num::bigint;

  delete from public.garantia_tentativas where em < now() - interval '2 days';
  if (select count(*) from public.garantia_tentativas t where t.chave = 'tel:' || v_tel and t.em > now() - interval '1 hour') >= 5
     or (select count(*) from public.garantia_tentativas t where t.chave = 'num:' || v_num and t.em > now() - interval '1 hour') >= 5 then
    return jsonb_build_object('ok', false, 'motivo', 'travada');
  end if;

  -- 1. A garantia que já existe, pelo pedido ou pela OS.
  select g.fabrica_id into v_id from public.garantias g
  where g.cliente_telefone = v_tel and (g.pedido = v_n or g.os = v_n)
  order by g.emitida_em desc limit 1;

  -- 2. O pedido pago da loja com esse celular.
  if v_id is null and exists (select 1 from public.tray_pedidos t where t.pedido = v_n and t.situacao = 'pago' and t.cliente_telefone = v_tel) then
    v_id := public.fabrica_garantir_linha(v_n::text);
  end if;

  -- 3. A OS da fábrica, com o celular da origem dela.
  if v_id is null then
    select f.id into v_id from public.fabrica_pedidos f
    left join public.tray_pedidos t on t.pedido = f.pedido
    left join public.vendas_avulsas v on v.id = f.venda
    left join public.fabrica_avulsos a on a.id = f.avulso
    where f.os = v_n and coalesce(t.cliente_telefone, v.cliente_telefone, a.cliente_telefone) = v_tel
    limit 1;
  end if;

  if v_id is not null then
    v_codigo := public.garantia_criar(v_id);
  end if;
  if v_codigo is null then
    insert into public.garantia_tentativas (chave) values ('tel:' || v_tel), ('num:' || v_num);
    return jsonb_build_object('ok', false, 'motivo', 'nao_achou');
  end if;
  return jsonb_build_object('ok', true, 'codigo', v_codigo, 'digitos', right(v_tel, 4));
end
$$;

revoke all on function public.garantia_criar(bigint) from public, anon, authenticated;
revoke all on function public.fabrica_garantia_ao_sair() from public, anon, authenticated;
revoke all on function public.garantia_achar(text, text) from public, anon, authenticated;
grant execute on function public.garantia_achar(text, text) to service_role;
revoke all on function public.fabrica_emitir_garantia(text) from public, anon;
grant execute on function public.fabrica_emitir_garantia(text) to authenticated;
