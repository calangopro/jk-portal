-- 0255: A cravação e a gravação de cada peça, lidas pela IA e conferidas por gente (cartão 135).
--
-- A pedra custa centavos; o que encarece uma aliança cravejada é a mão de obra de cravar, e a
-- gravação a laser ou manual que faz parte do desenho (a Chloe tem laser nas laterais). A
-- fábrica não tem esse custo separado. Quantas pedras, de que tamanho, quantas posições de
-- gravação e se o modelo é torcido sai da leitura da descrição e da foto da loja por IA
-- (`scripts/ler-cravacao.mts`), gravada como "a confirmar", e a diretoria confere na Margem.
-- O valor de cada coisa mora nas Regras de custo (`custo_parametros.regras_custo`).
--
-- Números do produto inteiro: num par, as pedras das duas peças somadas.
-- Só a diretoria lê e muda (as outras tabelas de custo são iguais); a leitura da IA grava com a
-- chave de serviço.

create table public.produto_cravacao (
  tray_id        text primary key,
  pedras_pequenas integer not null default 0 check (pedras_pequenas between 0 and 500),
  pedras_grandes  integer not null default 0 check (pedras_grandes between 0 and 200),
  gravacao_laser  integer not null default 0 check (gravacao_laser between 0 and 20),
  gravacao_manual integer not null default 0 check (gravacao_manual between 0 and 20),
  torcida         boolean not null default false,
  -- O que a IA viu, em uma ou duas frases, para quem confere entender de onde veio o número.
  nota            text check (char_length(nota) <= 600),
  fonte           text not null default 'ia' check (fonte in ('ia', 'pessoa')),
  lido_em         timestamptz not null default now(),
  confirmado_por  uuid references public.profiles(id) on delete set null,
  confirmado_em   timestamptz
);
comment on table public.produto_cravacao is 'Cravação, gravação de modelo e torção de cada peça, lidas pela IA e conferidas pela diretoria (0255).';

alter table public.produto_cravacao enable row level security;
create policy produto_cravacao_admin_le on public.produto_cravacao for select to authenticated using ((select public.is_admin()));
create policy produto_cravacao_admin_muda on public.produto_cravacao for update to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));
create policy produto_cravacao_admin_cria on public.produto_cravacao for insert to authenticated with check ((select public.is_admin()));
revoke all on public.produto_cravacao from anon;
