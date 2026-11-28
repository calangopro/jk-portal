-- 0209: tráfego, referências do plano de criativos (cartão 86).
--
-- O mural de referências da tela /admin/trafego/plano: anúncios que estão no
-- ar na Biblioteca de Anúncios do Meta, Shorts e Reels que viralizaram e o que
-- os comentários deles pedem. Cada referência guarda o link, quem publicou, o
-- gancho em poucas palavras, os números que foram medidos e o formato e o
-- ângulo do plano a que ela se parece, para a tela mostrar a referência ao
-- lado da peça que a JK vai gravar.
--
-- É material de terceiros: guarda-se link e resumo, nunca o vídeo ou a arte.
-- Comentário de terceiro entra resumido, sem o nome de quem escreveu.
--
-- Escrita só pela chave de serviço. Quem tem a área `trafego` lê.

create table public.trafego_referencias (
  id           uuid primary key default gen_random_uuid(),
  tipo         text not null check (tipo in ('anuncio', 'video')),
  origem       text not null check (origem in ('meta_biblioteca', 'youtube', 'instagram', 'tiktok', 'outro')),
  url          text not null unique check (url ~ '^https://'),
  titulo       text not null check (char_length(titulo) between 2 and 200),
  autor        text check (char_length(autor) <= 120),
  gancho       text check (char_length(gancho) <= 300),
  formato      text check (char_length(formato) <= 40),
  angulo       text check (char_length(angulo) <= 40),
  -- Visualizações (vídeo) ou nada (a Biblioteca não mostra alcance de anúncio comum).
  views        bigint check (views >= 0),
  -- Desde quando o anúncio está no ar: anúncio antigo ainda ativo é sinal de que vende.
  no_ar_desde  date,
  -- O que os comentários pedem: quantos foram lidos, quantos mostram intenção de compra e exemplos resumidos.
  comentarios_lidos  integer check (comentarios_lidos >= 0),
  comentarios_compra integer check (comentarios_compra >= 0),
  exemplos     text[] not null default '{}',
  notas        text check (char_length(notas) <= 1000),
  coletado_em  date not null default current_date,
  criada_em    timestamptz not null default now()
);

create index trafego_referencias_tipo on public.trafego_referencias (tipo, views desc nulls last);

comment on table public.trafego_referencias is
  'Referências do plano de criativos: anúncios ativos e vídeos virais, com link e resumo. Escrita só pela chave de serviço.';

alter table public.trafego_referencias enable row level security;

create policy trafego_referencias_select on public.trafego_referencias
  for select to authenticated using ((select public.tem_acesso('trafego')));

revoke all on public.trafego_referencias from anon;
