-- 0202: Custo de produção: quanto custa fabricar cada aliança (cartão 75).
--
-- POR QUE
--
-- A Margem (0049) calcula o custo da peça como gramas x preço do grama + resto,
-- e esse "resto" (feitio, mão de obra) é um número digitado à mão por família.
-- Ninguém sabia de onde ele vinha. Os Custos (0055) guardam o que a empresa
-- gasta para funcionar, sem separar o que é fábrica do que é venda.
--
-- Aqui fica o que falta entre as duas: os gastos da FÁBRICA (folha com
-- encargos, aluguel, energia, água, internet, insumos, máquinas, terceiros) e
-- quantas peças ela faz por mês. Dos dois sai o custo de fabricação por peça,
-- e dele o custo de produção de cada produto, com o metal que a Margem já sabe.
--
-- COMO
--
-- Cada linha de `custo_producao_gastos` é um gasto de um setor:
--   fabrica         entra no custo de fabricação;
--   marketing       fica de fora, e a tela mostra separado;
--   administrativo  idem (comercial, escritório, entrega).
-- Marketing e administrativo moram na mesma tabela porque a folha chega junta
-- e a diretoria precisa ver para onde foi cada pessoa, mas a conta de
-- fabricação só soma o setor `fabrica`.
--
-- O gasto é de um dos dois tipos, como em `despesas`:
--   mensal    valor que se repete todo mês (salário, aluguel, energia);
--   por_peca  valor gasto a cada peça fabricada (solda, banho, pedra). Só na
--             fábrica.
--
-- Pessoa registrada leva `com_encargos`: o salário bruto vai em `valor`, e a
-- conta soma FGTS, 13º e férias pelos percentuais de `custo_producao_parametros`.
-- INSS e IRRF descontados do funcionário não são encargo: já estão no bruto.
-- `beneficios` é o que a empresa paga por fora do salário e não leva encargo
-- (vale-transporte já sem o desconto, vale-refeição, plano de saúde).
--
-- `parte` é a fração do gasto que é do setor: aluguel dividido com o
-- escritório entra na fábrica só pela parte dela.
--
-- `confirmado` separa número com comprovante de número de cabeça, e `fonte` diz
-- de onde ele veio. Gasto que deixou de existir é desativado, não apagado.
--
-- Nada aqui é público: as duas tabelas só abrem para administrador (dono, GM e
-- a conta técnica), na leitura e na escrita.
--
-- Os valores NÃO estão nesta migration, de propósito: é dinheiro e folha da
-- empresa, e o repositório não é lugar para isso. Eles entram pelo painel. Os
-- percentuais de encargo que nascem preenchidos são os da lei (FGTS de 8%, um
-- salário de 13º por ano, férias com um terço), não um dado da JK.

create table public.custo_producao_gastos (
  id             uuid primary key default gen_random_uuid(),
  nome           text not null check (char_length(nome) between 2 and 120),
  setor          text not null default 'fabrica' check (setor in ('fabrica', 'marketing', 'administrativo')),
  grupo          text not null default 'outros' check (grupo in (
                   'pessoas', 'estrutura', 'insumos', 'maquinas', 'terceiros', 'outros')),
  tipo           text not null default 'mensal' check (tipo in ('mensal', 'por_peca')),
  valor          numeric(12, 2) not null check (valor >= 0),
  beneficios     numeric(12, 2) not null default 0 check (beneficios >= 0),
  com_encargos   boolean not null default false,
  parte          numeric(5, 4) not null default 1 check (parte >= 0 and parte <= 1),
  confirmado     boolean not null default false,
  fonte          text check (char_length(fonte) <= 300),
  observacao     text check (char_length(observacao) <= 500),
  ativo          boolean not null default true,
  criado_por     uuid references public.profiles (id) on delete set null,
  atualizado_por uuid references public.profiles (id) on delete set null,
  criado_em      timestamptz not null default now(),
  atualizado_em  timestamptz not null default now(),
  constraint custo_producao_gastos_por_peca_so_na_fabrica check (tipo = 'mensal' or setor = 'fabrica')
);

comment on table public.custo_producao_gastos is
  'Gastos da fábrica, do marketing e do administrativo para a conta do custo de produção. Só o setor fabrica entra no custo de fabricação.';
comment on column public.custo_producao_gastos.valor is
  'Por mês (salário bruto, no caso de pessoa) ou por peça fabricada, conforme o tipo.';
comment on column public.custo_producao_gastos.beneficios is
  'Por mês, sem encargo em cima: vale-transporte já sem o desconto, vale-refeição, plano de saúde.';
comment on column public.custo_producao_gastos.com_encargos is
  'true para pessoa registrada: FGTS, 13º e férias entram em cima do valor.';
comment on column public.custo_producao_gastos.parte is
  'Fração do gasto que é do setor. 1 = inteiro; 0.6 = aluguel dividido com o escritório.';
comment on column public.custo_producao_gastos.confirmado is
  'true quando o valor vem de comprovante ou conta exata; false quando é estimativa.';

create index custo_producao_gastos_criado_por_idx on public.custo_producao_gastos (criado_por);
create index custo_producao_gastos_atualizado_por_idx on public.custo_producao_gastos (atualizado_por);

-- Uma linha só, como em `custo_parametros`.
create table public.custo_producao_parametros (
  id                      boolean primary key default true check (id),
  pecas_por_mes           numeric(10, 2) check (pecas_por_mes >= 0),
  encargo_fgts            numeric(6, 4) default 0.08 check (encargo_fgts >= 0 and encargo_fgts <= 1),
  encargo_decimo_terceiro numeric(6, 4) default 0.0833 check (encargo_decimo_terceiro >= 0 and encargo_decimo_terceiro <= 1),
  encargo_ferias          numeric(6, 4) default 0.1111 check (encargo_ferias >= 0 and encargo_ferias <= 1),
  encargo_outros          numeric(6, 4) default 0 check (encargo_outros >= 0 and encargo_outros <= 2),
  perda_de_metal          numeric(6, 4) default 0 check (perda_de_metal >= 0 and perda_de_metal <= 1),
  atualizado_por          uuid references public.profiles (id) on delete set null,
  atualizado_em           timestamptz not null default now()
);

comment on table public.custo_producao_parametros is
  'Quantas peças a fábrica faz por mês, os encargos sobre a folha e a perda de metal. Uma linha só.';
comment on column public.custo_producao_parametros.pecas_por_mes is
  'Peças fabricadas por mês. Par de alianças conta duas. Vazio: a tela não mostra custo por peça.';
comment on column public.custo_producao_parametros.perda_de_metal is
  'Fração do metal que se perde no processo (limalha, quebra) e não volta do refino.';

create index custo_producao_parametros_atualizado_por_idx on public.custo_producao_parametros (atualizado_por);

insert into public.custo_producao_parametros (id) values (true)
on conflict (id) do nothing;

alter table public.custo_producao_gastos enable row level security;
alter table public.custo_producao_parametros enable row level security;

create policy custo_producao_gastos_admin_select on public.custo_producao_gastos
  for select to authenticated using ((select public.is_admin()));
create policy custo_producao_gastos_admin_insert on public.custo_producao_gastos
  for insert to authenticated with check ((select public.is_admin()));
create policy custo_producao_gastos_admin_update on public.custo_producao_gastos
  for update to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));

create policy custo_producao_parametros_admin_select on public.custo_producao_parametros
  for select to authenticated using ((select public.is_admin()));
create policy custo_producao_parametros_admin_update on public.custo_producao_parametros
  for update to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));

revoke all on public.custo_producao_gastos from anon;
revoke all on public.custo_producao_parametros from anon;

notify pgrst, 'reload schema';
