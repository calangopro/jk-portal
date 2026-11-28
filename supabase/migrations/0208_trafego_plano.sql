-- 0208: tráfego, plano de criativos e pendências (cartão 86).
--
-- O QUE É
--
-- A tela /admin/trafego/plano sugere a estrutura das campanhas e as peças do
-- mês (formato, ângulo, produto, gancho, roteiro). O que a pessoa salva vira
-- linha aqui, com o check de cada peça: a fazer, gravado, editado, no ar,
-- vencedor, pausado ou descartado. As pendências do tráfego (posse das contas,
-- medição, loja, campanhas) são uma lista de check à parte.
--
-- A regra do plano mora no código (`src/lib/trafego/plano.ts`). O banco guarda
-- só o que a pessoa decidiu e quem marcou cada coisa.
--
-- O CÓDIGO DA PEÇA
--
-- Cada peça tem um código ("DEZ03-CXP-TAM") que é o começo do nome do anúncio
-- no Gerenciador. É por ele que a tela acha o gasto e as compras da peça em
-- `anuncios_itens`, e a UTM `{{ad.name}}` leva o mesmo nome até a loja.
--
-- Escrita só pela chave de serviço, pelas ações da tela, depois de conferida a
-- área `trafego`. Quem tem a área lê.

create table public.trafego_plano_pecas (
  id             uuid primary key default gen_random_uuid(),
  codigo         text not null unique check (codigo ~ '^[A-Z]{3}[0-9]{2,3}-[A-Z0-9]{2,4}-[A-Z0-9]{2,4}$'),
  -- O primeiro dia do mês do plano.
  mes            date not null check (extract(day from mes) = 1),
  formato        text not null check (char_length(formato) between 2 and 40),
  angulo         text not null check (char_length(angulo) between 2 and 40),
  persona        text not null check (char_length(persona) between 2 and 40),
  produto_tray_id text,
  produto_nome   text check (char_length(produto_nome) <= 160),
  gancho         text not null check (char_length(gancho) between 2 and 300),
  roteiro        text[] not null default '{}',
  texto          text check (char_length(texto) <= 1000),
  semana         smallint not null default 1 check (semana between 1 and 5),
  onde_roda      text not null default 'vendas' check (onde_roda in ('vendas', 'remarketing', 'teste')),
  estado         text not null default 'a_fazer' check (estado in ('a_fazer', 'gravado', 'editado', 'no_ar', 'vencedor', 'pausado', 'descartado')),
  notas          text check (char_length(notas) <= 2000),
  criada_por     uuid references public.profiles(id) on delete set null,
  criada_em      timestamptz not null default now(),
  estado_por     uuid references public.profiles(id) on delete set null,
  estado_em      timestamptz not null default now()
);

create index trafego_plano_pecas_mes on public.trafego_plano_pecas (mes, estado);

comment on table public.trafego_plano_pecas is
  'Peças do plano de criativos do tráfego, com o check de cada uma. O código é o começo do nome do anúncio. Escrita só pela chave de serviço.';

create table public.trafego_pendencias (
  id          uuid primary key default gen_random_uuid(),
  grupo       text not null check (char_length(grupo) between 2 and 60),
  titulo      text not null check (char_length(titulo) between 3 and 200),
  detalhe     text check (char_length(detalhe) <= 1000),
  ordem       integer not null default 0,
  -- Uma chave estável para a lista inicial não duplicar se rodar de novo.
  referencia  text unique,
  feita       boolean not null default false,
  feita_por   uuid references public.profiles(id) on delete set null,
  feita_em    timestamptz,
  criada_por  uuid references public.profiles(id) on delete set null,
  criada_em   timestamptz not null default now(),
  arquivada   boolean not null default false
);

create index trafego_pendencias_ordem on public.trafego_pendencias (arquivada, grupo, ordem);

comment on table public.trafego_pendencias is
  'Pendências do tráfego, com check e quem marcou. Escrita só pela chave de serviço.';

alter table public.trafego_plano_pecas enable row level security;
alter table public.trafego_pendencias enable row level security;

create policy trafego_plano_pecas_select on public.trafego_plano_pecas
  for select to authenticated using ((select public.tem_acesso('trafego')));
create policy trafego_pendencias_select on public.trafego_pendencias
  for select to authenticated using ((select public.tem_acesso('trafego')));

revoke all on public.trafego_plano_pecas from anon;
revoke all on public.trafego_pendencias from anon;
