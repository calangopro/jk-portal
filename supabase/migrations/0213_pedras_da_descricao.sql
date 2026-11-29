-- Cartão 96: pedras lidas da descrição do produto.
--
-- A regra de custo (lib/margem/calculo.ts) lê as pedras pelo NOME ("meia volta",
-- "cravejada"...). Muitos produtos têm pedra e o nome não diz: o Snow 5 mm, o
-- Roma e o Eclipse com meia volta, o Eternal Love e o Cherí com uma pedra de
-- zircônia. A descrição da loja diz. Esta coluna guarda o que ela diz, numa
-- palavra, para a conta não carregar o HTML de mil descrições a cada vez.
--
-- "Cravejado" sozinho não entra: nas descrições ele quase sempre fala do anel
-- solitário que vai junto, e não da aliança.

alter table public.catalogo_detalhes
  add column if not exists pedras_lidas text generated always as (
    case
      when descricao_html ~* 'volta (completa|inteira)|eternity' then 'volta_completa'
      when descricao_html ~* 'meia[ -]volta' then 'meia_volta'
      when descricao_html ~* 'uma pedra de zirc' then 'uma'
      else null
    end
  ) stored;

comment on column public.catalogo_detalhes.pedras_lidas is
  'O que a descrição da loja diz das pedras da aliança: volta_completa, meia_volta, uma ou nulo. Usado pela regra de custo quando o nome não diz.';
