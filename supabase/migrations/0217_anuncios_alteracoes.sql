-- 0217: o que o painel muda nos anúncios do Meta e do Google Ads (cartão 115).
--
-- Pausar, ligar e trocar o orçamento do dia de campanha, conjunto e anúncio
-- passam a ser feitos pelo painel. Cada tentativa vira uma linha aqui, com o
-- estado lido na plataforma logo antes, o que foi pedido e o estado lido de
-- novo logo depois, inclusive quando a plataforma recusou. É o mesmo desenho
-- de `loja_alteracoes` (0065): ninguém escreve pelo navegador, só a função do
-- servidor, com a service_role, depois de a pessoa conferir na tela.

create table public.anuncios_alteracoes (
  id          bigint generated always as identity primary key,
  feita_em    timestamptz not null default now(),
  feita_por   uuid references public.profiles (id) on delete set null,
  autor_nome  text check (char_length(autor_nome) <= 120),
  plataforma  text not null check (plataforma in ('meta', 'google')),
  nivel       text not null check (nivel in ('campanha', 'conjunto', 'anuncio')),
  item_id     text not null check (char_length(item_id) between 1 and 60),
  item_nome   text check (char_length(item_nome) <= 300),
  campanha_id text check (char_length(campanha_id) <= 60),
  acao        text not null check (acao in ('pausar', 'ligar', 'orcamento')),
  antes       jsonb not null default '{}'::jsonb,
  pedido      jsonb not null default '{}'::jsonb,
  depois      jsonb not null default '{}'::jsonb,
  resultado   text not null check (resultado in ('ok', 'nao_pegou', 'recusada', 'erro')),
  mensagem    text check (char_length(mensagem) <= 600)
);

comment on table public.anuncios_alteracoes is
  'Cada alteração que o painel mandou para o Meta ou o Google Ads: quem, o que era, o que foi pedido, o que ficou e o que a plataforma respondeu.';
comment on column public.anuncios_alteracoes.resultado is
  'ok: a leitura depois confirma o pedido. nao_pegou: a plataforma aceitou e a leitura depois mostra outra coisa. recusada: a plataforma disse não. erro: falha de rede ou de leitura.';

create index anuncios_alteracoes_item_idx on public.anuncios_alteracoes (plataforma, item_id, feita_em desc);
create index anuncios_alteracoes_quando_idx on public.anuncios_alteracoes (feita_em desc);
create index anuncios_alteracoes_quem_idx on public.anuncios_alteracoes (feita_por);

alter table public.anuncios_alteracoes enable row level security;

create policy anuncios_alteracoes_select on public.anuncios_alteracoes
  for select to authenticated using ((select public.tem_acesso('trafego')));

revoke all on public.anuncios_alteracoes from anon;
revoke insert, update, delete on public.anuncios_alteracoes from authenticated;
