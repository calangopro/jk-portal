-- 0253: o pedido do balcão mais simples (cartão 131).
--
-- 1. A OS NASCE COM O PEDIDO. O número sai da MESMA sequência da fábrica
--    (`fabrica_os_seq`, 0191) na hora em que a loja salva, e é o mesmo número
--    que a fábrica vê quando o pedido chega lá. A loja escreve esse número no
--    envelope e para de numerar talão à mão. Pedido salvo e nunca mandado à
--    fábrica deixa um buraco na numeração das OS: não tem problema.
-- 2. O QUE O CLIENTE QUER (peça nova, troca, ajuste, polimento, upgrade,
--    serviço) vira o tipo do trabalho na fábrica. Serviço pode sair sem
--    cobrar (polimento de cortesia, troca na garantia); peça nova, não.
-- 3. CONCILIAÇÃO, o ambiente (sem tela ainda): o pagamento guarda o código de
--    autorização do comprovante da maquininha, e três tabelas recebem o que a
--    maquininha, o banco (Pix e boleto) e a contagem do caixa dizem. A regra
--    de casar um com o outro mora em `src/lib/balcao/conciliacao.ts`; a
--    estratégia, em `docs/conciliacao-das-lojas.md`.

-- ------------------------------------------------------------ 1 e 2: o pedido

alter table public.loja_pedidos add column if not exists os bigint;
alter table public.loja_pedidos add column if not exists tipo text not null default 'venda_nova';

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'loja_pedidos_tipo_check') then
    alter table public.loja_pedidos add constraint loja_pedidos_tipo_check
      check (tipo in ('venda_nova', 'troca', 'ajuste', 'polimento', 'upgrade', 'servico'));
  end if;
end
$$;

-- O pedido que já está na fábrica fica com a OS que ela deu; o resto ganha uma agora.
update public.loja_pedidos p
   set os = f.os
  from public.fabrica_avulsos a
  join public.fabrica_pedidos f on f.avulso = a.id
 where a.loja_pedido = p.id and p.os is null;
update public.loja_pedidos set os = nextval('public.fabrica_os_seq') where os is null;

alter table public.loja_pedidos alter column os set default nextval('public.fabrica_os_seq');
alter table public.loja_pedidos alter column os set not null;
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'loja_pedidos_os_key') then
    alter table public.loja_pedidos add constraint loja_pedidos_os_key unique (os);
  end if;
end
$$;

-- O código de autorização (AUT) ou NSU do comprovante: é o que liga o pagamento ao extrato.
alter table public.loja_pagamentos add column if not exists autorizacao text;
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'loja_pagamentos_autorizacao_check') then
    alter table public.loja_pagamentos add constraint loja_pagamentos_autorizacao_check
      check (autorizacao is null or autorizacao ~ '^[0-9A-Z]{1,20}$');
  end if;
end
$$;

create or replace function public.balcao_registrar_pagamento(p_pedido uuid, p jsonb)
returns uuid
language plpgsql
security definer
set search_path to ''
as $$
declare
  v_id     uuid;
  v_valor  numeric;
  v_parc   int := coalesce(nullif(p->>'parcelas', '')::int, 1);
  v_dia    date := coalesce(nullif(p->>'pago_em', '')::date, public.balcao_hoje());
  v_comp   text := nullif(p->>'comprovante', '');
  v_aut    text := nullif(upper(regexp_replace(coalesce(p->>'autorizacao', ''), '[^0-9A-Za-z]', '', 'g')), '');
begin
  begin
    v_id := (p->>'chave')::uuid;
  exception when others then
    v_id := null;
  end;
  if v_id is null then v_id := gen_random_uuid(); end if;
  if exists (select 1 from public.loja_pagamentos g where g.id = v_id) then
    return v_id;
  end if;
  begin
    v_valor := round((p->>'valor')::numeric, 2);
  exception when others then
    v_valor := null;
  end;
  if v_valor is null or v_valor <= 0 or v_valor >= 1000000 then
    raise exception 'Diga o valor pago.' using errcode = '22023';
  end if;
  if coalesce(p->>'forma', '') not in ('pix', 'credito', 'debito', 'dinheiro', 'link', 'outro') then
    raise exception 'Diga a forma de pagamento.' using errcode = '22023';
  end if;
  if v_parc not between 1 and 24 then
    raise exception 'Parcelas de 1 a 24.' using errcode = '22023';
  end if;
  if v_dia > public.balcao_hoje() or v_dia < public.balcao_hoje() - 365 then
    raise exception 'O dia do pagamento não pode ser no futuro.' using errcode = '22023';
  end if;
  if v_aut is not null and char_length(v_aut) > 20 then
    raise exception 'O código de autorização tem no máximo 20 letras e números.' using errcode = '22023';
  end if;
  if v_comp is not null then
    if v_comp !~ ('^' || p_pedido::text || '/[0-9a-f-]{36}\.(jpg|png|webp|pdf)$')
       or not exists (select 1 from storage.objects o where o.bucket_id = 'loja-pedidos' and o.name = v_comp) then
      raise exception 'O comprovante não subiu direito. Mande de novo.' using errcode = '22023';
    end if;
    perform public.balcao_registrar_anexo(p_pedido, v_comp, 'comprovante', 'Comprovante');
  end if;
  insert into public.loja_pagamentos (id, pedido, valor, forma, parcelas, pago_em, comprovante, autorizacao, criado_por)
  values (v_id, p_pedido, v_valor, p->>'forma', v_parc, v_dia, v_comp, v_aut, (select auth.uid()));
  return v_id;
end
$$;

create or replace function public.balcao_salvar_pedido(p jsonb)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $$
declare
  v_quem    uuid := (select auth.uid());
  v_id      uuid;
  v_antes   public.loja_pedidos;
  v_loja    text;
  v_vend    uuid;
  v_tel     text := public.balcao_telefone(p->>'cliente_telefone');
  v_nome    text := regexp_replace(btrim(coalesce(p->>'cliente_nome', '')), '\s+', ' ', 'g');
  v_email   text := nullif(lower(btrim(coalesce(p->>'cliente_email', ''))), '');
  v_tipo    text := coalesce(nullif(p->>'tipo', ''), 'venda_nova');
  v_total   numeric;
  v_prazo   date;
  v_dataesp date;
  v_pecas   jsonb := coalesce(p->'pecas', '[]'::jsonb);
  v_fotos   text[] := '{}';
  v_foto    text;
  v_anexo   jsonb;
  v_pag     jsonb;
  v_novo    boolean;
  v_numero  bigint;
  v_os      bigint;
begin
  if not coalesce(public.tem_acesso('balcao'), false) then
    raise exception 'Seu acesso não abre o balcão.' using errcode = '42501';
  end if;
  begin
    v_id := (p->>'id')::uuid;
  exception when others then
    raise exception 'Pedido sem identificação. Recarregue a tela.' using errcode = '22023';
  end;
  if v_id is null then
    raise exception 'Pedido sem identificação. Recarregue a tela.' using errcode = '22023';
  end if;

  select * into v_antes from public.loja_pedidos where id = v_id for update;
  v_novo := v_antes.id is null;

  if v_novo then
    v_loja := coalesce(public.minha_loja(), nullif(btrim(coalesce(p->>'loja', '')), ''));
    if v_loja is null then
      raise exception 'Escolha a loja do pedido.' using errcode = '22023';
    end if;
  else
    v_loja := v_antes.loja;
    if v_antes.cancelado_em is not null then
      raise exception 'Este pedido foi cancelado.' using errcode = '22023';
    end if;
  end if;
  if not public.balcao_pode(v_loja) then
    raise exception 'Este pedido é de outra loja.' using errcode = '42501';
  end if;

  -- Quem atendeu: um vendedor ativo DESTA loja (ou o mesmo de antes, mesmo que tenha saído).
  begin
    v_vend := (p->>'vendedor')::uuid;
  exception when others then
    v_vend := null;
  end;
  if v_vend is null or not exists (
    select 1 from public.loja_vendedores x
    where x.id = v_vend and x.loja = v_loja and (x.ativo or x.id = v_antes.vendedor)
  ) then
    raise exception 'Escolha quem atendeu.' using errcode = '22023';
  end if;

  if char_length(v_nome) not between 2 and 120 then
    raise exception 'Escreva o nome do cliente.' using errcode = '22023';
  end if;
  if v_tel is null then
    raise exception 'WhatsApp do cliente com DDD.' using errcode = '22023';
  end if;
  if v_email is not null and v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    raise exception 'O e-mail não parece certo.' using errcode = '22023';
  end if;
  if v_tipo not in ('venda_nova', 'troca', 'ajuste', 'polimento', 'upgrade', 'servico') then
    raise exception 'Diga o que o cliente quer.' using errcode = '22023';
  end if;
  begin
    v_total := round((p->>'total')::numeric, 2);
  exception when others then
    v_total := null;
  end;
  -- Serviço pode sair sem cobrar (cortesia, garantia); peça nova, não.
  if v_total is null or v_total < 0 or v_total >= 1000000 or (v_total = 0 and v_tipo = 'venda_nova') then
    raise exception 'Diga o valor total do pedido.' using errcode = '22023';
  end if;
  if coalesce(p->>'motivo', '') <> '' and p->>'motivo' not in ('namoro', 'noivado', 'casamento', 'bodas', 'presente', 'outro') then
    raise exception 'Motivo desconhecido.' using errcode = '22023';
  end if;
  if nullif(p->>'prazo', '') is not null then
    v_prazo := (p->>'prazo')::date;
    if v_novo and v_prazo < public.balcao_hoje() then
      raise exception 'O prazo prometido precisa ser de hoje em diante.' using errcode = '22023';
    end if;
    if v_prazo > public.balcao_hoje() + 365 then
      raise exception 'Prazo longe demais.' using errcode = '22023';
    end if;
  end if;
  if nullif(p->>'data_especial', '') is not null then
    v_dataesp := (p->>'data_especial')::date;
  end if;
  if coalesce(p->>'entrega', '') not in ('retirada', 'correios', 'moto', 'a_combinar') then
    raise exception 'Diga como a peça chega ao cliente.' using errcode = '22023';
  end if;
  if jsonb_typeof(v_pecas) <> 'array' or jsonb_array_length(v_pecas) not between 1 and 8 then
    raise exception 'Diga de 1 a 8 peças.' using errcode = '22023';
  end if;
  if exists (
    select 1 from jsonb_array_elements(v_pecas) x
    where char_length(btrim(coalesce(x->>'nome', ''))) not between 2 and 200
       or coalesce((x->>'quantidade')::int, 0) not between 1 and 20
       or char_length(coalesce(x->>'info', '')) > 4000
  ) then
    raise exception 'Confira as peças: nome e quantidade.' using errcode = '22023';
  end if;
  if coalesce(p->>'observacao', '') ~ '[—–]' then
    raise exception 'Sem travessão na observação.' using errcode = '22023';
  end if;

  -- Fotos do pedido escrito: as mesmas da OS (balde `fabrica-os`), na pasta de quem lança.
  if jsonb_typeof(p->'fotos') = 'array' then
    for v_foto in select x from jsonb_array_elements_text(p->'fotos') as t(x) loop
      if v_foto = any (coalesce(v_antes.fotos, '{}')) then
        v_fotos := v_fotos || v_foto;
        continue;
      end if;
      if v_foto !~ ('^' || v_quem::text || '/[0-9a-f-]{36}\.jpg$')
         or not exists (select 1 from storage.objects o where o.bucket_id = 'fabrica-os' and o.name = v_foto) then
        raise exception 'A foto do pedido não subiu direito. Tire de novo.' using errcode = '22023';
      end if;
      v_fotos := v_fotos || v_foto;
    end loop;
    if cardinality(v_fotos) > 4 then
      raise exception 'Até 4 fotos do pedido escrito.' using errcode = '22023';
    end if;
  else
    v_fotos := coalesce(v_antes.fotos, '{}');
  end if;

  if v_novo then
    insert into public.loja_pedidos (
      id, loja, vendedor, cliente_nome, cliente_telefone, cliente_email, motivo, data_especial,
      pecas, formulario, entrega, entrega_texto, endereco, cidade, uf, prazo, total, observacao, numero_papel,
      fotos, transcricao, tipo, criado_por, atualizado_por
    ) values (
      v_id, v_loja, v_vend, v_nome, v_tel, v_email, nullif(p->>'motivo', ''), v_dataesp,
      v_pecas, p->'formulario', p->>'entrega', nullif(left(btrim(coalesce(p->>'entrega_texto', '')), 160), ''),
      nullif(left(btrim(coalesce(p->>'endereco', '')), 300), ''), nullif(left(btrim(coalesce(p->>'cidade', '')), 80), ''),
      nullif(upper(btrim(coalesce(p->>'uf', ''))), ''), v_prazo, v_total,
      nullif(left(btrim(coalesce(p->>'observacao', '')), 1000), ''), nullif(left(btrim(coalesce(p->>'numero_papel', '')), 30), ''),
      v_fotos, nullif(left(btrim(coalesce(p->>'transcricao', '')), 8000), ''), v_tipo, v_quem, v_quem
    );
  else
    update public.loja_pedidos set
      vendedor = v_vend,
      cliente_nome = v_nome, cliente_telefone = v_tel, cliente_email = v_email,
      motivo = nullif(p->>'motivo', ''), data_especial = v_dataesp,
      -- Na fábrica, as peças, a entrega e o tipo são os que ela recebeu.
      pecas = case when fabrica_em is null then v_pecas else pecas end,
      formulario = case when fabrica_em is null then p->'formulario' else formulario end,
      tipo = case when fabrica_em is null then v_tipo else tipo end,
      entrega = case when fabrica_em is null then p->>'entrega' else entrega end,
      entrega_texto = case when fabrica_em is null then nullif(left(btrim(coalesce(p->>'entrega_texto', '')), 160), '') else entrega_texto end,
      endereco = case when fabrica_em is null then nullif(left(btrim(coalesce(p->>'endereco', '')), 300), '') else endereco end,
      cidade = case when fabrica_em is null then nullif(left(btrim(coalesce(p->>'cidade', '')), 80), '') else cidade end,
      uf = case when fabrica_em is null then nullif(upper(btrim(coalesce(p->>'uf', ''))), '') else uf end,
      prazo = v_prazo, total = v_total,
      observacao = nullif(left(btrim(coalesce(p->>'observacao', '')), 1000), ''),
      numero_papel = nullif(left(btrim(coalesce(p->>'numero_papel', '')), 30), ''),
      fotos = v_fotos,
      transcricao = coalesce(nullif(left(btrim(coalesce(p->>'transcricao', '')), 8000), ''), transcricao),
      atualizado_por = v_quem, atualizado_em = now()
    where id = v_id;
  end if;

  -- Anexos que subiram enquanto a loja preenchia.
  if jsonb_typeof(p->'anexos') = 'array' then
    for v_anexo in select x from jsonb_array_elements(p->'anexos') as t(x) loop
      perform public.balcao_registrar_anexo(v_id, v_anexo->>'caminho', coalesce(v_anexo->>'tipo', 'documento'), v_anexo->>'nome');
    end loop;
  end if;

  -- Pagamentos novos (o sinal, na criação). Cada um tem a sua chave, e repetir o envio não paga duas vezes.
  if jsonb_typeof(p->'pagamentos') = 'array' then
    for v_pag in select x from jsonb_array_elements(p->'pagamentos') as t(x) loop
      perform public.balcao_registrar_pagamento(v_id, v_pag);
    end loop;
  end if;

  select numero, os into v_numero, v_os from public.loja_pedidos where id = v_id;
  return jsonb_build_object('ok', true, 'id', v_id, 'numero', v_numero, 'os', v_os, 'novo', v_novo);
end
$$;

create or replace function public.balcao_mandar_para_fabrica(p_pedido uuid, p_prioridade text default 'normal')
returns jsonb
language plpgsql
security definer
set search_path to ''
as $$
declare
  v_quem   uuid := (select auth.uid());
  v_p      public.loja_pedidos;
  v_vend   text;
  v_avulso uuid;
  v_relato text;
begin
  select * into v_p from public.loja_pedidos where id = p_pedido for update;
  if v_p.id is null or not public.balcao_pode(v_p.loja) then
    raise exception 'Pedido não encontrado.' using errcode = '42501';
  end if;
  if v_p.cancelado_em is not null then
    raise exception 'Este pedido foi cancelado.' using errcode = '22023';
  end if;
  if coalesce(p_prioridade, 'normal') not in ('normal', 'urgente', 'motoboy') then
    raise exception 'Prioridade desconhecida.' using errcode = '22023';
  end if;
  if v_p.fabrica_em is not null then
    return public.balcao_montar(p_pedido);
  end if;
  select nome into v_vend from public.loja_vendedores where id = v_p.vendedor;
  -- A fábrica não vê valor: só o número, quem vendeu e o que a loja escreveu.
  v_relato := left(concat_ws(E'\n',
    'Pedido da loja, OS ' || v_p.os || ', vendido por ' || v_vend || '.',
    v_p.observacao
  ), 1000);

  insert into public.fabrica_avulsos (cliente_nome, cliente_telefone, pecas, entrega, endereco, cidade, uf, relato, loja, numero_papel, criado_por, fotos, transcricao, loja_pedido)
  values (
    v_p.cliente_nome, v_p.cliente_telefone, v_p.pecas,
    coalesce(v_p.entrega_texto, v_p.entrega), v_p.endereco, v_p.cidade, v_p.uf,
    v_relato, v_p.loja, v_p.numero_papel, v_quem, v_p.fotos, v_p.transcricao, v_p.id
  )
  returning id into v_avulso;

  -- A OS da fábrica é a que a loja já escreveu no envelope.
  insert into public.fabrica_pedidos (avulso, os, etapa, etapa_em, tipo, prioridade, prazo, atualizado_por)
  values (v_avulso, v_p.os, 'a_produzir', now(), v_p.tipo, coalesce(p_prioridade, 'normal'),
          case when v_p.prazo >= public.balcao_hoje() then v_p.prazo end, v_quem);

  update public.loja_pedidos set fabrica_em = now(), fabrica_por = v_quem, atualizado_por = v_quem, atualizado_em = now() where id = p_pedido;
  return public.balcao_montar(p_pedido);
end
$$;

create or replace function public.balcao_montar(p_id uuid)
returns jsonb
language sql
stable
security definer
set search_path to ''
as $$
  select jsonb_build_object(
    'id', p.id, 'numero', p.numero, 'loja', p.loja, 'tipo', p.tipo,
    'vendedor', p.vendedor, 'vendedor_nome', v.nome,
    'cliente_nome', p.cliente_nome, 'cliente_telefone', p.cliente_telefone, 'cliente_email', p.cliente_email,
    'motivo', p.motivo, 'data_especial', p.data_especial, 'origem_cliente', p.origem_cliente,
    'pecas', p.pecas, 'formulario', p.formulario,
    'entrega', p.entrega, 'entrega_texto', p.entrega_texto, 'endereco', p.endereco, 'cidade', p.cidade, 'uf', p.uf,
    'prazo', p.prazo, 'total', p.total, 'observacao', p.observacao, 'numero_papel', p.numero_papel,
    'fotos', to_jsonb(p.fotos), 'transcricao', p.transcricao,
    'pago', coalesce(pg.pago, 0),
    'fabrica_em', p.fabrica_em, 'recebido_em', p.recebido_em, 'entregue_em', p.entregue_em,
    'cancelado_em', p.cancelado_em, 'cancelado_motivo', p.cancelado_motivo,
    'criado_em', p.criado_em, 'atualizado_em', p.atualizado_em,
    'criado_por_nome', (select nullif(split_part(coalesce(x.full_name, ''), ' ', 1), '') from public.profiles x where x.id = p.criado_por),
    'os', coalesce(f.os, p.os), 'etapa', f.etapa, 'etapa_nome', e.nome, 'etapa_papel', e.papel, 'etapa_em', f.etapa_em, 'rastreio', f.rastreio,
    'ref', case when a.id is null then null else 'a' || a.id::text end,
    'pagamentos', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', g.id, 'valor', g.valor, 'forma', g.forma, 'parcelas', g.parcelas, 'pago_em', g.pago_em,
        'comprovante', g.comprovante, 'autorizacao', g.autorizacao, 'criado_em', g.criado_em,
        'estornado_em', g.estornado_em, 'estornado_motivo', g.estornado_motivo
      ) order by g.criado_em)
      from public.loja_pagamentos g where g.pedido = p.id
    ), '[]'::jsonb),
    'kommo', (
      select jsonb_build_object('estado', e.estado, 'negocio_id', e.negocio_id, 'erro', e.erro, 'em', coalesce(e.terminado_em, e.criado_em))
      from public.kommo_escritas e where e.chave = 'balcao_pedido:' || p.id::text
    ),
    'alteracoes', coalesce((
      select jsonb_agg(jsonb_build_object('id', al.id, 'texto', al.texto, 'pedido_em', al.pedido_em, 'ciente_em', al.ciente_em) order by al.pedido_em)
      from public.fabrica_alteracoes al where al.fabrica_id = f.id
    ), '[]'::jsonb),
    'anexos', coalesce((
      select jsonb_agg(jsonb_build_object('id', x.id, 'caminho', x.caminho, 'tipo', x.tipo, 'nome', x.nome, 'criado_em', x.criado_em) order by x.criado_em)
      from public.loja_anexos x where x.pedido = p.id and x.tirado_em is null
    ), '[]'::jsonb)
  )
  from public.loja_pedidos p
  join public.loja_vendedores v on v.id = p.vendedor
  left join lateral (select sum(g.valor) as pago from public.loja_pagamentos g where g.pedido = p.id and g.estornado_em is null) pg on true
  left join public.fabrica_avulsos a on a.loja_pedido = p.id
  left join public.fabrica_pedidos f on f.avulso = a.id
  left join public.fabrica_etapas e on e.chave = f.etapa
  where p.id = p_id
$$;
revoke execute on function public.balcao_montar(uuid) from public, anon, authenticated;

-- A busca da lista acha o pedido também pelo número da OS.
create or replace function public.balcao_lista(p_loja text default null, p_dias integer default 30, p_busca text default null)
returns jsonb
language plpgsql
stable
security definer
set search_path to ''
as $$
declare
  v_loja  text := coalesce(public.minha_loja(), nullif(btrim(coalesce(p_loja, '')), ''));
  v_busca text := nullif(lower(btrim(coalesce(p_busca, ''))), '');
  v_num   text := regexp_replace(coalesce(v_busca, ''), '[^0-9]', '', 'g');
begin
  if not coalesce(public.tem_acesso('balcao'), false) then
    raise exception 'Seu acesso não abre o balcão.' using errcode = '42501';
  end if;
  return coalesce((
    select jsonb_agg(public.balcao_montar(x.id) order by x.criado_em desc)
    from (
      select p.id, p.criado_em
      from public.loja_pedidos p
      where (v_loja is null or p.loja = v_loja)
        and public.balcao_pode(p.loja)
        and (
          v_busca is not null
          or (p.entregue_em is null and p.cancelado_em is null)
          or p.criado_em > now() - make_interval(days => greatest(least(coalesce(p_dias, 30), 365), 1))
        )
        and (
          v_busca is null
          or lower(p.cliente_nome) like '%' || v_busca || '%'
          or (char_length(v_num) >= 3 and (p.numero::text = v_num or p.os::text = v_num or p.cliente_telefone like '%' || v_num || '%' or coalesce(p.numero_papel, '') like '%' || v_num || '%'))
          or lower(p.pecas::text) like '%' || v_busca || '%'
        )
      order by p.criado_em desc
      limit 200
    ) x
  ), '[]'::jsonb);
end
$$;

-- ------------------------------------------------- 3: conciliação, o ambiente

-- As maquininhas de cada loja. `terminal` é o número que sai no comprovante e no
-- extrato da adquirente (número lógico ou de série): é o que diz de qual loja
-- veio a transação.
create table if not exists public.loja_maquininhas (
  id uuid primary key default gen_random_uuid(),
  loja text not null,
  adquirente text not null check (adquirente in ('stone', 'cielo', 'rede', 'getnet', 'pagseguro', 'mercado_pago', 'sumup', 'infinitepay', 'ton', 'safrapay', 'outra')),
  apelido text check (char_length(apelido) <= 60),
  terminal text not null check (char_length(terminal) between 1 and 40),
  ativa boolean not null default true,
  criado_em timestamptz not null default now(),
  criado_por uuid references public.profiles(id) on delete set null,
  unique (adquirente, terminal)
);

-- O que entrou de fato, segundo quem recebeu o dinheiro: a adquirente (cartão),
-- o banco (Pix e boleto) ou a contagem do caixa (dinheiro). Uma linha por
-- transação. `id_externo` é a chave da fonte (NSU, end-to-end do Pix, nosso
-- número do boleto): importar o mesmo extrato de novo não duplica.
-- NÃO guarda número de cartão nem nome do pagador: só o que casa com a venda.
create table if not exists public.loja_recebimentos (
  id uuid primary key default gen_random_uuid(),
  fonte text not null check (fonte in ('maquininha', 'pix', 'boleto', 'dinheiro')),
  adquirente text,
  id_externo text not null check (char_length(id_externo) between 1 and 80),
  loja text,
  maquininha uuid references public.loja_maquininhas(id) on delete set null,
  quando timestamptz not null,
  forma text check (forma in ('credito', 'debito', 'pix', 'boleto', 'dinheiro', 'voucher', 'outro')),
  bandeira text check (char_length(bandeira) <= 30),
  parcelas smallint check (parcelas between 1 and 24),
  valor_bruto numeric(12, 2) not null check (valor_bruto > 0),
  valor_liquido numeric(12, 2),
  taxa numeric(12, 2),
  autorizacao text check (autorizacao is null or autorizacao ~ '^[0-9A-Z]{1,20}$'),
  situacao text not null default 'aprovada' check (situacao in ('aprovada', 'cancelada', 'estornada', 'contestada')),
  -- O pagamento do balcão a que esta transação corresponde, quando casou.
  pagamento uuid unique references public.loja_pagamentos(id) on delete set null,
  casado_como text check (casado_como in ('autorizacao', 'valor_e_hora', 'manual')),
  casado_em timestamptz,
  casado_por uuid references public.profiles(id) on delete set null,
  importado_em timestamptz not null default now(),
  origem text not null default 'importacao' check (origem in ('importacao', 'api', 'manual')),
  unique nulls not distinct (fonte, adquirente, id_externo)
);
create index if not exists loja_recebimentos_loja_quando on public.loja_recebimentos (loja, quando);
create index if not exists loja_recebimentos_sem_par on public.loja_recebimentos (quando) where pagamento is null;

-- O fechamento do caixa em dinheiro: no fim do dia a loja conta, e o que foi
-- depositado no banco confere depois. Diferença entre o que o painel diz que
-- entrou em dinheiro e o que foi contado é o que a gerência precisa ver.
create table if not exists public.loja_caixa (
  id uuid primary key default gen_random_uuid(),
  loja text not null,
  dia date not null,
  contado numeric(12, 2) not null check (contado >= 0),
  depositado numeric(12, 2) check (depositado >= 0),
  deposito_em date,
  nota text check (char_length(nota) <= 500),
  contado_por uuid references public.profiles(id) on delete set null,
  contado_em timestamptz not null default now(),
  unique (loja, dia)
);

-- Sem tela ainda: tudo fechado. A leitura e a escrita vão passar por função do
-- banco com a área conferida por dentro, como no resto do balcão.
alter table public.loja_maquininhas enable row level security;
alter table public.loja_recebimentos enable row level security;
alter table public.loja_caixa enable row level security;
revoke all on public.loja_maquininhas, public.loja_recebimentos, public.loja_caixa from anon, authenticated;
