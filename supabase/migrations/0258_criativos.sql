-- 0258: tráfego, criativos para aprovar (cartão 142).
--
-- O QUE É
--
-- A tela /admin/trafego/criativos recebe as peças prontas (vídeo já com a
-- legenda queimada, imagem ou carrossel) e a ficha de cada uma: o motivo dela,
-- o objetivo, se é produzida ou orgânica, o texto do anúncio e o link. A
-- diretoria aprova (vira material que o tráfego pode usar) ou recusa, e a
-- recusa pede o porquê e o que melhorar. A versão nova de uma peça recusada
-- aponta para a anterior (`substitui`).
--
-- OS ARQUIVOS
--
-- Ficam no balde PRIVADO `criativos`: peça que ainda não foi aprovada não tem
-- endereço público. A tela abre cada arquivo por link assinado de duas horas.
-- O caminho é `<id do criativo>/<arquivo>`, e `arquivos` guarda a lista
-- (proporção, caminho, tipo, tamanho, duração e a capa do vídeo).
--
-- Escrita só pela chave de serviço, pelas ações da tela, depois de conferida a
-- área `trafego` (subir) ou a diretoria (aprovar e recusar). Quem tem a área
-- `trafego` lê.

create table public.trafego_criativos (
  id               uuid primary key default gen_random_uuid(),
  titulo           text not null check (char_length(titulo) between 3 and 120),
  tipo             text not null default 'video' check (tipo in ('video', 'imagem', 'carrossel')),
  objetivo         text not null check (objetivo in ('vendas', 'remarketing', 'alcance', 'mensagens', 'engajamento')),
  estilo           text not null check (estilo in ('produzido', 'organico')),
  -- Por que a peça existe: a ideia, a objeção que ela responde, o público.
  motivo           text not null check (char_length(motivo) between 3 and 1000),
  produto          text check (char_length(produto) <= 160),
  link             text check (link ~ '^https://' and char_length(link) <= 500),
  texto_principal  text check (char_length(texto_principal) <= 2000),
  titulo_anuncio   text check (char_length(titulo_anuncio) <= 120),
  -- A narração ou a legenda da peça, por extenso.
  fala             text check (char_length(fala) <= 3000),
  arquivos         jsonb not null default '[]'::jsonb check (jsonb_typeof(arquivos) = 'array'),
  estado           text not null default 'para_aprovar' check (estado in ('para_aprovar', 'aprovado', 'recusado', 'arquivado')),
  recusa_motivo    text check (char_length(recusa_motivo) <= 1000),
  recusa_melhorar  text check (char_length(recusa_melhorar) <= 1000),
  nota             text check (char_length(nota) <= 1000),
  decidido_por     uuid references public.profiles(id) on delete set null,
  decidido_em      timestamptz,
  no_gerenciador_em  timestamptz,
  no_gerenciador_por uuid references public.profiles(id) on delete set null,
  substitui        uuid references public.trafego_criativos(id) on delete set null,
  origem           text not null default 'painel' check (origem in ('painel', 'claude')),
  criado_por       uuid references public.profiles(id) on delete set null,
  criado_em        timestamptz not null default now(),
  -- Recusa sem o porquê e sem o que melhorar não ensina nada a quem fez.
  constraint trafego_criativos_recusa_explicada check (
    estado <> 'recusado' or (coalesce(char_length(trim(recusa_motivo)), 0) >= 3 and coalesce(char_length(trim(recusa_melhorar)), 0) >= 3)
  )
);

create index trafego_criativos_estado on public.trafego_criativos (estado, criado_em desc);

comment on table public.trafego_criativos is
  'Criativos de anúncio para aprovar: a peça, a ficha e a decisão. Arquivos no balde privado criativos. Escrita só pela chave de serviço.';

alter table public.trafego_criativos enable row level security;

create policy trafego_criativos_select on public.trafego_criativos
  for select to authenticated using ((select public.tem_acesso('trafego')));

revoke all on public.trafego_criativos from anon;

-- O balde: privado, sem policy (só a chave de serviço lê e escreve), 50 MB por
-- arquivo, que é o teto do projeto.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('criativos', 'criativos', false, 52428800, array['video/mp4', 'video/quicktime', 'image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;
