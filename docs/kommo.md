# Kommo no painel

A conversa com o cliente mora na Kommo. O painel guarda uma cópia de leitura
do que acontece lá, para juntar com pedido, venda e anúncio. Cada dado tem um
dono só: o painel nunca edita o espelho, só regrava pela leitura seguinte.

Plano completo (seis fases, cartões 45 a 50 do Roadmap):
https://claude.ai/artifact/99upkh9xHWbzdgzKmhJMVs

Este documento é da **fase 1, cartão 45**: ligar e espelhar em tempo real.

## Regra dura desta fase: só ler

Criar ou mover negócio, contato ou tarefa na Kommo dispara Salesbot e mensagem
de WhatsApp para cliente de verdade. O núcleo (`src/lib/kommo/`) só lê. A única
escrita é cadastrar o webhook (`POST /api/v4/webhooks`), por ação de
administrador no cartão da Kommo em Integrações. O teste `npm run
verificar:kommo` falha se aparecer outro `POST`, `PATCH` ou `DELETE` no núcleo.

A escrita na Kommo (fase 49, "o painel avisa a Kommo") entra em arquivo
próprio, com confirmação na tela e autor, como a escrita na Tray
(`src/lib/loja/alterar.ts`).

## Como liga

1. A conta administradora da Kommo (KDM ALIANCAS LTDA) cria uma integração
   privada (Configurações, Integrações, Criar integração), gera a chave de
   longa duração e cola no cartão da Kommo em `/admin/integracoes`. A chave
   mora em `integration_tokens` (provider `kommo`), sem policy.
2. No mesmo cartão, "Ligar o webhook". O painel gera um segredo (provider
   `kommo_webhook`) e cadastra
   `https://www.jkaliancas.com.br/guias/api/kommo/webhook?segredo=...` com os
   eventos de `EVENTOS_DO_WEBHOOK` (`conta.ts`).
3. A rotina de 10 em 10 minutos (`pg_cron` `ler-a-kommo`, minuto 2, 12, 22...)
   começa a carga dos últimos 90 dias. "Ler a Kommo agora" no cartão adianta.
4. Em `/admin/kommo` (Sistema, "Quem é quem na Kommo", só diretoria) cada
   usuário da Kommo é ligado a uma pessoa do painel e a uma loja física.

Sem a chave a rota da rotina não faz nada e não deixa pulso: a Saúde mostra o
Espelho da Kommo como "Sem registro".

## Como o espelho anda

| Caminho | O que faz | Quando |
|---|---|---|
| Webhook (`/api/kommo/webhook`) | Lê do formulário só QUAIS ids mudaram, grava em `kommo_pendentes` e, com a chave, relê esses ids pela API na hora (`after`) | A cada mudança na Kommo |
| Rotina (`/api/cron/kommo`) | Usuários, funis e etapas; os pendentes; os eventos desde o último ponto (janelas de 1 hora); os negócios e os contatos alterados desde o último ponto (`filter[updated_at][from]`, `order[updated_at]=asc`) | De 10 em 10 minutos |
| Carga inicial | A mesma leitura de "alterados desde", começando 90 dias atrás | Primeiras rodadas |

Por que o webhook não grava o que traz: a Kommo não assina o aviso, e um
formato só no banco (o da API) evita duas conversões que discordam. Aviso
forjado, no pior caso, faz o painel reler um negócio.

Por que a rotina lê "alterados desde" e não só eventos: mudança de campo
personalizado (Pedido Tray, UTM) não tem um tipo de evento só; o
`updated_at` pega qualquer mudança. Os eventos ficam para a linha do tempo
(etapa, responsável, mensagens).

Cada passo guarda o ponto ao terminar uma página (`kommo_estado`), então a
rodada cortada pelo prazo (45 s dos 60 da Vercel) continua de onde parou.
Mais de 250 mudanças no mesmo segundo: o ponto fica e a página sobe
(`proximoCursor`).

O cliente (`cliente.ts`) deixa 160 ms entre pedidos (pouco mais de 6 por
segundo, abaixo do limite de 7 da Kommo) e espera e repete em 429.

A Kommo desliga webhook depois de falhas seguidas. A rotina confere uma vez
por hora (`conferirWebhook`) e o cartão mostra "A Kommo desligou o webhook"
com o botão de religar. Enquanto isso, a rotina mantém o espelho com até dez
minutos de atraso.

## Tabelas (0160 e 0161)

Todas com RLS ligada e **sem policy**: só a chave de serviço lê e escreve. A
leitura das telas passa pelas funções abaixo.

| Tabela | Chave | O que guarda |
|---|---|---|
| `kommo_negocios` | `id` (lead da Kommo) | nome, `valor`, `funil_id`, `etapa_id`, `responsavel_id`, `contato_id` (o principal) e `contatos`, `motivo_perda_id`, `tags`, `criado_em`, `atualizado_na_kommo`, `fechado_em`, `apagado`, **`etapa_desde`** e **`responsavel_desde`** (gatilho), **`ultima_msg_cliente_em`** e **`ultima_msg_loja_em`** (dos eventos), e os campos tirados para coluna: `pedido_tray`, `motivo_compra`, `origem_cliente`, `utm_*`, `fbclid`, `gclid`, `ad_id`, `meta_ad_id`, `meta_adset_id`, `meta_campaign_id`. O resto em `campos` (`[{id, nome, codigo, valor}]`, sem campo de arquivo) |
| `kommo_contatos` | `id` | nome, `telefone` (o primeiro que deu para normalizar, `55` + DDD + número, o formato do painel), `telefones`, `email`. **Nunca CPF, endereço nem os outros campos** |
| `kommo_eventos` | `id` (o da Kommo, texto) | `tipo`, `entidade` (`lead`, `contact`), `entidade_id`, `autor_id` (nulo quando foi robô), `criado_em`, `antes` e `depois` só com ids. **Sem texto de mensagem nem de nota** (a API nem manda). Apagados depois de 180 dias |
| `kommo_usuarios` | `id` | nome, `ativo`, `administrador` |
| `kommo_funis` | `id` | nome, `principal`, `arquivado`, `ordem` |
| `kommo_etapas` | `(funil_id, id)` | nome, `ordem`, `tipo`: `entrada`, `aberta`, `ganho` (142) ou `perdido` (143). 142 e 143 se repetem em todo funil, por isso a chave é o par |
| `kommo_mapa` | `usuario_id` | `papel` (`loja`, `vendedor`, `diretoria`, `outro`), `profile_id`, `location_id` |
| `kommo_pendentes` | `(entidade, id)` | o que o webhook avisou e ainda não foi relido |
| `kommo_estado` | linha única | os pontos da leitura, a carga, o webhook e o resumo da última rodada |

Os tipos de evento guardados estão em `TIPOS_DE_EVENTO` (`conta.ts`): negócio
criado, apagado, restaurado, etapa, responsável, valor, contato criado,
apagado, restaurado, mensagem recebida, mensagem enviada e nota.

## Funções

| Função | Quem | Para quê |
|---|---|---|
| `kommo_estado_do_espelho()` | diretoria | o cartão de Integrações |
| `kommo_mapa_lista()` / `kommo_mapa_salvar(usuario, papel, profile, location)` | diretoria | a tela do mapa |
| `kommo_negocio(id)` | áreas `vendas` ou diretoria; telefone e e-mail só com `lancar_venda` | um negócio com nomes de funil, etapa, responsável, a pessoa e a loja do mapa, contato e link |
| `linha_do_tempo_do_cliente(ref)` (0185) | área `lancar_venda` (a da ficha); valor do negócio só para `vendas` ou o responsável pelo mapa; nunca telefone | a ficha do cliente: os negócios dele (pelo telefone e e-mail do contato, e pelo "Pedido Tray"), os eventos de etapa e responsável, e por pedido o que `historico_do_pedido` e `origem_do_pedido` já devolvem. Conta da tela em `src/lib/clientes/linha-do-tempo.ts` |
| `kommo_funil_agora()` | áreas `vendas` ou diretoria | abertos por funil e etapa, valor e a mediana de dias parado |
| `kommo_marcar_mensagens(desde)` | só chave de serviço | anda `ultima_msg_*` a partir dos eventos |
| `kommo_limpar_eventos()` | relógio | apaga eventos de mais de 180 dias |

Conferido com JWT falso, numa transação desfeita: diretoria vê tudo; gerente e
tráfego leem negócio e funil (tráfego sem telefone, porque não tem
`lancar_venda`); vendedor e sessão sem perfil recebem nulo; ninguém lê as
tabelas direto.

## Contrato para as próximas fases

O que as fases 46 a 49 podem tomar como certo:

- **Um negócio é uma linha de `kommo_negocios`**, com o estado de agora. Para
  "aberto": `not apagado and etapa_id not in (142, 143)`. Ganho: `etapa_id =
  142`, com `fechado_em`.
- **"Parado há quanto tempo"** é `now() - etapa_desde`. Sem resposta ao
  cliente é `ultima_msg_cliente_em > coalesce(ultima_msg_loja_em,
  '-infinity')`. Os dois só andam para a frente, por gatilho.
- **De quem é**: `responsavel_id` junto de `kommo_mapa` dá a pessoa
  (`profile_id`) e a loja (`location_id`). Usuário sem mapa é "sem dono no
  painel", nunca um palpite.
- **Venda ganha e pedido**: `pedido_tray` é o texto como o vendedor digitou;
  a fase 47 normaliza (só dígitos) antes de casar com `tray_pedidos`.
- **Origem até o anúncio**: `meta_ad_id`, `meta_adset_id`, `meta_campaign_id`,
  `ad_id`, `utm_*`, `fbclid` e `gclid` já estão em coluna. A fase 48 casa com
  `anuncios_itens` como `origem_resolvida` faz.
- **Cliente**: `kommo_contatos.telefone` está no mesmo formato de
  `tray_pedidos.cliente_telefone` (`55...`); `telefones` tem todos.
- **Linha do tempo**: `kommo_eventos` por `(entidade, entidade_id, criado_em)`.
- **Tela nova lê por função** `security definer` com a área em
  `coalesce(..., false)`, como as de cima. Nada de policy nas tabelas.
- **Nunca gravar nas tabelas `kommo_*` a partir de tela**: a próxima leitura
  desfaz. O que é do painel (marcação, alerta visto, nota interna) vai em
  tabela própria, ligada pelo id da Kommo.
- **Escrever na Kommo** é outro arquivo, com autor e confirmação (fase 49).

## O que a API mostrou de verdade (18/11/2026)

Lido pelo conector Kommo CRM, só leitura. Sem dado de cliente aqui: o
repositório é público.

- Conta `kathleengfz`, fuso `America/Sao_Paulo`. 25 funis (um `WHATS` e um
  `PDV` ou `PÓS VENDAS` por loja, mais ECOMM, RECUPERAÇÃO, SAC e `[V4] - PDV`).
  17 usuários: o administrador, as lojas físicas como usuários (ARICANDUVA,
  GRAND PLAZA, GRANJA VIANNA, GUARULHOS, INTERLAGOS, OSASCO PLAZA, RAPOSO,
  SANTANA, UNIÃO OSASCO, Tamboré), os vendedores do site e quatro desativados.
- **31,7 mil negócios mexidos de 20/08 a 18/11.** A carga inicial (negócios e
  contatos, 250 por página) leva perto de uma hora de rodadas.
- Datas em segundos. Etapa de entrada é `type: 1`. Etapas 142 e 143 em todo
  funil, com nomes diferentes ("Venda Ganha", "Resolvido", "FINALIZADO").
- Campo de rastreio tem `field_code` (`UTM_SOURCE`, `GCLID`, `FBCLID`,
  `AD_ID`, `UTM_ID`, `META_AD_ID`, `META_ADSET_ID`, `META_CAMPAIGN_ID`...).
  Campo da JK tem só nome: "Pedido Tray", "Motivo da Compra", "Origem do
  cliente". Existem dois campos chamados "Produto"; ambos ficam em `campos`.
- O contato tem campos de CPF e Endereço. Não entram no espelho.
- Telefone vem como foi digitado; parte sem DDD (9 dígitos). Esses ficam sem
  `telefone` normalizado.
- Evento de mensagem (`incoming_chat_message`, `outgoing_chat_message`) traz o
  id da conversa e a origem (WhatsApp), nunca o texto. Muitos eventos têm
  `created_by: 0` (robô ou Salesbot).
- Já existe um webhook de outra ferramenta de relatório, **desligado pela
  Kommo** (`disabled: true`). O do painel é separado e não mexe nele.

## Como os leads do e-commerce são divididos (robôs lidos em 30/11/2026)

Lido no editor de robôs da Kommo, só olhando, e conferido com os eventos de
troca de responsável do espelho. Os gatilhos ficam todos na etapa de entrada do
**ECOMM | WHATS** ("Quando criado nesta etapa"):

| Quando o lead nasce | Robô | O que faz |
|---|---|---|
| Sempre | Contato Inicial | a primeira mensagem ao cliente |
| Fonte RD Station, 1 minuto depois | (gatilho de etapa) | passa para Aguardando vendedor |
| Seg a qui 8h às 18h, sex 8h às 17h, e a madrugada (0h às 8h, menos sábado) | Fila de vendedores \| E-commerce | contato marcado como interno tem caminho à parte; contato com o campo "Vendedor" preenchido volta para esse vendedor; o resto entra em rodízio entre Kevyn, Thiago e Pedro. Põe o responsável no lead e no contato e grava o "Vendedor" no contato |
| Seg a qui 18h à 0h, sex a dom 17h à 0h, dom 8h às 17h | Fora do horário \| Thiago | tudo para o Thiago (lead e contato), menos contato interno; grava "Vendedor: Thiago" só se o contato ainda não tinha vendedor |
| Sáb 0h às 17h | Fila de vendedores \| Sábado (sem Pedro) | o rodízio de sábado, sem o Pedro |

**Mudou em 19/12/2026, a pedido do Erick: o Kevyn saiu das filas.** No
ECOMM | WHATS, o gatilho de dia de semana passou a chamar o robô "Fila de
vendedores | Thiago e Pedro (sem Kevyn)" (o mesmo desenho, com o rodízio
entre Pedro e Thiago; o contato com "Vendedor: Kevyn" cai no rodízio) e o
gatilho de sábado até 17h passou a chamar "Fora do horário | Thiago". Ficou:
segunda a sexta no horário, Thiago e Pedro; o resto, inclusive o fim de
semana, Thiago. Os robôs "Fila de vendedores | E-commerce" e "Sábado (sem
Pedro)" não foram apagados, só deixaram de ser chamados. Ficaram como
estavam: o contato interno, que os robôs mandam para o Kevyn (e para o SAC),
e o domingo das 0h às 8h, que continua no gatilho de dia de semana (o
horário do gatilho só se edita com uma faixa por vez na tela da Kommo).

**Em 22/12/2026, a pedido do Erick, o Kevyn saiu de vez.** Os 802 negócios
abertos dele (768 no ECOMM | WHATS, 22 no SAC e 12 em outros funis) foram
divididos: quem já tinha mandado a última mensagem ao cliente ficou com ele
(32 para o Thiago, 1 para o Pedro) e o resto foi em rodízio dentro de cada
etapa, dando 421 ao Thiago e 381 ao Pedro. Só o responsável mudou, a etapa
não, então nenhum robô rodou (nenhum robô da conta tem o gatilho "usuário
responsável alterado"). A tarefa aberta dele num negócio aberto foi para o
Thiago; as duas em negócios já perdidos ficaram como estavam. Nos dois robôs
de fila que têm gatilho ("Thiago e Pedro (sem Kevyn)" e "Fora do horário |
Thiago"), o caminho do contato interno passou do Kevyn para o Thiago. Os
robôs sem gatilho (E-commerce, Sábado, Só Pedro, backups) não foram
mexidos, porque nada os chama. Os 19 mil contatos com o Kevyn de
responsável também ficaram como estavam: quem decide o dono do lead novo é
o robô da fila, e o "Vendedor: Kevyn" do contato cai no rodízio.

No "Contato Inicial" o Kevyn aparecia em quatro blocos que mudam o
responsável da EMPRESA (não do lead, por isso nunca mexeram na divisão), e
passaram para o Pedro no mesmo dia, a pedido do Erick. Quem divide o lead
entre Thiago e Pedro continua sendo o robô da fila, que roda logo depois.
Uma cópia dos sete robôs com o Kevyn, de antes da mudança, ficou no
navegador do Erick (`localStorage`, chave `jk_backup_bots_kevyn_22_12`, na
página da Kommo). O texto de um robô se lê em `/ajax/v4/bots/<id>` (a API
pública só dá o nome), mas não se salva por ali: salvar é pelo editor.

**Armadilha paga ao salvar o "Contato Inicial" pelo editor:** o texto que o
robô executa tinha dois sinônimos de botão que não existiam no desenho, e o
editor monta o texto a partir do desenho, então salvar apagou os dois. Um
deles importava: na mensagem "Por favor, escolha uma das opções abaixo"
(bloco 428), o botão "Falar com atendente" (41% dos cliques) estava SOLTO no
desenho e só funcionava como sinônimo de "Fazer sob medida", que leva o lead
para "Aguardando vendedor" (e é isso que chama a fila). Das 10h11 às 10h16
o botão ficou sem caminho; o conserto foi ligar o botão ao bloco 232 no
desenho (os 2 leads que entraram no intervalo estavam com vendedor). O outro
sinônimo, uma mensagem de compra inteira do site como sinônimo de "Nossos
modelos" (bloco 148), não voltou: só valia para aquele texto exato. Antes de
salvar um robô pelo editor, compare o texto (`text`) de antes e de depois
com a cópia, campo por campo.

Medido de 19 a 30/11: de dia, em dia de semana, o rodízio deu 67 leads ao
Kevyn, 67 ao Pedro e 80 ao Thiago; depois das 18h e no fim de semana, quase
tudo foi para o Thiago. O usuário KDM (a conta da empresa) aparece como passo
intermediário antes do Thiago no fora do horário. Em 21/11, das 2h05 às 2h11, a
conta KDM trocou o responsável de 10.973 negócios de uma vez (cartão 122).

**O responsável diz para quem o lead foi, não quem atendeu.** O vendedor
disponível pode pegar o lead de quem faltou ou parou de responder. Por isso a
última assistência (cartão 124, `prospeccao_contato_antes`) olha quem MANDOU a
última mensagem ao cliente: o autor do evento `outgoing_chat_message`, ligado
ao perfil em `kommo_mapa`. Mensagem de robô ou Salesbot chega sem autor e não
conta. A API pública (`GET /api/v4/bots`) lista os robôs e se estão ligados,
mas não os passos: para ler o passo a passo é o editor da Kommo, e o modo
"código" dele avisa que não volta mais para o editor visual (não usar).

## O que só se confere com a chave colada

Até 18/11 a chave não estava no painel (cartão 6). Tudo acima foi montado e
testado com o formato real lido pelo conector, sem a chave:

- a primeira rodada de verdade (carga, tempo por página, limite de pedidos);
- o cadastro do webhook pela chave e o primeiro aviso chegando pelo Worker
  da Cloudflare até a Vercel;
- o formato exato do formulário do webhook em cada tipo de aviso (o teste usa
  o formato documentado: `leads[status][0][id]`, `leads[note][0][note][element_id]`).

## Fase 2, cartão 46: funil único e alertas (0162)

Os 25 funis têm etapas de nome próprio. Cada etapa é ligada a uma **fase
padrão**: entrada, esperando vendedor, em atendimento, orçamento, esperando
pagamento, ganho, perdido e pós-venda. O painel soma pela fase.

- **A ligação é do painel**: `fases_da_kommo (funil_id, etapa_id, fase,
  origem)`, RLS sem policy. A leitura da Kommo só PREENCHE a etapa que ainda
  não tem linha, com o palpite pelo nome (`palpiteDaFase` em
  `src/lib/kommo/funil.ts`, `upsert` com `ignoreDuplicates`) e `origem =
  'palpite'`. Etapa com nome que o palpite não reconhece fica sem linha: "sem
  fase", nunca chutada. A diretoria confirma ou corrige em
  `/admin/kommo/fases` (Sistema), e a origem vira `pessoa`. Fase nula com
  origem `pessoa` é "sem fase" por decisão.
- **O palpite**: funil com PDV, PÓS VENDAS ou SAC no nome é todo pós-venda,
  inclusive o 142 e o 143 (fechar o ciclo de pós-venda não é venda nova e não
  entra na conversão). Nos outros: a etapa de entrada (`type 1`) é entrada;
  "Entrada", "Novo" e "Aguardando vendedor" são esperando vendedor;
  atendimento é em atendimento; orçamento, negociação e follow-up são
  orçamento; aguardando pagamento e abandono de carrinho são esperando
  pagamento; pedido aprovado, enviado e entregue são pós-venda; 142 é ganho e
  143 é perdido.
- **Motivos de perda**: `kommo_motivos_perda`, espelho regravado pela leitura
  (`GET /api/v4/leads/loss_reasons`), só para o nome.
- **Funil único** em `/admin/funil` (Vendas, área `vendas` ou diretoria), lido
  por `kommo_funil_unico(dias, loja, pessoa, funil, origem, alerta,
  atencao_min)`: abertos por fase e por etapa, valor em jogo, mediana de dias
  parado na etapa, conversão (ganho sobre ganho mais perdido, por
  `fechado_em` no período), primeira resposta (mediana entre o negócio criado
  e o primeiro `outgoing_chat_message`), motivos de perda e a lista dos 60
  mais parados. Loja e vendedor saem do `kommo_mapa`; negócio de usuário sem
  mapa não entra nesses dois filtros, e a tela diz quantos são. A origem é
  `kommo_origem_do_negocio`: anúncio do Meta (id do anúncio), anúncio do
  Google (`gclid`), o campo "Origem do cliente", a UTM, ou "Sem origem".
- **Alertas** por `kommo_alertas(atencao_min, ruim_min)`: negócio aberto em
  fase esperando vendedor há mais que o prazo (desde `etapa_desde`) e conversa
  com mensagem do cliente sem resposta da loja há mais que o prazo (desde
  `ultima_msg_cliente_em`). Os prazos são **premissa** (`PRAZOS_DA_KOMMO`: 30
  minutos atenção, 2 horas atraso, os mesmos do pedido de resposta do chat) e
  a tela diz isso por extenso. Viram sinal na Visão geral para quem tem a área
  (`sinaisDaKommo`), com o número e o link para a lista filtrada; espelho
  nunca lido não gera sinal.
- **Limite conhecido**: a conversão olha a etapa de AGORA. Negócio ganho que
  depois foi movido para um funil de pós-venda deixa de contar como ganho.

## Fase 3, cartão 47: venda ganha entra no painel e no ranking

Quem vende marca a venda na Kommo arrastando o negócio para "Venda ganha"
(etapa 142). O painel registra essa venda sozinho, uma vez só, sem o vendedor
lançar de novo em Registrar venda. Nada aqui escreve na Kommo nem nas tabelas
`kommo_*`.

### Só funil de venda conta

A etapa 142 existe em todo funil, e nem sempre é venda: no ECOMM | SAC ela é
"Resolvido", e os funis PDV e PÓS VENDAS recebem o negócio DEPOIS da venda
(Lançamento, Boas-Vindas, NPS). No PDV do Grand Plaza a 143 é "FINALIZADO".
Por isso só o ganho num funil com WHATS ou RECUPERAÇÃO no nome (e sem PDV, PÓS
ou SAC) vira venda (`funilDeVenda`, a mesma expressão em
`kommo_vendas_candidatos`). E passar do ganho para um funil de pós-venda é o
caminho normal, não desfaz nada.

Também só conta o ganho depois de `kommo_vendas_config.desde` (o dia em que a
0165 entrou): a carga inicial traz 90 dias de negócios, e as vendas ganhas
desse passado já foram lançadas à mão.

### O que o painel faz com cada negócio ganho

A regra é `decidir` em `src/lib/kommo/vendas.ts` (pura, com teste em
`npm run verificar:kommo-vendas`). Quem executa é `kommo_venda_aplicar`, sempre
pelas portas que já existem:

| O negócio | O que acontece |
|---|---|
| Campo "Pedido Tray" com um número que está na loja | `pedido_marcar_vendedor`, o mesmo do "Fui eu que vendi": entra no mês e no ranking |
| "Pedido Tray" que ainda não chegou ao painel | espera (a loja é lida de dez em dez minutos); depois de 3 dias, vai para a fila |
| Sem pedido, com valor | `registrar_venda_avulsa` com as travas de sempre (`repetida`, `ja_na_loja`, `sem_telefone`); trava acesa vai para a fila, nunca entra calada |
| Sem valor, sem pedido | fila ("sem valor"); entra sozinho quando a Kommo ganhar o valor |
| Responsável sem pessoa no mapa, ou usuário de loja | fila ("sem vendedor"); nunca vira palpite. Entra sozinho quando o mapa for preenchido |
| Troca, conserto ou ajuste (método TROCA ou motivo da compra) | fila: não é venda nova |
| Dois números no "Pedido Tray" | fila |

A venda por fora leva o valor do negócio, o telefone do contato (só se estiver
no formato do painel), a forma do campo "Método de pagamento", o canal pelo
funil (WhatsApp ou recuperação), o primeiro "Produto" preenchido e a
observação "Venda ganha na Kommo, negócio N".

**A porta entra em nome do vendedor.** As portas leem `auth.uid()`, e a rodada
roda com a chave de serviço. `kommo_vendas_entrar_como` põe o vendedor do
negócio na sessão só durante a chamada (e tira em seguida): a porta confere o
acesso DELE, as travas valem iguais, e a marcação e a venda ficam no nome dele,
que é quem marcou na Kommo. Essa função não abre para ninguém, nem para a chave
de serviço; só as funções da 0165 chamam.

**O dinheiro conta uma vez só.** `kommo_vendas` tem uma linha por negócio, e a
linha é travada (`for update`) antes de qualquer porta: rotina e webhook ao
mesmo tempo não registram duas vezes, e o que já foi marcado ou lançado não é
lançado de novo.

### Quando o negócio sai do ganho

Sair é: apagado, ou voltar para etapa aberta ou perdida de um funil de venda.

- Venda por fora lançada: `estornar_venda_avulsa` em nome do vendedor, com o
  motivo "desfeito na Kommo" no vínculo. A porta só deixa o vendedor estornar
  o que lançou hoje ou ontem; depois disso vai para a fila e a gerência
  estorna pela tela.
- Pedido marcado: não existe porta para desmarcar pedido, e o pedido continua
  pago na loja. Vai para a fila, e a gerência decide de quem é (pela gaveta do
  pedido) e tira da fila.
- O que estava esperando ou na fila só fecha.
- Voltou ao ganho depois de desfeito: conta de novo (`vezes`).

### Quem dispara

O passo `processarVendasDaKommo` (`src/lib/kommo/vendas-rodada.ts`) roda
depois da gravação do espelho, na rotina de dez em dez minutos e no webhook. É
um passo à parte: erro nele não derruba a leitura, e o resumo entra no pulso
"Espelho da Kommo" da Saúde.

### A tela

`/admin/vendas-da-kommo`, setor Vendas, área `lancar_venda`, a mesma régua de
Pedidos do site: o vendedor vê a lista e a fila, mas o valor só da venda dele;
quem tem `vendas` vê tudo. A fila mostra o motivo, o responsável na Kommo e o
link do negócio. Resolver (lançar como venda por fora, marcar o pedido,
estornar, tirar da fila) é só de quem tem `vendas` e `lancar_venda`
(`kommo_venda_resolver`), com dois toques, pelas mesmas portas e com a sessão
de quem resolve.

### Funções e tabelas (0165)

| | Quem | Para quê |
|---|---|---|
| `kommo_vendas` | ninguém direto | o vínculo negócio da Kommo, registro do painel |
| `kommo_vendas_movimentos` | ninguém direto | o histórico do que a rodada e a gerência fizeram |
| `kommo_vendas_config` | ninguém direto | `desde`: a partir de quando o ganho conta |
| `kommo_vendas_candidatos(limite)` | chave de serviço | o que a rodada precisa olhar |
| `kommo_venda_aplicar(negocio, acao)` | chave de serviço | executa a decisão |
| `kommo_vendas_lista(de, ate)` | `lancar_venda` | a tela |
| `kommo_venda_resolver(negocio, acao, vendedor, pedido)` | `vendas` e `lancar_venda` | a gerência resolve a fila |

Conferido numa transação desfeita, com negócios inventados no formato do
espelho e JWT falso: marca o pedido em nome do vendedor e o ranking anda;
lança a venda por fora com valor, telefone e observação; não lança duas vezes;
a segunda venda igual vai para a fila como `repetida`; usuário de loja vai para
a fila; pedido que não existe espera; negócio no PDV e negócio ganho antes da
data ligada ficam de fora; sair do ganho estorna a venda e manda o pedido
marcado para a fila; voltar ao ganho conta de novo. Vendedor e fábrica não
resolvem a fila; fábrica e chamada sem sessão recebem nulo na lista; o vendedor
não recebe valor de venda de outra pessoa nem o total.

### O que só se confere com a chave da Kommo

O espelho estava vazio em 18/11 (a chave não foi colada). Falta ver com
negócio de verdade: o formato real de "Pedido Tray" que os vendedores digitam,
quanto da fila vira "sem vendedor" (todo negócio das lojas físicas, enquanto o
usuário da Kommo for a loja), e se algum funil de venda tem nome fora da regra.

### O que a JK precisa configurar na Kommo

Na etapa "Venda ganha" de cada funil de venda (WHATS e RECUPERAÇÃO), como
campos obrigatórios para mover:

1. **Valor do negócio** (o campo de venda da própria Kommo). Sem ele a venda
   por fora não entra.
2. **Método de pagamento** (Pix, cartão, dinheiro, fatura).
3. **Pedido Tray**, quando a venda foi paga pelo site. Só o número.
4. **Loja**: um campo novo de lista com as lojas físicas e "Site", para a
   venda da loja ter dono quando o usuário da Kommo é a própria loja. Hoje o
   painel não lê esse campo; ele entra quando existir (com o nome exato
   decidido).

E no painel: em `/admin/kommo`, ligar cada vendedor da Kommo à pessoa do
painel. Usuário de loja continua sem vendedor até a venda dizer quem vendeu.

## Fase 4, cartão 48: origem do lead até o anúncio (0170)

O anúncio de clique para WhatsApp do Meta não passa pelo site: a pessoa toca no
anúncio e cai na conversa. O coletor de origem nunca vê essa chegada e não há
UTM. O que existe é o que o Meta entrega à Kommo com a primeira mensagem, os
campos de rastreio "Meta Ads ID do anúncio", "do conjunto" e "da campanha",
que o espelho já guarda em `meta_ad_id`, `meta_adset_id` e `meta_campaign_id`.

### A ligação, pelo número e nunca no chute

`kommo_anuncio_dos_negocios(de, ate)` (uso interno, sem `execute` para quem
está logado) liga cada negócio criado ou ganho no período a um item de
`anuncios_itens`, na ordem:

1. o anúncio: `meta_ad_id`, depois `ad_id`. Achou, a campanha e o conjunto são
   os do anúncio;
2. sem anúncio que case, o conjunto: `meta_adset_id`;
3. sem conjunto, a campanha: `meta_campaign_id`, `utm_id` ou `utm_campaign`
   quando é só número.

Número que não está em `anuncios_itens` fica sem ligação ("anúncio não
reconhecido"). Número igual em duas plataformas no mesmo nível também. Não há
ligação por nome. A mesma regra está em `anuncioDoNegocio`
(`src/lib/kommo/origem.ts`), com teste em `npm run verificar:kommo-origem`:
mudou uma, muda a outra.

Conferido em 18/11 pelo conector Kommo CRM (só leitura): os seis números
diferentes de anúncio, conjunto e campanha que chegaram nos negócios recentes
do ECOMM | WHATS existem em `anuncios_itens`, todos da campanha de engajamento
de WhatsApp. Ou seja, com a chave colada, essas conversas ligam ao anúncio
exato.

### Campanhas: conversas e vendas do WhatsApp

`kommo_whats_por_anuncio(de, ate, plataforma)`, área `trafego`. Na aba Meta de
`/admin/trafego/campanhas`, cada campanha, conjunto e anúncio ganha cinco
colunas: Conversas (Whats), Custo/conversa, Vendas (Whats), Venda R$ (Whats) e
Custo/venda.

- **Conversa** é negócio criado no período (`criado_em`, dia de São Paulo).
- **Venda** é negócio na fase `ganho` de `fases_da_kommo` (0162) com
  `fechado_em` no período, e o valor é o do negócio na Kommo. O 142 de funil de
  pós-venda não entra.
- **Conta uma vez só**: quando a fase 3 ligou o negócio ganho a um pedido da
  loja (`kommo_vendas.pedido`, estado `marcada`) e esse pedido já está ligado a
  anúncio pela UTM (`origem_resolvida`), a venda fica em "Resultado (UTM)" e
  sai da coluna do WhatsApp (aparece como "já conta na loja" no detalhe). A
  leitura da `kommo_vendas` é guardada por `to_regclass`: sem a 0165 no banco,
  nada é descontado.
- O Google não manda número nenhum para a conversa: a aba Google não tem as
  colunas.

### Origem: os negócios por origem

`kommo_negocios_por_origem(de, ate, origem)`, área `trafego`, alimenta o bloco
"Conversas do WhatsApp, pela Kommo" em `/admin/trafego/origem`: quantos
negócios criados no período em cada origem (anúncio, anúncio não reconhecido,
UTM, código do site, sem origem), quantos foram ganhos e com que valor, e a
lista dos 200 mais novos com o item ligado e o link para a Kommo. Sem nome do
cliente, telefone nem texto.

Conferido com JWT falso numa transação desfeita, com sete negócios inventados
no formato real: tráfego, gerente, GM, dono e administrador leem; vendedor e
sessão sem perfil recebem nulo; o anônimo não tem `execute`; ninguém de fora
executa a função interna.

### O código no link do WhatsApp: NÃO construído, depende de decisão

A ideia era pôr um código curto na mensagem pronta do botão de WhatsApp do
site, da bio e da loja ("código J4K2"), ligado ao visitante (`jk_v`), e ligar o
negócio ao visitante quando a primeira mensagem trouxesse o código.

**A API da Kommo não entrega o texto de mensagem em lugar nenhum** (conferido
em 18/11 pelo conector, só leitura):

- evento `incoming_chat_message`: só o id da mensagem, a origem (`waba`) e o
  `talk_id`;
- `GET /api/v4/talks`: a conversa, sem mensagens;
- `GET /api/v4/leads/unsorted` (categoria `chats`): `last_message_text` vem
  como NÚMERO (um id), não texto;
- notas do negócio: vazias nos negócios do WhatsApp;
- nenhum campo do negócio guarda a mensagem.

Quem LÊ o texto é o Salesbot: as etiquetas `NAMORO` e `ECOMMERCE` e o campo
"Motivo da Compra" são preenchidos por robô no mesmo segundo em que o negócio
nasce. Então o caminho existe, mas pede mexer na Kommo, o que esta fase não
faz. O que seria preciso, para o Filipe decidir:

1. **Na Kommo**: um campo de texto novo no negócio ("Código do site") e um
   passo no Salesbot de entrada do ECOMM | WHATS (e dos funis WHATS das lojas,
   se o botão da loja física também levar código) que, quando a primeira
   mensagem tiver `código XXXX`, copia o `XXXX` para esse campo. É mudança no
   robô que conversa com cliente de verdade: testar num funil de teste antes.
2. **No painel**: tabela `origem_codigos` (código, visitante, criado_em,
   validade de uns 7 dias), uma rota que gera o código e o devolve ao
   navegador, o `public/o.js` trocando o `?text=` dos links `wa.me` e
   `api.whatsapp.com` pela mensagem com o código (com `VERSAO_DO_COLETOR` em
   `Coletor.tsx` andando junto, e o `?v=` da etiqueta do GTM da loja), o
   espelho tirando o campo novo para coluna (`conta.ts`) e
   `kommo_negocios_por_origem` passando a classificar `codigo` pelas chegadas
   do visitante.
3. **Na loja**: o `o.js` já roda pelo GTM e pelo tema; mudar a versão do `?v=`
   na etiqueta é com o Filipe.

A origem `codigo` já existe na tela e no banco, sempre em zero, para o filtro
não mudar de lugar quando o código existir.

### O que só se confere com a chave colada

- os números de verdade nas colunas (até 18/11 o espelho estava vazio);
- quanto das conversas do WhatsApp chega com o número do anúncio (em 18/11,
  cerca de 20 dos 150 negócios recentes do ECOMM | WHATS);
- a venda contando uma vez só, com um negócio ganho de verdade ligado a pedido
  pela fase 3.

## Fase 5, cartão 49: o painel avisa a Kommo (0173)

A primeira vez que o painel ESCREVE na Kommo. Criar ou mover negócio pode
disparar o Salesbot da etapa e mandar WhatsApp para cliente de verdade, então
esta fase segue a regra das automações das redes sociais e a regra da escrita
na Tray, as duas juntas.

### As quatro automações

Todas nascem DESLIGADAS. Funil e etapa saem da tela, nunca do código.

| Automação | Quando | O que faz na Kommo |
|---|---|---|
| Recuperação de pedido | pedido cancelado ou esperando pagamento, pela regra de `fila_de_recuperacao` (0058), depois da espera | cria negócio na etapa escolhida (o ECOMM \| RECUPERAÇÃO), com o contato que já existe ou um novo; um por cliente a cada 30 dias; não cria se o cliente já tem negócio aberto no funil |
| Pós-venda do pedido | pedido pago (A ENVIAR), enviado (ENVIADO) ou entregue (FINALIZADO) | move o negócio aberto do cliente no funil para a etapa de cada marco, só para a frente; sem negócio, não cria |
| Caso do suporte | caso passado para o suporte (`suporte_casos`, na fila ou com o suporte) | cria negócio no funil do SAC; não mexe em negócio de outro funil nem troca responsável (encosta no cartão 30) |
| Oportunidade vira tarefa | oportunidade da ficha do cliente na semana (7 dias à frente, até 1 dia depois) | cria tarefa no negócio aberto mais recente do cliente, para o responsável dele; sem negócio, não cria; tarefa não manda mensagem |

O texto em `AUTOMACOES` (`src/lib/kommo/automacoes-regra.ts`) é o mesmo que a
tela mostra antes de ligar.

### As travas

- **Ligar é de administrador, dono e GM**, em `/admin/kommo/automacoes`
  (Sistema), com o funil, a etapa e o efeito por extenso na frente, o aviso do
  Salesbot e a caixa "conferi na Kommo". Sem a chave da Kommo colada, nada
  liga.
- **Quem ligou é o AUTOR** de cada escrita (`kommo_escritas.feita_por`, não
  nulo). Se essa pessoa deixa de ser diretoria ativa, a próxima reserva
  desliga a automação sozinha.
- **Salvar a configuração de uma ligada DESLIGA** (`kommo_automacao_salvar`).
- **Só vale o que acontece depois de ligar** (`ativada_em`): ligar não manda o
  passado para a Kommo.
- **Uma escrita por evento**: a chave única de `kommo_escritas`
  (`recuperacao:pedido:N`, `pos_venda:N:marco`, `sac:caso:N`,
  `tarefa:ref:tipo:dia`). A chave é gasta na reserva, ANTES de chamar a Kommo:
  a escrita que falhou fica no registro e não é tentada de novo sozinha.
- **Teto por hora** por automação (padrão 10, de 1 a 60), conferido com a
  linha travada, e no máximo 5 por automação a cada rodada.

### O caminho único de escrita

`src/lib/kommo/escrever.ts`, no molde de `src/lib/loja/alterar.ts`:

1. reserva (`kommo_escrita_reservar`): ligada, autor, chave nova, teto;
2. lê na Kommo AGORA: o negócio a mover, o negócio da tarefa, ou o contato do
   cliente (`GET /contacts?query=` pelo número sem o 55, com os negócios) e os
   negócios dele;
3. confere e desiste quando não vale mais (negócio fechado, mudou de funil, já
   adiante; cliente já com negócio aberto no funil): estado `desistiu`;
4. grava: `POST /api/v4/leads/complex`, `PATCH /api/v4/leads/{id}` (só funil e
   etapa) ou `POST /api/v4/tasks` (tipo 1, para o responsável lido agora);
5. lê de novo e confere (a Kommo responder 200 não basta);
6. termina (`kommo_escrita_terminar`) com antes, pedido, depois, código e erro.
   4xx é `recusada`; rede, 429 e 5xx são `erro`.

Fora de `escrever.ts`, o núcleo continua só lendo: o `verificar:kommo` passou a
olhar todo arquivo de `src/lib/kommo` e só aceita o POST do cadastro do
webhook; o `verificar:kommo-automacoes` confere o mesmo do outro lado.

### Quem dispara

`rodarAvisosDaKommo` (`src/lib/kommo/automacoes.ts`) roda na rotina de dez em
dez minutos, depois da leitura do espelho e da venda ganha, num passo à parte
com pulso próprio na Saúde ("Avisos para a Kommo", `kommo-avisos`). Erro nele
não derruba a leitura. Durante a carga inicial do espelho o passo espera. O
webhook não escreve: só a rotina.

As oportunidades são lidas por `kommo_avisos_base_de_oportunidades`, que entra
como a pessoa que ligou as tarefas (a mesma troca de sessão da 0165) e chama
`base_de_oportunidades`.

### Tabelas e funções (0173)

| | Quem | Para quê |
|---|---|---|
| `kommo_automacoes` | ninguém direto | as quatro, com funil, etapa, etapas do pós-venda, responsável, espera, teto e quem ligou |
| `kommo_escritas` | ninguém direto | o registro: chave, ação, estado, autor, antes, pedido, depois, código e erro |
| `kommo_automacoes_lista()` | diretoria | a tela |
| `kommo_automacao_salvar(id, config)` / `_ligar(id)` / `_desligar(id)` | diretoria | configurar, ligar, desligar |
| `kommo_automacao_problema(...)` | interna | a conferência da configuração (a tela tem a mesma em `conferirConfig`) |
| `kommo_avisos_candidatos()` | chave de serviço | os eventos das ligadas |
| `kommo_avisos_negocios_por_telefone(telefones, funil)` | chave de serviço | o negócio aberto de cada cliente, para as tarefas |
| `kommo_avisos_base_de_oportunidades(de, ate, marcos)` | chave de serviço | as oportunidades, como quem ligou |
| `kommo_escritas_feitas(chaves)` | chave de serviço | o que já tem escrita, para nem tentar |
| `kommo_escrita_reservar(...)` / `kommo_escrita_terminar(...)` | chave de serviço | os dois lados de cada escrita |

### Conferido

- A conta pura e o caminho de escrita com um cliente da Kommo de MENTIRA e um
  banco de mentira (`npm run verificar:kommo-automacoes`): a ordem ler, gravar,
  ler; desistir quando alguém adiantou o negócio; recusa com o código; "ok" da
  Kommo sem a mudança vira erro; reserva recusada não chama a Kommo; contato
  existente vai pelo id; negócio aberto no funil impede criar outro; tarefa
  para o responsável de agora.
- O banco numa transação desfeita, com JWT falso: anônimo, vendedor e gerente
  não leem a tela, não salvam, não ligam, não leem as tabelas e não chamam as
  funções da rodada; a diretoria salva, liga e desliga; ligar sem chave e com
  etapa fora de ordem é recusado; salvar uma ligada desliga; a rodada acha o
  pedido de recuperação, o pedido enviado com o negócio do cliente e o caso
  do SAC; reserva repetida diz "já", o teto segura, terminar duas vezes não
  regrava, e o autor que sai da diretoria desliga a automação.

### O que NÃO foi conferido

Nada foi escrito na Kommo de verdade, nem para testar (não existe conta de
testes da Kommo). Ficam para a primeira vez que alguém ligar, com a chave
colada:

- o formato real da busca de contato por telefone (`query` com o número sem o
  55) contra os telefones como os vendedores digitaram;
- a resposta de `POST /leads/complex` e de `POST /tasks` na conta da JK;
- o que o Salesbot de cada etapa escolhida faz.

### O que depende do Filipe e da JK

1. **A chave da Kommo** colada em Integrações (cartão 6). Sem ela, nada liga.
2. **Escolher funil e etapas** de cada automação na tela, olhando a Kommo.
3. **Os textos do Salesbot** de cada etapa escolhida (Aguardando pagamento ou
   a entrada do ECOMM | RECUPERAÇÃO, Pedido Aprovado, Pedido Enviado, Pedido
   Entregue, a entrada do ECOMM | SAC): o painel não escreve mensagem; quem
   manda é o Salesbot daquela etapa. Conferir antes de ligar.
4. **Ligar uma de cada vez**, começando pela de menor risco (tarefas não mandam
   mensagem), e olhar o registro na primeira hora.

## Venda ganha sem pedido vai para a fábrica (cartão 51, 0176)

A venda por fora que a fase 3 registra (ganho num funil de venda, sem "Pedido Tray") agora vai para a fila da fábrica sozinha, pela MESMA porta da venda por fora de Registrar venda (`enviar_venda_para_a_fabrica`), entrando em nome do vendedor do negócio, como a fase 3. O passo roda logo depois do passo da venda (`processarFabricaDaKommo`, chamado de dentro de `processarVendasDaKommo`), na rotina e no webhook.

- **A leitura é conta pura**, `src/lib/kommo/fabrica.ts` (`lerProducaoDaKommo`), no teste `npm run verificar:kommo-vendas`. Ela devolve o formulário da fábrica (`ProducaoDoFormulario`), que passa pela MESMA `lerProducao` do formulário e sai no formato que `lerEspecificacoes` lê.
- **Como os vendedores preenchem** (medido em 18/11/2026): o "Produto" quase nunca vem; a peça sai de "Tipo de Produto" mais "Metal" ("Alianças de Prata"), e Quilates, Modelo, Tipo de Joia, Milímetros, Joia e Personalizados vão numa linha de Detalhes. A Numeração vem num texto só: "17 e 23", "18 E 19", "17/16", "12,25" (dois aros), "17,5" (meio número). A Gravura é um texto só, sem aro e sem laser ou manual: vai como está, na linha "Gravação, aro a confirmar", com o modelo "a confirmar com o vendedor".
- **Nunca palpite.** Vai para a fábrica só com a peça sabida e a numeração de cada aro: par de alianças com dois números (três com "Contém conjunto? Sim", o terceiro é o anel), anel com um. Qualquer outra coisa fica `incompleta` com o motivo por extenso ("Falta a numeração do segundo aro", "Não sei qual peça", "Não dá para ler a numeração"). Quantidade de produtos diferente de um par também para. Peça sem numeração nem gravação (relógio, corrente, brinco) fica `fora`: não vai sozinha.
- **Entrega:** "Loja" com loja física vira "Retire na loja do X"; E-commerce ou vazio vira "Entrega a combinar com o vendedor".
- **Onde se completa:** Vendas da Kommo ganhou "Falta a produção para a fábrica", com o motivo e o botão que abre Registrar venda em `?producao=<venda>`, com o formulário da fábrica já preenchido com o que o negócio dizia. Completar os campos na própria Kommo também destrava: a rodada relê as incompletas a cada passada.
- **Uma vez só:** a venda que tem `vendas_producao` não é mais candidata. O que a rodada leu fica em `fabrica_kommo` (RLS sem policy), e nada grava nas tabelas `kommo_*`.
- **Desde quando:** só vendas registradas depois da 0176 (`fabrica_kommo_config.desde`), porque as de antes já foram passadas à fábrica pelo grupo.
- **Na fábrica:** o cartão diz "Vendida por X, pela Kommo" e traz o link do negócio. Se o negócio sair do ganho depois de a fábrica pegar o trabalho, a venda estornada CONTINUA na fila com o aviso "Desfeito na Kommo, conferir com o vendedor"; depois de conferir, voltar para "A produzir" tira o cartão. Se ainda estava em "a produzir", ele some com o estorno, como qualquer venda estornada.
- **Quem vê:** a fábrica recebe a origem e o número do negócio, nunca valor nem telefone (conferido com JWT falso de vendedor, outro vendedor, gerente, GM, fábrica e anônimo, 24 casos desfeitos, em 19/11/2026).

## Cartão 53: origem do carrinho abandonado pela sessão da Tray (0182)

O n8n cria um negócio no ECOMM | RECUPERAÇÃO a cada carrinho largado, com o
campo **"Link do carrinho"** (id 3177638) no formato
`https://www.jkaliancas.com.br/checkout/cart?session_id=<sessão>&store_id=1305187`.
Essa sessão é a mesma que o coletor anota (`origem_sessoes`) e que o pedido
carrega (`tray_pedidos.sessao`). Nada é gravado: é conta.

- **A sessão sai do link** por `sessaoDoLinkDoCarrinho`
  (`src/lib/kommo/carrinho.ts`) e `kommo_sessao_do_link` (banco), com o mesmo
  padrão em texto (o teste confere). Só o domínio da JK, com ou sem `www`, e
  só a loja 1305187; link de produto, de outro domínio ou de outra loja não
  vira palpite. Em 19/11, 2 de 308 links no espelho eram de página de produto,
  sem sessão; e metade dos negócios novos do funil vem sem o campo.
- **A origem é a regra dos pedidos.** A parte de `origem_resolvida` (0113)
  que acha a chegada e casa campanha, conjunto e anúncio foi para
  `origem_das_chegadas` sem mudar uma linha, e as duas contas chamam ela. O
  momento do carrinho é a criação do negócio. Conferido antes de aplicar: a
  saída de `origem_resolvida` de 01/05 a 18/11 ficou idêntica (2.836 pedidos,
  nenhuma linha diferente).
- **"Virou o pedido N"** é o pedido da mesma sessão feito de uma hora antes do
  negócio (atraso do n8n) até trinta dias depois, o pago na frente. A sessão
  da Tray dura semanas: pedido anterior ao carrinho na mesma sessão (17 casos
  em 19/11, todos mais de duas horas antes) é compra anterior e não conta.
- **Onde aparece:** o recorte "Carrinho abandonado" no fim do bloco da Kommo
  em `/admin/trafego/origem` (`kommo_carrinhos_por_origem`, área `trafego`;
  quantos viraram pedido, pagos, valor e tempo só com a área `vendas`; sem
  nome nem telefone), e a gaveta do pedido ("De qual anúncio veio"), que diz
  "este pedido veio de um carrinho abandonado" com o negócio da Kommo
  (`origem_do_pedido` ganhou `carrinhos`). Vendas da Kommo não mudou: o
  negócio de recuperação não vira venda ganha com "Pedido Tray".

**Os números de 19/11** (espelho ainda na carga inicial, com negócios até
10/11): 308 negócios com o link, 306 com sessão, 26 ligados ao visitante,
**nenhum com origem** (o coletor existe desde 13/11, e esses carrinhos são de
antes; os 26 são visitantes que voltaram depois), 35 viraram pedido e 31
pedido pago (R$ 10.531,21, metade em até 20 h). A origem passa a aparecer
com os carrinhos de 13/11 em diante, quando a carga do espelho chegar neles.

**Ensaio com JWT falso, desfeito:** tráfego e gerente leem a tela com a parte
de pedido; tráfego sem a área de vendas lê sem ela; vendedor, fábrica e editor
recebem nulo; anônimo é recusado; `kommo_carrinhos` não abre para ninguém
logado; a gaveta abre para quem já vê pedido.

**Depende do Erick:** o n8n preencher o "Link do carrinho" em todo negócio
(na amostra de 18/11, só metade trazia). Nada aqui pede mexer no n8n nem nos
funis.

## Cartão 151: a recuperação sai do N8N e passa pelo portal (0261)

Pedido do Erick em 18/12/2026: tirar do N8N tudo o que é recuperação de venda
(não temos acesso às automações de lá, que são da Conversity) e fazer o portal
ser a ponte entre a Tray e a Kommo, com toda recuperação indo para o Thiago.
Decidido com ele: a primeira mensagem sai pelo robô da etapa, num modelo de
WhatsApp aprovado pela Meta, das 9h às 20h, e o Thiago assume quando o cliente
responde; pedido pago e cancelado vai para o Thiago sem robô; o N8N sai na
virada, cada parte só depois de o portal fazer a mesma coisa.

**Mudou em 19/12/2026, duas vezes.** (1) **Por enquanto, sem robô:** as
etapas novas ficam sem Salesbot e o vendedor manda a primeira mensagem de
cada negócio (são uns 2 por dia). O portal só cria, move e fecha o negócio;
quem mandaria mensagem era o robô. Pôr robô depois é só configurar o
Salesbot da etapa na Kommo. (2) **Não é mais só o Thiago:** a recuperação
entra na fila dos vendedores, um cliente de cada vez para cada um, copiando
o robô de divisão do ECOMM | WHATS, e cada negócio leva uma tarefa para o
vendedor saber que chegou cliente (seção "A fila dos vendedores", abaixo).
A etapa "Thiago em contato" virou "Em contato".

**O que o N8N fazia, lido em 18/12:** cria um negócio a cada carrinho
abandonado no ECOMM | RECUPERAÇÃO, etapa Abandono de Carrinho, com contato
NOVO a cada vez (origem "N8N", tag "Recuperação Cart", campos "Link do
carrinho" e "Produto" 3176760), quase todos com o KDM. Quem manda a mensagem
é o robô da Kommo "Recuperação de carrinho" (70604), em 0h, 12h, 36h e 84h,
inclusive de madrugada. Cancelamento, Pix vencido e reembolso não tinham fluxo.

**Etapas criadas em 18/12** no ECOMM | RECUPERAÇÃO (14094939), entre
"Abandono de Carrinho" e "Pedido Aprovado", sem robô e sem negócio:
Carrinho abandonado (116080507), Pix/boleto pendente (116080515), Cartão
recusado (116080523), Pagamento vencido (116080531), Pago e cancelado
(116080539), Segundo contato (116080547) e Em contato (116080555, que se
chamou "Thiago em contato" até 19/12). Os vendedores na Kommo: Kevyn
15113427, Thiago 16073687 e Pedro 16088131.

### Fase 1 (este cartão): a recuperação por tipo

A automação `recuperacao` da 0173 ganhou TIPOS, lidos do pedido de referência
por `tipoDaRecuperacao` (`automacoes-regra.ts`):

| Tipo | Como a Tray mostra |
|---|---|
| Esperando pagamento | `AGUARDANDO PAGAMENTO` (quase nunca fica: 4 em 120 dias) |
| Cartão recusado | cancelado no cartão, sem pagamento (`CANCELADO AUT` é a maioria) |
| Pix ou boleto vencido | cancelado no Pix, no boleto ou sem meio, sem pagamento |
| Pago e cancelado | cancelado COM data de pagamento (7 em 120 dias) |

**A Tray não tem status de reembolso.** O pedido pago e cancelado depois é o
mais perto disso; a nota do negócio manda conferir o estorno na Tray e na
Appmax antes de chamar.

- **Etapa por tipo** em `kommo_automacoes.etapas` (chaves `pendente`,
  `cartao`, `vencido`, `pago_cancelado`), escolhida na tela. Tipo sem etapa
  cai na etapa geral (`etapa_id`); pago e cancelado só entra com etapa
  própria, porque não pode nascer na etapa do robô de "termine o pagamento".
- **Pago e cancelado é outra lista** (`recuperacao_pago_cancelado` em
  `kommo_avisos_candidatos`), um negócio por pedido (chave
  `recuperacao:pago_cancelado:<pedido>`), fora da trava de um negócio por
  cliente a cada 30 dias. Sai da recuperação comum, que antes o contava como
  "não pagou", e sai quando o cliente pagou outro pedido desde duas horas
  antes. **Ele cria mesmo com outro negócio aberto do cliente no funil**
  (`mesmoComAberto`): desistir ali gastaria o caso para sempre, e o registro
  diz qual negócio já estava aberto. Na rodada ele vai na frente dos casos
  comuns, porque divide com eles o teto da rodada e o da hora.
- **A lista de campos da Kommo que não vem não perde o caso:** o negócio sai
  sem os campos, com a nota, e o registro diz que os campos ficaram de fora.
- **O negócio leva o que o N8N não levava:** o responsável (da fila dos
  vendedores, desde 19/12), uma tarefa para ele, o nome com o tipo e o pedido, os campos Pedido Tray, Produto (o
  3176760, pelo número: a Kommo tem dois campos "Produto"; `camposParaKommo`
  aceita `#<id>`), Loja (E-commerce) e Método de pagamento (Pix ou "Pagamento
  com cartão"; boleto fica vazio, a Kommo não tem a opção), as tags "Painel
  JK", "Recuperação" e a do tipo, e uma nota com o motivo, o status, o meio, o
  valor, os itens, as tentativas e o que fazer.
- **Só das 9h às 20h** (`HORARIO_DA_RECUPERACAO`, premissa), na rodada: fora
  disso o caso continua candidato e sai na primeira rodada da manhã.
- O caminho de escrita é o mesmo (`escrever.ts`): o criar negócio comum
  passou a ler os campos da Kommo e a deixar a nota, como o do balcão.

**Ensaio no banco (desfeito), com a recuperação ligada de mentira há 14
dias:** 28 casos (quase todos cartão recusado, alguns Pix vencido, dois
esperando pagamento) e um pago e cancelado; etapa de tipo em ganho ou de outro
funil é recusada (`etapas_tipo`). A 0261 foi aplicada em 18/12 com a
automação desligada; o código antigo ignora o que ela acrescenta.

**Não conferido:** um negócio de verdade criado na Kommo (a automação está
desligada) e a tela com sessão de verdade (conferida na demonstração, no
computador e em 375 px).

**Atenção ao ligar:** a regra "não cria se o cliente já tem negócio aberto
naquele funil" continua valendo para a recuperação comum. Enquanto os negócios do N8N (Abandono de
Carrinho, todos abertos) estiverem no mesmo funil, o cliente que tem um deles
não ganha o negócio de recuperação. É isso que a virada resolve.

### Fase 2: o negócio anda, fecha sozinho, e o pós-venda cria (0262)

Decidido com o Erick em 18/12/2026. Tudo pela rodada de dez em dez minutos,
das 9h às 20h, só para o negócio que a recuperação comum criou (o pago e
cancelado fica com o vendedor que o recebeu, sem seguimento) e que segue aberto no funil dela
(`recuperacao_seguimento` em `kommo_avisos_candidatos`; a conta é
`decidirSeguimento`, pura):

- **Segundo contato:** no dia seguinte (dia de São Paulo), o negócio que
  continua na etapa onde nasceu vai para `etapas.segundo` (escolhida na
  tela; vazia, não anda), com uma tarefa para o responsável de agora chamar
  de novo. Sem robô (19/12), é só lembrete; com robô, ele mandaria a segunda
  mensagem.
- **Ganho:** o cliente pagou um pedido desde duas horas antes da tentativa.
  Fecha como ganho, de qualquer etapa aberta, com o valor e o Pedido Tray do
  pedido pago. Quem conta a venda é a regra da última assistência
  (`prospeccao_contato_antes`) olhando só DEPOIS de o negócio nascer:
  - alguém conversou (mensagem de uma pessoa na Kommo ou "falei/vendeu" na
    lista do dia) e tem usuário na Kommo: o negócio passa para o nome dessa
    pessoa (tag "Recuperado"), e a rodada de vendas (cartão 47) marca o
    pedido como venda dela;
  - ninguém conversou: **ganho vazio** (tag "Ganho vazio"). Fecha como
    ganho e não conta como venda de ninguém: `kommo_vendas_candidatos`
    ignora o negócio que tem a escrita `recuperacao:ganho_vazio:<negócio>`
    (em qualquer estado, porque a escrita nasce antes de a Kommo mudar).
    Quem ajudou por fora da Kommo marca a venda em Pedidos do site.
  O ganho **não fecha sem o campo Pedido Tray**: sem ele, a rodada de vendas
  registraria o valor como venda por fora e o dinheiro contaria duas vezes.
- **Perdido:** `DIAS_PARA_PERDER` (7, premissa) sem pagar e sem conversa,
  fecha como perdido com o motivo "Sem retorno" (achado pelo nome em
  `kommo_motivos_perda`).
- **Negócio que uma pessoa levou para outra etapa** (Em contato) não
  anda nem perde sozinho, e com conversa registrada também não. A escrita
  lê o negócio na Kommo antes e desiste se a etapa mudou
  (`motivoParaNaoSeguir`).
- No registro, o seguimento é `mover_negocio`, com as chaves
  `recuperacao:segundo:`, `recuperacao:ganho:`, `recuperacao:ganho_vazio:` e
  `recuperacao:perdido:` mais o número do negócio. Um fechamento por
  negócio: com qualquer escrita de fechamento, o negócio sai da lista.
- Ordem na rodada: pago e cancelado, depois o seguimento, depois os casos
  novos (os três dividem o teto da rodada e o da hora).

**Pós-venda cria o negócio do pedido pago** (o que o N8N faz hoje: 53
negócios em duas semanas, sempre com contato novo e sem o pedido). Com
`etapas.criar_em` escolhida (Lançamento), cada pedido pago depois de ligar
ganha um negócio no ECOMM | PÓS VENDAS, no contato que já existe, com
Pedido Tray, valor, Produto, Loja e Quantidade de produtos (chave
`pos_venda:criar:<pedido>`; um por pedido, mesmo com outro negócio aberto do
cliente). O negócio é achado depois pelo Pedido Tray (`do_pedido`), e é ele
que anda pelos marcos. Sem `criar_em`, o pós-venda continua como antes.
**Ligar no mesmo dia em que o N8N parar**, senão o pedido ganha dois negócios.

**Ensaio no banco (desfeito):** com a recuperação e o pós-venda ligados de
mentira, dois negócios de teste vieram no seguimento (um com o pedido pago,
um sem pagar havia 8 dias), o motivo "Sem retorno" veio pelo nome, 17
pedidos pagos de dois dias para o pós-venda criar, etapa errada recusada
(`etapas_tipo`, `criar_em`), e um negócio ganho de verdade que voltava a ser
candidato a venda sumiu da lista ao ganhar a escrita de ganho vazio. A 0262
foi aplicada em 18/12 com tudo desligado.

### A fila dos vendedores (19/12, 0263)

Pedido do Erick: "os leads que chegarem vão um de cada vez pra cada um dos
vendedores, vai ter fila", copiando o robô "Fila de vendedores | E-commerce"
(a tabela de horários lá em cima). Na tela, o responsável da recuperação
ganhou a opção **Fila dos vendedores**: quem está na fila (a vez anda na
ordem da lista), quem trabalha no sábado, para quem vai o fora do horário e
o funil dono. Guardado em `kommo_automacoes.fila`; com a fila, o
`responsavel_id` fica vazio. A conta é `escolherVendedor` (pura), chamada
pela escrita na hora de criar, com o contato e os negócios lidos AGORA na
Kommo, nesta ordem:

1. **Contato interno** ("Contato interno" = Sim): não abre negócio.
2. **Negócio aberto no funil dono** (o ECOMM | WHATS) com um vendedor da
   fila: fica com ele, em qualquer horário. Não gasta a vez.
3. **Campo "Vendedor" do contato** (Kevyn, Thiago ou Pedro, comparado pelo
   nome do usuário na Kommo): fica com ele. Não gasta a vez.
4. **A vez**, pelo relógio de São Paulo (`vezDaFila`): seg a qui até 18h, sex
   até 17h e a madrugada são a fila; sábado até 17h é a fila sem quem não
   trabalha no sábado; o resto é o do fora do horário (sem ele escolhido, a
   fila continua). A vez anda a partir de quem pegou o último
   (`kommo_fila_vez`, só a chave de serviço, por `kommo_fila_ultimo` e
   `kommo_fila_marcar`), e só anda quando o negócio foi criado pela vez.

Como a recuperação só escreve das 9h às 20h, na prática a madrugada não
acontece, e o que chega de noite entra às 9h, na fila da manhã.

**A configuração combinada em 19/12 (sem o Kevyn):** na fila, Thiago
(trabalha no sábado) e Pedro (não trabalha no sábado); fora do horário,
Thiago; funil dono, ECOMM | WHATS. Fica igual aos leads que chegam: segunda
a sexta no horário, Thiago e Pedro; sábado e domingo, Thiago.

**A tarefa:** todo negócio novo da recuperação leva uma tarefa de follow-up
para o responsável, com prazo de 1 hora (`PRAZO_DA_TAREFA_MIN`), e o
segundo contato leva outra para quem cuida do negócio naquela hora. É assim
que o vendedor fica sabendo, já que não tem robô. Tarefa que falha não
desfaz o negócio: o registro diz. O registro também diz para quem foi e por
quê ("Para Thiago, pela vez da fila.").

**Ensaio no banco (desfeito):** a fila válida salva com a ordem, o sábado e
o fora do horário, e zera o responsável fixo; vendedor inativo ou fila vazia
são recusados (`fila`); sessão de vendedor não salva; a vez só roda com a
chave de serviço. A 0263 foi aplicada em 19/12 e a automação segue
desligada. **Não conferido:** um negócio de verdade criado pela fila, e se o
app da Kommo no celular avisa a tarefa nova na hora.

### A virada, parte 1 (21/12)

Pedido do Erick: "jogar tudo pro painel". Feito no mesmo dia:

- **O código entrou no ar** (calangopro/jk-portal#273) e a **recuperação de
  pedidos foi ligada** às 11h24, no nome do Erick, pela tela: funil ECOMM |
  RECUPERAÇÃO, uma etapa por tipo (Pix/boleto pendente, Cartão recusado,
  Pagamento vencido, Pago e cancelado), segundo contato na etapa Segundo
  contato, espera de 60 minutos, teto de 10 por hora, e a fila combinada
  (Thiago, que trabalha no sábado, e Pedro; fora do horário, Thiago; funil
  dono, ECOMM | WHATS). Antes de ligar, conferido na Kommo que nenhuma etapa
  nova tem Salesbot.
- **O N8N NÃO saiu**, de propósito: o carrinho abandonado (sem pedido) só ele
  pega, porque a rota `/carts` da Tray ainda não foi liberada para o
  aplicativo (fase 3). Cortar agora pararia a recuperação de carrinho
  (31 negócios em 7 dias). Pelo mesmo motivo o "criar" do pós-venda segue
  desligado: o N8N ainda cria o negócio do pedido pago.
- **Os negócios de carrinho do N8N deixaram de nascer sem dono.** Na etapa
  "Abandono de Carrinho" entraram três gatilhos "quando criado nesta etapa",
  com os mesmos horários do ECOMM | WHATS: no horário de dia de semana, o
  robô "Fila de vendedores | Thiago e Pedro (sem Kevyn)"; à noite, no fim de
  semana e no sábado até 17h, o "Fora do horário | Thiago". O robô que manda
  a mensagem do carrinho ("Recuperação de carrinho") passou a rodar 5
  minutos depois de o negócio nascer, para os dois robôs não rodarem juntos
  no mesmo negócio.
- **Os 31 negócios de carrinho dos últimos 7 dias** (de 14/12 em diante, no
  nome da KDM) passaram para o Thiago, a pedido do Erick, só trocando o
  responsável (a etapa não mudou, então nenhum robô rodou), cada um com uma
  tarefa para o dia.
- **Ficou para decidir:** os negócios de carrinho mais antigos que seguem
  abertos (528 da KDM, 57 do Kevyn, 53 do Pedro e 53 do Thiago, medidos em
  21/12). Enquanto estiverem abertos no funil, o cliente que tem um deles
  não ganha o negócio de recuperação do painel.

**O primeiro dia (21/12), medido em 22/12:** 41 negócios de recuperação
estavam com vendedor (os 29 dos 31 antigos, 11 carrinhos novos do N8N e o
primeiro do painel). Nenhum dos 32 com tarefa teve a tarefa concluída, e só
um cliente recebeu mensagem de uma pessoa pela Kommo (o que respondeu ao
robô, 39 minutos depois). O primeiro negócio do painel, o pedido 12479
(R$ 1.224,70 no Pix), não foi chamado e a Tray cancelou o pedido sozinha às
4h33 de 22/12. O único "ganho" (82919850) foi do cliente que já estava
comprando com o Pedro no ECOMM | WHATS (R$ 474 por fora, no negócio
82894884); fechar também o carrinho como ganho gerou uma segunda venda por
fora de R$ 50 no mesmo cliente. Uma cliente pagou sozinha o carrinho
(pedido 12483, R$ 594,90), e quatro negócios de carrinho seguem abertos de
clientes que já pagaram (o N8N não fecha). O N8N também abriu um carrinho
(82920584) para o mesmo cliente do negócio do painel.

### O que falta (fases seguintes do cartão)

1. **Fase 3:** carrinho abandonado pela API da Tray (`/carts`), depois do
   chamado que libera a rota para o aplicativo (ela não estava nas sete da
   homologação). O carrinho traz e-mail e não telefone.
2. **Virada:** tirar o acesso da Conversity na Kommo e na Tray, desligar o
   robô "Recuperação de carrinho", ligar o "criar" do pós-venda no mesmo
   dia, e os negócios antigos do N8N (os dos últimos 7 dias para o Thiago, o
   resto perdido "Sem retorno"; decidido em 18/12, antes da fila: confirmar
   na virada se esses também entram na fila), com confirmação antes de mexer
   em massa.
3. **Da JK:** nada antes de ligar, porque as etapas novas ficam sem robô
   (decisão de 19/12). Conferir só que nenhuma delas tem Salesbot ligado.
   Se um dia quiserem robô: os modelos de WhatsApp (aprovação da Meta) e o
   Salesbot de cada etapa.
