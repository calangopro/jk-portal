-- Fotos das pratas (cartão 140): a referência ruim e a foto da peça de verdade.
--
-- POR QUE
--
-- A JK vai refazer as fotos de todas as pratas com IA. A IA parte da foto que
-- a loja mostra hoje, e parte dessas fotos é ruim demais para ler a peça: não
-- dá para contar as pedras, ver o friso ou o acabamento. Gerar a partir delas
-- é gastar geração para receber uma peça inventada, que a dona vai recusar.
--
-- COMO
--
-- `produto_foto_fila` ganha a marca de REFERÊNCIA RUIM, com o motivo, quem
-- marcou e quando. Produto marcado e sem foto real fica fora da fila de
-- geração do conector até alguém mandar foto da peça de verdade.
--
-- `produto_referencias` guarda essas fotos reais (celular, balcão, fábrica).
-- Chegam por dois caminhos: o botão "Enviar" ao lado do aviso, e a recusa de
-- uma foto gerada, quando quem recusa anexa a peça de verdade para mostrar o
-- que a IA errou (`foto_id` aponta a foto recusada). A marca continua depois
-- das fotos reais chegarem, de propósito: ela diz que a foto da loja não serve
-- de base, e quem gera passa a partir das fotos reais.
--
-- As fotos reais ficam no balde público `media`, como as fotos novas: quem
-- gera no Magnific precisa abrir pelo endereço. Só equipe lê e grava a tabela.

alter table public.produto_foto_fila
  add column referencia_ruim boolean not null default false,
  add column referencia_nota text check (char_length(referencia_nota) <= 500),
  add column referencia_por uuid references public.profiles(id) on delete set null,
  add column referencia_em timestamptz;

create index produto_foto_fila_referencia_ruim_idx on public.produto_foto_fila (product_id) where referencia_ruim;
create index produto_foto_fila_referencia_por_idx on public.produto_foto_fila (referencia_por);

create table public.produto_referencias (
  id           uuid primary key default gen_random_uuid(),
  product_id   uuid not null references public.products(id) on delete cascade,
  url          text not null check (url ~ '^https://'),
  storage_path text not null,
  largura      int,
  altura       int,
  bytes        int,
  nota         text check (char_length(nota) <= 500),
  foto_id      uuid references public.produto_fotos(id) on delete set null,
  enviada_por  uuid references public.profiles(id) on delete set null,
  criada_em    timestamptz not null default now()
);

create index produto_referencias_produto_idx on public.produto_referencias (product_id, criada_em desc);
create index produto_referencias_foto_idx on public.produto_referencias (foto_id);
create index produto_referencias_enviada_por_idx on public.produto_referencias (enviada_por);

alter table public.produto_referencias enable row level security;

create policy produto_referencias_staff_select on public.produto_referencias
  for select to authenticated using ((select public.is_staff()));
create policy produto_referencias_staff_insert on public.produto_referencias
  for insert to authenticated with check ((select public.is_staff()));
-- Sem update nem delete: foto real errada se manda de novo, e o histórico fica.

comment on table public.produto_referencias is
  'Fotos da peça de verdade, base para a foto nova quando a foto da loja não serve. Só equipe.';
comment on column public.produto_foto_fila.referencia_ruim is
  'A foto da loja é ruim demais para a IA ler a peça. Sem foto real, o produto sai da fila de geração.';
