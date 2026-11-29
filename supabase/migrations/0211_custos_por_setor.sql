-- Cartão 93: custos por setor (Fábrica e E-commerce), vigência e produção por mês.
--
-- POR QUE
--
-- A lista de custos (0055) era uma só e contava tudo como custo do e-commerce.
-- A fábrica produz para TODAS as lojas, e o e-commerce não pode pagar sozinho o
-- custo dela. Agora cada custo diz de que setor é:
--   ecommerce  custo fixo da loja online (time de marketing, Tray, sala);
--   fabrica    custo da operação que atende todas as lojas (folha da produção,
--              aluguel da fábrica, encargos, insumos).
-- O custo da fábrica não entra no custo fixo do e-commerce: vira CUSTO POR PEÇA
-- (custo do mês dividido pelas peças produzidas), e cada produto vendido carrega
-- o das peças dele. Assim o e-commerce paga só pelo que usa.
--
-- VIGÊNCIA
--
-- `vigente_de` e `vigente_ate` são o primeiro dia do primeiro e do último mês em
-- que o custo vale. Vazio é "desde sempre" e "sem fim". É o que deixa lançar
-- hoje quem sai em dezembro sem desativar antes da hora.
--
-- PRODUÇÃO
--
-- `fabrica_producao` guarda as peças que a fábrica fez em cada mês, separadas
-- entre lojas físicas e site. É o divisor do custo por peça e diz que parte da
-- fábrica o site usa. Os números entram pelo painel ou pelo conector, nunca pela
-- migration, como os valores dos custos.

alter table public.despesas
  add column if not exists setor text not null default 'ecommerce' check (setor in ('ecommerce', 'fabrica')),
  add column if not exists vigente_de date check (vigente_de is null or extract(day from vigente_de) = 1),
  add column if not exists vigente_ate date check (vigente_ate is null or extract(day from vigente_ate) = 1);

alter table public.despesas
  drop constraint if exists despesas_vigencia_em_ordem;
alter table public.despesas
  add constraint despesas_vigencia_em_ordem check (vigente_de is null or vigente_ate is null or vigente_ate >= vigente_de);

-- Três grupos novos, que a fábrica precisa: encargos e provisões da folha,
-- insumos da bancada e água, luz e gás.
alter table public.despesas drop constraint if exists despesas_categoria_check;
alter table public.despesas add constraint despesas_categoria_check check (categoria in (
  'pessoal', 'encargos', 'anuncios', 'plataformas', 'embalagem', 'frete',
  'impostos_e_taxas', 'estrutura', 'utilidades', 'insumos', 'servicos', 'outros'));

comment on column public.despesas.setor is
  'ecommerce: custo fixo da loja online. fabrica: custo da operação de todas as lojas, dividido por peça produzida.';
comment on column public.despesas.vigente_de is 'Primeiro dia do primeiro mês em que o custo vale. Vazio: desde sempre.';
comment on column public.despesas.vigente_ate is 'Primeiro dia do último mês em que o custo vale. Vazio: sem fim.';

create table if not exists public.fabrica_producao (
  mes            date primary key check (extract(day from mes) = 1),
  pecas_lojas    integer not null default 0 check (pecas_lojas >= 0),
  pecas_site     integer not null default 0 check (pecas_site >= 0),
  fonte          text check (char_length(fonte) <= 300),
  observacao     text check (char_length(observacao) <= 500),
  atualizado_por uuid references public.profiles (id) on delete set null,
  atualizado_em  timestamptz not null default now()
);

comment on table public.fabrica_producao is
  'Peças que a fábrica produziu por mês (lojas físicas e site): o divisor do custo de fábrica por peça.';

create index if not exists fabrica_producao_atualizado_por_idx on public.fabrica_producao (atualizado_por);

alter table public.fabrica_producao enable row level security;

create policy fabrica_producao_admin_select on public.fabrica_producao
  for select to authenticated using ((select public.is_admin()));
create policy fabrica_producao_admin_insert on public.fabrica_producao
  for insert to authenticated with check ((select public.is_admin()));
create policy fabrica_producao_admin_update on public.fabrica_producao
  for update to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));
