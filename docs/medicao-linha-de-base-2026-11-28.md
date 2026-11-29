# Medição: como estava em 28/11/2026, antes da virada

Retrato tirado às 19h50 de 28/11/2026, antes de tirar o Meta e o Google da Tray
(cartão 87, `docs/medicao-pelo-painel.md`). Serve para comparar daqui a 7, 30 e
90 dias: o que mudou na contagem, na qualidade e na atribuição. Os prints estão
em [`medicao-base-2026-11-28/`](medicao-base-2026-11-28/). Nenhum dado de
cliente aparece neles.

Período padrão dos números: **31/10 a 27/11/2026 (28 dias)**, o mesmo do
Gerenciador de Eventos.

## 1. Meta (pixel 364357034958645)

**Quem manda:** o app novo "Meta Pixel" da Tray (Marketing → Meta Pixel,
"Conectado"), que entrou por volta de 20/11 no lugar da integração antiga
"Facebook e Instagram", caída em 15/11. Print `04-tray-app-meta-pixel.jpg`.

| O que | Como estava |
|---|---|
| Eventos por dia | cerca de 20 mil; **de 15 a 19/11 caiu para 400 a 700** (a loja ficou cinco dias sem mandar quase nada) e voltou em 20/11 (print `01`) |
| Compra (Purchase) | **537 eventos em 28 dias**, qualidade 9,1, usada por 6 conjuntos (print `02`) |
| Pedidos da loja no mesmo período | **336 criados, 220 pagos**. R$ 201.329 criados, R$ 87.706 pagos |
| Leitura | o Meta recebeu **1,6 Purchase por pedido criado e 2,4 por pedido pago**. A Purchase da Tray dispara no pedido CRIADO (pago ou não) e repete |
| CompraPaga | 15 eventos, o último há 25 dias, de antes do envio do painel existir. Nenhum envio do painel |
| Lead | 100 eventos pela API de Conversões do painel, qualidade 9,0 |
| Qualidade dos outros eventos | PageView 6,1; ViewContent 6,1; AddToCart 6,7; InitiateCheckout 8,2 |
| Diagnóstico | 1 aviso: domínio novo mandando dados, `fb.com` (print `03`) |

**Como o app novo da Tray funciona** (lido no script
`script-suite-mkt.tray.com.br/meta-ads/static/meta-ads-pixel.min.js`):

- O pixel do navegador e a "API de Conversões" saem os DOIS do navegador do
  cliente. O envio ao Meta passa por `meta-ads.tray.net.br`, um servidor da
  Tray. Se esse serviço cai, param as duas pernas juntas.
- O `event_id` é um hash de um número aleatório, do cliente, do endereço, do
  nome do evento e da hora. Não é reproduzível: ninguém fora da Tray consegue
  desduplicar com ele.
- A Purchase dispara na página de pedido feito (`EasyCheckout_OrderPlaced`),
  com o número do pedido em `order_id`.
- O endpoint antigo `/nocache/facebook-info.php` continua respondendo
  `authentication_error` (resposta de 28/11 19h55). A trava do painel olhava
  só ele, e por isso não enxergava o app novo.

## 2. Catálogo do Meta (790415284815232, "Products for JK Alianças")

- É do portfólio da JK (não da Tray).
- Duas fontes principais, as duas da Tray, as duas com 714 produtos e "Tudo
  certo": `tray-xml-feed` (do app novo, lido 00h03) e "Feed 13/01/2025" (o
  arquivo antigo, lido 19h17). Print `05`.
- O arquivo do painel, conferido no mesmo dia com `npm run verificar:catalogo`:
  709 itens, todos iguais em preço, promoção, link, foto, código e marca. Os 5
  que faltam são produtos sem foto (o Meta recusa). 38 descrições diferem por
  causa conhecida.

## 3. Google

**Google Ads (135-588-7754)**, conversões de 01/09 a 12/11 (print `07`):

| Ação | Estado | Otimização | Conversões | Valor |
|---|---|---|---|---|
| Conversão automática tray, Não Remover (1776189228867) | Ativa | **Principal** | 263,58 | R$ 136.488 |
| Conversão automática Tray, Não remover (1729622898665) | **Configuração incorreta** | Secundária | 0 | 0 |
| Calls from ads | Ativa | Secundária | 41 | 41 |
| Visitas à loja | **Requer atenção** | Principal | 308,72 | 308,72 |
| Android installs, Conversation started | Pendentes | Secundária | 0 | 0 |

- Nenhuma ação "Compra paga". A conta de serviço do painel já é Padrão.
- O Google conta pedido criado: no mesmo período a loja recebeu bem menos do
  que os R$ 136 mil (ver a proporção criado e pago do Meta acima).
- Envio pelo painel (`google:conversoes`): desligado e em validação.

**Merchant Center (5340083361)** (print `06`):

- Fonte principal: "Feed n8n (Tray API), Conversity", arquivo por URL, 953
  produtos, lido às 00h00. **Depende do n8n da Conversity**, que o painel
  decidiu não usar.
- 984 aprovados, 13 limitados, 5 reprovados.
- Fonte "Content API" com 0 produtos.

**GA4 (G-9V89YVR635):** vem da integração nativa da Tray.

## 4. UTMs e origem

**Etiqueta da Tray nos pedidos de 31/10 a 27/11** (`tray_pedidos.utm_source`):

| Origem | Pedidos | Pagos |
|---|---|---|
| (vazio) | 181 | 111 |
| 1-Google Ads | 73 | 53 |
| ig | 38 | 26 |
| chatgpt.com | 17 | 13 |
| whatsapp | 12 | 7 |
| meta | 8 | 5 |
| Pinterest | 5 | 3 |
| ig_Instagram_Reels | 1 | 1 |
| `{{site_source_name}}` | 1 | 1 |

Problemas: **54% dos pedidos sem etiqueta**; o Meta aparece com quatro nomes
(`ig`, `meta`, `ig_Instagram_Reels` e a macro não trocada
`{{site_source_name}}`).

**Chegadas anotadas pelo coletor nos últimos 14 dias** (`origem_toques`),
fonte e mídia dos anúncios e da bio do Meta:

| source / medium | Chegadas |
|---|---|
| ig / paid | 5.482 |
| meta / cpc | 2.473 |
| ig / social (bio) | 2.342 |
| fb / paid | 1.653 |
| ig / paid_bio | 273 |
| meta / cpc_bio | 154 |
| catalogo_meta / (vazio) | 99 |
| fb-SiteLink / paid | 92 |
| ig_Instagram_Reels / cpm | 52 |
| ig_Instagram_Stories / cpm | 18 |
| ig_Instagram_Feed / cpm | 13 |
| fb_Facebook_Mobile_Feed / cpm | 6 |

O padrão (tela Links e UTMs) é `{{site_source_name}}` / `paid`. Fora dele:
`meta/cpc`, `fb-SiteLink`, as quatro com o posicionamento e `cpm`.

- `utm_content` com texto fixo em vez do nome do anúncio:
  `cat_silver_who_are_we_25` (2.537 chegadas) e `cat_winner_who_are_we_25` (90).
- Chegadas pagas com código do anúncio: 10.136 de 10.150 (quase todas). O que
  falta é padronizar os nomes, não o código.
- Canais em 14 dias: direto 15.996, Meta 12.940, outro 8.062, Google Ads 6.696,
  Google orgânico 5.148, IA 554.

## 5. Como comparar depois

- Purchase por pedido criado, no Gerenciador de Eventos, contra
  `select count(*) from tray_pedidos where dia between ...` (meta: 1,0).
- CompraPaga contra pedidos pagos (meta: igual).
- Dias seguidos sem evento no gráfico (meta: nenhum).
- Qualidade da Purchase (hoje 9,1) e da desduplicação.
- Pedidos sem etiqueta (hoje 54%) e nomes fora do padrão nas chegadas.
- Google: conversões contra pedidos pagos, e a "Compra paga" recebendo.
- Merchant: fonte principal sem depender do n8n.

## 6. Anúncios e UTMs, antes da padronização (28/11, 20h40)

**Meta.** A conta tinha 1.222 anúncios (lista inteira, com a UTM de cada um,
em [`meta-anuncios/todos-os-anuncios-antes.json`](medicao-base-2026-11-28/meta-anuncios/todos-os-anuncios-antes.json)).
42 rodando:

| Grupo | Anúncios ativos | UTM que tinham |
|---|---|---|
| VENDAS, Direct Sales $22 | 20 | padrão antigo: `{{site_source_name}}` / `paid`, campanha, conjunto e anúncio só pelo NOME, sem o número |
| TRÁFEGO, Grupo Whats $15 | 3 | o mesmo padrão antigo |
| Direct Sales $120 | 2 | texto fixo: `utm_source=meta&utm_medium=cpc&utm_campaign=direct_sales&utm_term=p2&utm_content=cat_silver_who_are_we_25` (e `cat_winner_...`) |
| Engajamento WhatsApp, Live terças, Profile Engagement | 17 | nenhuma, e não precisam: levam para o WhatsApp, a live ou o perfil, não para o site |

Os 25 que levam ao site têm print do campo "Parâmetros de URL" em
[`meta-anuncios/`](medicao-base-2026-11-28/meta-anuncios/) (`NN-<id do anúncio>.jpg`)
e o registro exato em `meta-anuncios/antes.json` (anúncio, campanha, conjunto,
criativo e a UTM inteira). Os pausados não foram mexidos.

**Google Ads.** A conta não tinha sufixo de URL nem modelo de rastreamento
("Acompanhamento: Nenhuma opção definida", print `09`). Toda chegada de
anúncio do Google vinha só com o `gclid` (2.726 em 7 dias) ou `gbraid`/`wbraid`
(60), sem nenhuma UTM. O sufixo padrão foi salvo às 20h35 (print `10`).

**GA4.** Fica na integração nativa da Tray, de propósito: é da própria
plataforma (não é app de terceiro como o Meta Pixel que caiu), já manda o
comércio inteiro e refazer pelo GTM arriscaria contar em dobro. O que faltava
era saber quando ela parar: virou o cartão 88 (alerta na Saúde comparando as
compras do GA4 com os pedidos da Tray).

### Depois (28/11, 21h00)

- **19 dos 25 anúncios** passaram para o padrão
  `utm_source={{site_source_name}}&utm_medium=paid&utm_campaign={{campaign.name}}|{{campaign.id}}&utm_term={{adset.name}}|{{adset.id}}&utm_content={{ad.name}}|{{ad.id}}&utm_id={{campaign.id}}`,
  pela edição em lote do Gerenciador (só o campo Parâmetros de URL). Ficaram
  "em revisão" e continuam rodando. Conferido pela API em
  `meta-anuncios/depois.json` (o criativo novo e a UTM de cada um).
- **6 não aceitaram a mudança** sem refazer o criativo, porque o Meta revalida
  a peça inteira na edição: os dois "Quem somos 2025" do Direct Sales $120 (a
  imagem precisa ser 1:1 no feed do Instagram e a miniatura do vídeo não
  carrega) e os quatro Reels "Prata" e "todos os produtos" (miniatura do vídeo).
  Seguem rodando como estavam; a UTM deles só muda com mídia nova.
- Antes de publicar foram descartados 7 rascunhos pendentes: 1 que já existia
  na conta e 6 que o próprio Gerenciador salvou ao abrir os editores para os
  prints. Os rascunhos com erro dos 6 que falharam também foram descartados.
- **Achado na primeira chegada:** com a barra no padrão, o Meta manda o nome
  codificado duas vezes (`%5BConversity%5D+VENDAS...`). A ligação pelo número
  não depende disso, e o coletor passou a decodificar até ficar limpo.

### Segunda rodada: o número antes do nome (28/11, 21h15)

As primeiras chegadas com o padrão `nome|número` vieram com a campanha
inteira, o conjunto cortado no meio e o anúncio vazio. O Meta codifica os
nomes duas vezes com a barra, o endereço fica três vezes maior e chega
cortado. Duas correções:

1. O coletor (`o.js`) guardava só 1.800 caracteres do endereço; passou a 6.000
   (calangopro/jk-portal#191, GTM versão 32 com `o.js?v=3`).
2. O padrão mudou de ordem: o anúncio primeiro e o número antes do nome em cada
   parâmetro, para o corte, se houver, levar o fim de um nome e nunca um número:
   `utm_source={{site_source_name}}&utm_medium=paid&utm_id={{campaign.id}}&utm_content={{ad.id}}|{{ad.name}}&utm_term={{adset.id}}|{{adset.name}}&utm_campaign={{campaign.id}}|{{campaign.name}}`.
   Aplicado de novo nos 19 (conferido pela API em
   `meta-anuncios/depois-numero-primeiro.json`), e é o que a tela Links e UTMs
   mostra para anúncio novo.

### Terceira rodada: conjunto e campanha só com o número (28/11, 21h40)

Com o número antes do nome, os três números passaram a chegar, mas o nome da
campanha (o último parâmetro) ainda vinha cortado (`120250879219700165|%2`).
O padrão final leva o nome só no anúncio, que é curto:
`utm_source={{site_source_name}}&utm_medium=paid&utm_id={{campaign.id}}&utm_content={{ad.id}}|{{ad.name}}&utm_term={{adset.id}}&utm_campaign={{campaign.id}}`.
O painel acha o nome do conjunto e da campanha pelo número. Aplicado nos 19 e
conferido pela API (`meta-anuncios/depois-limpo.json`).

## 7. Merchant Center trocado (28/11, 21h45)

O feed principal ("Feed n8n (Tray API), Conversity", 953 produtos, de
`automatik-n8n.g6unt1.easypanel.host`) passou a ler
`https://www.jkaliancas.com.br/guias/api/catalogo/google.xml` e foi renomeado
para "Feed do painel JK". Antes, o arquivo do painel para o Google tinha 709
produtos porque herdava o filtro de categoria do Meta; os 244 de fora eram
todos disponíveis (semijoia 125, correntes 28, caixinhas 21, conjuntos 18,
pulseiras 13, gargantilhas 13, brincos, tornozeleiras). Com o filtro só no
Meta (calangopro/jk-portal#194), o arquivo do Google ficou com os mesmos 953
códigos do n8n. O endereço antigo está em `site_settings`, chave
`google:merchant_antes_da_virada`.

## 8. O dia seguinte (29/11, 20h50)

| O que | 28/11, antes | 29/11, depois |
|---|---|---|
| Purchase por pedido criado (Meta) | 1,6 (537 para 336) | 1,0: 9 pedidos, 9 Purchase do servidor, cada uma com o mesmo `pedido-N` do navegador |
| CompraPaga (Meta) | nenhuma | 7, uma por pedido pago |
| Desduplicação da Compra | sem como desduplicar (número aleatório da Tray) | "Atende às boas práticas", 89% de cobertura pela identificação do evento (print `11`) |
| Qualidade da Compra | 9,1 | 9,3 |
| Compra paga no Google | não existia | 30 confirmadas, 1 na fila |
| Cancelados contados no Google | todos | 25 retirados; 170 o Google nem tinha contado |
| Catálogo do Meta | 2 fontes da Tray | 1 fonte, a do painel, 709 produtos, lida de hora em hora sem erro |
| Merchant | feed do n8n da Conversity | feed do painel, 953 produtos, 984 aprovados (igual) |
| Chegadas pagas do Meta nas últimas 6 h com os três números | quase nenhuma (só nomes) | 211 de 285 (74%); o resto é dos 6 anúncios que não aceitaram a mudança (Direct Sales $120 e Reels) |
| Chegadas do Google com UTM | 0 | 214 de 235 (91%); as 19 sem UTM entram em `/` e `/lojas-fisicas` |
