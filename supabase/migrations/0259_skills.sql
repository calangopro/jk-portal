-- 0259: as skills da JK no painel (cartão 149).
--
-- O QUE É
--
-- As skills do Claude que a JK usa (gerar foto de produto, criativos, feed,
-- fotos das lojas) ficam guardadas aqui para qualquer Claude da equipe
-- instalar com um comando: `curl ... /guias/api/skills/instalar | sh`, com a
-- chave `jk_` do conector de cada pessoa.
--
-- OS ARQUIVOS
--
-- Cada skill é um zip com a pasta dela dentro (`<nome>/SKILL.md`), no balde
-- PRIVADO `skills`, em `<nome>/<sha256>.zip`. O repositório é público e as
-- skills trazem o método de trabalho da casa: nada disso vai para o git.
--
-- Sem policy: só a chave de serviço lê e escreve. Quem sobe é o
-- `npm run skills:subir`; quem lê é a rota de instalar (depois de conferir a
-- chave) e a tela do Conector (depois de conferir a sessão).

create table public.skills (
  nome           text primary key check (nome ~ '^[a-z0-9][a-z0-9-]{1,62}$'),
  descricao      text not null check (char_length(descricao) between 3 and 1500),
  caminho        text not null check (char_length(caminho) <= 200),
  versao         integer not null default 1 check (versao >= 1),
  arquivos       integer not null check (arquivos >= 1),
  tamanho        bigint not null check (tamanho > 0),
  sha256         text not null check (sha256 ~ '^[a-f0-9]{64}$'),
  ativa          boolean not null default true,
  atualizado_em  timestamptz not null default now(),
  atualizado_por uuid references public.profiles(id) on delete set null
);

comment on table public.skills is
  'Skills do Claude da JK: a lista. Os zips ficam no balde privado skills. Só a chave de serviço lê e escreve.';

alter table public.skills enable row level security;
revoke all on public.skills from anon, authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('skills', 'skills', false, 52428800, array['application/zip'])
on conflict (id) do nothing;
