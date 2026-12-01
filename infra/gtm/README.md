# GTM do site (GTM-WWT3T789)

O contêiner é o **mesmo da loja Tray**. Tudo que mudar aqui vale para a loja e
para o portal ao mesmo tempo. Conta do GTM: **JK ALIANÇAS (6221062229)**,
contêiner "WEB - ECOMMERCE - OFICIAL" (217728559).

Levantado em 24/09/2026 a partir da exportação do espaço de trabalho 27 (versão 24).
A versão 25 (25/09/2026) pôs o pixel do Meta no portal e na bio.

## A versão no ar, e a armadilha da "mais recente"

No ar desde 13/11/2026, 15:41: **versão 30**, "Coletor de origem do portal em
todas as paginas e na compra (Filipe)". É a 26 mais uma etiqueta.

| Versão | Estado | Nome | Quem |
|---|---|---|---|
| **30** | **Ativa e mais recente** | Coletor de origem do portal em todas as páginas e na compra | Filipe, 13/11 15:41 |
| 29 | Base da 30, nunca publicada | Restored_26 (cópia da 26) | 13/11 15:36 |
| 28 | Fora do ar | Suporte a document.write nas tags com nonce (Conversity) | marcela.campello, 26/09 14:42 |
| 27 | Fora do ar | Nonce do checkout nas tags de HTML (Conversity) | marcela.campello, 26/09 14:37 |
| 26 | Estava ativa até 13/11 | Google Ads: corrige ID e rótulo da conversão + exceção de pagamento recusado (Conversity) | marcela.campello, 26/09 14:48 |

**O que aconteceu, para não repetir.** A Conversity publicou a 27 e a 28 em
26/09 para fazer as tags de HTML rodarem no fechamento da compra e, seis
minutos depois da 28, voltou para a 26. O motivo da volta não está escrito no
contêiner. Ficou assim por sete semanas: a versão ATIVA (26) não era a MAIS
RECENTE (28).

Todo espaço de trabalho nasce da versão mais recente, não da ativa. O espaço
34 mostrava "Alterações: 0" e mesmo assim diferia do que estava no ar (4 tags
de HTML alteradas e uma variável a mais). Publicar "só uma etiqueta" teria
levado junto as duas versões desfeitas.

O conserto, feito em 13/11 com o sim do Filipe: na aba Versões, menu da 26,
**"Definir como a versão mais recente"**. Isso cria uma cópia (a 29,
"Restored_26") sem publicar nada, e o espaço de trabalho pede para ser
atualizado. Só então a etiqueta nova foi criada e publicada como 30. A 27 e a
28 continuam no histórico: se a Conversity quiser retomar o nonce, refaz por
cima da 30. Para desfazer o conserto, o mesmo botão na 28.

**Antes de qualquer publicação, abrir a aba Versões e conferir se a "Ativa" é
a "Mais recente".** Se não for, parar e falar com o Filipe.

A aba Versões só abre pelo clique na aba; o endereço direto cai na lista de
contas. A exportação da 26, tirada antes de mexer, está em
`~/Downloads/GTM-WWT3T789_v26.json` (44 tags, 42 acionadores, 172 variáveis
mais 27 embutidas).

A versão 26 também mudou a conversão de compra do Google Ads no GTM: trocou o
`AW-AW-16750399342` pelo ID e pelo rótulo certos. Conferido em 16/11 que a
compra é contada uma vez só (seção "Google Ads e Meta, conferidos em 16/11").

### O fechamento da compra tem política de segurança de conteúdo

O carrinho e o fechamento (`/checkout/...`) saem com
`Content-Security-Policy` em metatag: `script-src 'self' 'unsafe-eval'
'nonce-...'` mais uma lista de domínios. Script escrito dentro de uma tag de
HTML (inline) não roda lá sem o nonce, que é o que a 27 e a 28 tentaram
resolver. Script carregado do próprio domínio roda, por causa do `'self'`.

## Como a medição está dividida

| Ferramenta | Loja | Portal (`/guias` e `/bio`) |
|---|---|---|
| GA4 (G-9V89YVR635) | integração nativa da Tray, fila `dataLayerGa4` | carregado pelo código (`Medicao.tsx`), fila `dataLayerGa4` |
| Google Ads (AW-16750399342) | GTM: é a ÚNICA fonte da compra (a Tray não manda nada ao Google Ads) | GTM (só remarketing) |
| Pinterest (2612456931453) | GTM | GTM |
| Meta Pixel (364357034958645) | integração "Facebook e Instagram" da Tray, ligada pelo login do Facebook (navegador e API de Conversões); as tags do GTM estão pausadas e sem ID (`0000`). **O pixel do navegador da loja só liga se o envio pelo servidor da Tray der certo** (ver 16/11) | GTM, pasta "🟡 JK Portal /guias", só em `/guias` e `/bio` |

**Nunca despausar as tags da pasta "🟠GA4 V4COMPANY".** O GA4 já chega pelos
dois lados sem o GTM. Ligar aquelas tags contaria cada visita duas vezes.

## Google Ads e Meta, conferidos em 16/11/2026

Diagnóstico só de leitura, pedido pelo Filipe ("o que tem causado erros no
Google Ads em marcação"). O relatório inteiro, com os números, fica fora do
git, em `entregas/marcacao-google-ads-e-meta.md`.

**Google Ads: a etiqueta de compra está certa.** No `gtm.js` publicado existe
uma etiqueta de conversão só, a "Acompanhamento de conversões do Google Ads":
conversão `16750399342`, rótulo `j5D-CJyNnpwcEO6em7M-`, valor
`ecommerce.purchase.actionField.revenue`, moeda `BRL`, número do pedido
`ecommerce.purchase.actionField.id`, acionador `purchase` e a exceção de
pagamento recusado. Esse rótulo é o da única ação principal de compra da conta,
que se chama "Conversão automática tray - Não Remover (1776189228867)": o nome
engana, quem alimenta é o GTM. No carrinho e no fechamento não há código nativo
da Tray para o Google.

Os alertas de "Configuração incorreta" no Google Ads não são da etiqueta:

- a ação antiga do app da Tray, "Conversão automática Tray - Não remover
  (1729622898665)", rótulo `btMMCPmMuuAZEO6em7M-`, secundária, que ninguém
  manda desde a versão 26 ("Conversion has not received tag pings in the last
  7 days");
- as metas "Lead telefônico", "Download" e "Leads de mensagens", marcadas como
  padrão da conta sem nenhuma ação principal.

Nenhuma das duas conta compra a mais.

**O que infla os números não é etiqueta.** O `purchase` da Tray sai quando o
pedido é CRIADO, e a exceção só barra o cartão recusado que aparece na mesma
tela. Pix e boleto não pagos e o cartão que cai depois contam como compra,
no Google e no Meta.

**Meta: a loja parou de mandar eventos em 15/11, entre 16h e 17h.** A
integração da Tray (`facebook-conversion.js`) manda cada evento primeiro para o
servidor dela (`/mvc/store/facebook_conversions/event/send`, que repassa para a
API de Conversões) e **só inicia o pixel do navegador se esse envio der
certo**. Desde o corte o servidor responde 400, erro 190 do Meta ("The access
token could not be decrypted"), e `/nocache/facebook-info.php` traz
"Error validating application. Application has been deleted.": o aplicativo
do Meta que a integração usa foi apagado. Sem ele, a loja não manda nada ao
Meta, nem pelo navegador. O PageView que segue chegando ao pixel é o do portal
e da bio, pelo GTM.

**A falha é da Tray, não da JK.** Na noite de 16/11, 15 lojas Tray públicas
com essa integração (cada uma com o próprio pixel, várias anunciando no Meta
naquela hora) davam exatamente o mesmo erro, conferido no navegador e por
chamada direta sem cookie a `/nocache/facebook-info.php`. Nenhuma loja com a
integração funcionando foi encontrada. O script da Tray
(`facebook-conversion.js`) não muda desde 27/08, então a quebra é do servidor
da Tray ou do aplicativo dela no Meta. Não houve mudança no conjunto de dados da JK nesse dia (o histórico do
Gerenciador de Eventos não tem nada em 15/11). A integração não usa token
colado: ela é ligada em "Marketing, Facebook e Instagram" pelo login do
Facebook, escolhendo portfólio, página, Instagram, catálogo, conta de anúncios
e pixel. O conserto é da Tray (chamado), e só ela diz se a loja precisa
reiniciar a integração depois. **Não desativar nem refazer a integração por
conta própria**: ela também carrega o catálogo e a loja do Facebook e do
Instagram, e a própria Tray avisa que remover tira os produtos.

**Não ligar as tags da pasta "🔵FACEBOOK V4 COMPANY" para cobrir o buraco**:
quando a Tray voltar, a loja passaria a mandar tudo em dobro. Uma ponte pelo
GTM só serve se disparar APENAS quando o pixel da Tray não iniciou. Para
conferir a volta, na home da loja: o console sem "Couldn't send event",
`/nocache/facebook-info.php` sem `authentication_error`, e
`fbq.getState().pixels` com o pixel.

**Não existe GTM de servidor ligado à loja.** A conta do GTM tem só dois
contêineres de site (`GTM-WWT3T789` e o antigo `GTM-NWWGSTGS`, que não está na
loja), o Meta só recebe do navegador e da "API de Conversões via Tray", e o
endereço `track.jkaliancas.com.br` (registro de DNS de agosto, época da V4)
aponta para uma máquina do Google Cloud que responde "404 page not found" para
tudo, sem certificado válido. O único sinal de servidor fora da Tray foi o
evento personalizado `CompraPaga` (39 eventos de 18/10 a 02/11, depois parou),
com a conversão personalizada "Compra Paga"; quem mandava não aparece no Meta.

## O que o portal manda para o `dataLayer`

```js
{ event: "clique_whatsapp", destino: "guarulhos", posicao: "conteudo",
  url: "https://wa.me/...", origem: "/lojas/guarulhos" }
```

| Evento | Quando |
|---|---|
| `clique_whatsapp`, `clique_telefone`, `clique_rota`, `clique_waze` | Contato com uma loja física, no site ou na bio. `destino` é o slug da unidade |
| `clique_produto` | Qualquer link para a loja online. `destino` é o produto ou o lugar do link |
| `clique_loja`, `clique_guia` | Chamada para ação no corpo do guia |
| `clique_link` | Link da bio que não vai para a loja nem para o WhatsApp. `destino` é o rótulo |
| `jk_captura_aberta`, `jk_captura_enviada`, `jk_grupo_clique` | Formulário de captura da bio. MESMOS nomes do tema da loja, então uma tag de Lead montada para a loja vale para a bio sem nada a mais. Vêm com `jk_origem: "bio"` e `jk_campanha`, nunca com nome, telefone ou e-mail |

Os eventos de e-commerce da bio (`view_item_list`, `select_item`) vão só para
o GA4, **de propósito fora do `dataLayer`**: o contêiner é o da loja, e uma tag
de loja escutando nome de e-commerce contaria a mesma conversão duas vezes.

`posicao` é `cabecalho`, `rodape` ou `conteudo`. Nenhum desses nomes colide com
as 80 variáveis de camada de dados que o contêiner já tinha (conferido).

## Regras da casa para mexer neste contêiner

Vêm do Trello (quadro "🧠 JK Alianças | ADM") e valem para qualquer pessoa ou IA:

- **Uma mudança lógica por versão**, com o nome da versão dizendo qual é.
- Antes: exportar a versão no ar. Depois: Visualizar, conferir no destino
  (Pinterest, Google Ads...) e registrar um cartão na lista **RELATÓRIO DE
  MUDANÇAS**, com o "para voltar".
- Importação de arquivo: sempre **Combinar**, nunca "Substituir" (que é a
  opção marcada de fábrica e apaga o espaço de trabalho inteiro). Antes,
  conferir "Alterações no espaço de trabalho: 0", senão a mudança de outra
  pessoa vai junto na publicação.
- Mudança no GTM só com aprovação do Filipe.
- **A compra do Google Ads é a etiqueta do GTM, e só ela.** A regra antiga
  (WM-025, "não corrigir o `AW-AW-16750399342`, a compra que vale é a nativa da
  Tray") venceu em 26/09: a versão 26 corrigiu o ID e o rótulo, e a integração
  nativa da Tray não manda mais nada ao Google Ads. **Não pausar** a etiqueta
  "Acompanhamento de conversões do Google Ads": ela é a ação principal de
  compra de todas as campanhas.
- **Não reconectar o app Google Ads da Tray** (nada de "Comece já" no app)
  sem decidir antes qual fonte fica. Em abril de 2026 ele criou uma ação de
  compra nova; se fizer de novo, serão duas ações principais e a venda conta
  em dobro.
- As "2 atualizações de modelo" que o GTM oferece não foram aceitas de
  propósito.

## O que o portal usa deste contêiner

O que o portal mede para o **orgânico** (visita, clique para a loja, contato
com loja física) vai para o **GA4 direto**, pelo código, sem GTM. O GTM já
carrega no portal e já faz sozinho:

- **Pinterest**: a tag base e o Page Visit rodam em todas as páginas do
  domínio, `/guias` incluído. Quem lê as dicas já entra no público do
  Pinterest (público por URL que contenha `/guias`).
- **Google Ads**: o remarketing roda no portal com o ID certo (desde a versão
  26), e a conversão de compra só dispara no evento `purchase` da loja. Para
  público do Google Ads com quem
  leu o portal, o caminho é um público do GA4 ("visitou /guias"), que passa
  para o Google Ads pelo vínculo entre os dois.

Foi testado e descartado um evento `lead` do Pinterest: o anúncio do Pinterest
leva para a loja, não para o portal, e o evento não servia às campanhas.

## Coletor de origem na loja

**Publicado em 13/11/2026, 15:41, na versão 30.**

O portal anota de onde cada visita chega (`docs/origem-do-pedido.md`). Nas
páginas do portal o script entra pelo código. Na loja, quem carrega é o GTM,
porque é ele que roda em todas as páginas, carrinho e fechamento incluídos.

Uma etiqueta, na pasta "🟡 JK Portal /guias" (o registro dela é
`coletor-de-origem.json`; foi criada à mão na tela, não importada):

| Tipo | Nome | O que faz |
|---|---|---|
| Tag (HTML personalizado) | JK Portal - Coletor de origem | `<script async src="/guias/o.js?v=2"></script>`, uma vez por evento, em dois acionadores que já existiam: "All Pages" e "EasyCheckout_OrderPlaced" (o evento `purchase`) |

O que ela faz: carrega um arquivo do próprio domínio, que manda ao portal o
endereço da página, o site anterior, a sessão da Tray e, na compra, o número
do pedido. **Não manda evento para Meta, Google, Pinterest nem GA4**, então não
mexe em conversão nenhuma e não conta nada em dobro. Não lê formulário, nome,
telefone nem e-mail.

**Por que dois acionadores.** O fechamento da compra não recarrega a página a
cada passo, então o "All Pages" de lá dispara muito antes de existir pedido. No
evento de compra a etiqueta dispara de novo; o arquivo percebe que já rodou e
só confere o número do pedido, que a Tray põe em
`ecommerce.purchase.actionField.id`.

**Por que roda no fechamento**, onde as tags de HTML da Conversity eram
barradas: a política de segurança de lá barra script escrito dentro da tag e
aceita script do próprio domínio. Esta etiqueta só tem um `src` do próprio
domínio. "Suporte para document.write" fica desmarcado.

**O `?v=2` é o mesmo número de `VERSAO_DO_COLETOR`** em
`src/components/analytics/Coletor.tsx`. O arquivo tem cache de uma hora, então
correção comum chega sozinha. Só se troca o número (aqui e lá) quando a
correção não pode esperar.

Nas páginas do portal a etiqueta também dispara, e o arquivo, por já ter
rodado, só confere se há algo novo para mandar.

Conferido no ar em 13/11: na home e no carrinho o script rodou sozinho,
carregado pelo GTM. Dois minutos depois da publicação o banco já tinha 5
sessões da loja e 2 chegadas do Google Ads com o código da campanha
reconhecido. **Falta ver um pedido de verdade chegar** em `origem_pedidos`.

Para voltar: pausar a etiqueta e publicar, ou publicar a versão 26. O arquivo
`/guias/o.js` continua no ar sem ser carregado por ninguém na loja.

## Meta Pixel no portal e na bio

O pixel do Meta só existia na loja, porque quem instala é a Tray. Sem ele no
portal, quem lê as dicas ou abre a bio e não segue para a loja não entrava nos
públicos do Instagram e do Facebook, e o Meta não via os contatos com as lojas
físicas.

**Estado:** publicado em 25/09/2026, 0h12, como versão **25** ("25 - Portal /guias e
/bio: Meta Pixel (PageView, Contact, FindLocation) (Filipe)"). Conferido no ar
em 25/09: PageView na bio e no site de dicas, inclusive na troca de página sem
recarregar; Contact e FindLocation com `content_name` da loja; na loja, nenhum
evento do Meta saindo pelo GTM.

**Pendente, e é da bio, não do pixel:** a bio nova manda ao GA4
`instagram / social / link_na_bio`, e o link antigo da página do RD mandava
`Link da Bio do RD Station / social / CTA no Link da Bio`. A série antiga para
em 24/09. E os links da bio para a loja vão sem etiqueta, então o pedido na
Tray chega sem origem. Decisão em aberto no Trello (card "Bio nova sem a UTM
antiga").

Fica na pasta **"🟡 JK Portal /guias"** do contêiner, a partir de
`portal-meta.json`:

| Tipo | Nome | O que faz |
|---|---|---|
| Variável | JK Portal - Pixel Meta | `364357034958645`, o pixel da JK (o mesmo da Tray) |
| Variável | JK Portal - destino | Slug da loja, do `dataLayer` |
| Acionador | JK Portal - Páginas /guias e /bio | Visualização de página com `Page Path` casando `^/(guias\|bio)(/\|$)` |
| Acionador | JK Portal - Contato com loja | `clique_whatsapp` ou `clique_telefone` |
| Acionador | JK Portal - Rota para loja | `clique_rota` ou `clique_waze` |
| Tag | JK Portal - Meta PageView | PageView só no portal e na bio. As trocas de página sem recarregar o próprio pixel registra |
| Tag | JK Portal - Meta Contact (WhatsApp e telefone) | Evento padrão Contact, com `content_name` = slug da loja |
| Tag | JK Portal - Meta FindLocation (como chegar) | Evento padrão FindLocation, com `content_name` = slug da loja |

**Por que a bio está no acionador:** o link divulgado é
`jkaliancas.com.br/bio`, servido pelo Worker sem o endereço mudar, então o
caminho que o GTM enxerga é `/bio`, não `/guias/bio`. Com "começa com /guias"
justamente quem chega do Instagram ficava fora do pixel. A Tray não serve nada
em `/bio*` (a rota inteira é do Worker) nem em `/guias`, e o `(/|$)` impede que
um `/biografia` qualquer case.

Sem correspondência avançada e sem dado pessoal. O modelo "Facebook Pixel"
aparece como "Modificado" na importação, mas o comparador do GTM confirma "As
duas versões são idênticas".

### Por que o MESMO pixel da loja

Decisão do Filipe em 24/09. Um pixel só quer dizer um público só: a pessoa que
lê um guia e depois visita a loja é a mesma pessoa para o Meta, e qualquer
recorte ("leu o portal", "leu e não comprou") sai por regra de URL, sem juntar
dois conjuntos de dados.

A consequência, que precisa ser conhecida: quem visita o portal ou a bio entra
em todo público "todos os visitantes do site" deste pixel. Em 24/09 isso
alcançava o `[BB] Page View 90d`, que estava na campanha ativa **[KCM] Direct
Sales$100**, nos dois conjuntos de remarketing ("Qualquer Interação IG | SITE
[EXCL. Purchase30d]"). Na data o efeito era nulo: o portal tinha 16 cliques
orgânicos em 28 dias, contra mais de 336 mil PageViews da loja no pixel no
mesmo período, e quem sai do portal para a loja já entrava pelo pixel da Tray.
Público que ganha gente não reinicia aprendizado; só edição do conjunto
reinicia.

**Não duplica:** conferido no ar em 24/09, a loja tem o pixel da Tray e o
portal e a bio tinham o GTM sem pixel nenhum; as 9 tags antigas de Facebook do
contêiner estão pausadas e com ID `0000`; Contact e FindLocation só nascem dos
`clique_*`, que só o portal e a bio enviam. Nenhuma tag do portal manda
evento de e-commerce. No Gerenciador de Eventos, em 24/09, o único evento usado
por conjunto de anúncios era a Compra, e não havia conversão personalizada.

A regra "não ligar Meta pelo GTM" do Trello foi escrita para a loja, onde a Tray
já instala o pixel e o GTM duplicaria. No portal não há pixel da Tray.

### Para o gestor de tráfego

**Públicos que já dá para criar** (Públicos, Criar público, Site, conjunto de
dados "Pixel Ecommerce JK Alianças"). Público de site olha até 180 dias para
trás, então pode ser criado a qualquer momento e já nasce com quem visitou
desde que o pixel entrou no portal. Antes disso não existe dado.

| Público | Regra |
|---|---|
| Leitores do portal | Pessoas que visitaram páginas específicas, URL contém `/guias` |
| Visitantes da bio | URL contém `jkaliancas.com.br/bio` |
| Falou com uma loja física pelo portal | Evento `Contact` (dá para refinar por `content_name` = loja) |
| Pediu rota para uma loja | Evento `FindLocation` |

Cuidados:

- **Para tirar o portal de um público "todos os visitantes"**, use "URL não
  contém `/guias`" DENTRO da regra de inclusão. Nunca como exclusão: excluir
  quem visitou `/guias` tira do remarketing quem visitou a loja e também leu o
  portal.
- **Leitor do portal não é todo comprador.** Quem lê "como escolher" ou "anel
  de namoro" está antes da compra; quem lê "como limpar aliança" em geral já
  comprou. Com volume, vale separar por URL de guia.
- **`Contact` do portal é clique no WhatsApp ou no telefone de loja física**,
  não é venda nem lead de formulário. Não use como evento de otimização de
  campanha de venda. Se virar objetivo, que seja em campanha de loja física.
- **Não despausar as tags da pasta "🔵FACEBOOK V4 COMPANY"** nem trocar o
  `0000` pelo pixel da JK: na loja isso duplicaria PageView, ViewContent e
  Compra, que a Tray já manda.
- **Lead da captura (`jk_captura_enviada`)**: ainda NÃO existe tag. Está no
  Trello para o Esquenta (Filipe e Marcela). Na loja o pixel já foi iniciado
  pela Tray, então a tag deve mandar só o evento `Lead` e precisa passar pelo
  Visualizar conferindo que não sai um segundo PageView. Na bio, a mesma tag
  vale sem mudança.

### Conferir e voltar

Conferência no ar: em `/guias/lojas` e em `/bio`, o `fbq` existe e sai um
PageView para `facebook.com/tr`; na home da loja continua só o pixel da Tray,
com um PageView. Dá para ver também no Gerenciador de Eventos, em PageView,
filtrando a URL por `/guias`.

Para voltar: Versões, versão 24, Publicar. Ou pausar as três tags da pasta
"🟡 JK Portal /guias" e publicar. A exportação da versão 24 é
`GTM-WWT3T789_workspace27.json`, de 24/09.

## Pixel do Meta da loja pelo GTM (liga em 01/12)

**Estado em 17/11/2026: preparado em arquivo, NÃO importado e NÃO publicado.**
É a parte do navegador da medição pelo painel (`docs/medicao-pelo-painel.md`):
quando a integração da Tray sair, o pixel da loja passa a ser este, e a parte
do servidor é o envio do painel (cartão "Meta, compra da loja pelo servidor",
em Integrações).

O arquivo é `loja-meta.json`, gerado por script e conferido com dados de
exemplo (o JavaScript de cada variável rodou no Node, o número do evento é o
mesmo do servidor e todas as etiquetas estão pausadas). Importar com
**Combinar** e "Renomear itens em conflito" (nunca Substituir). Entra tudo
numa pasta nova, "🟣 JK Loja Meta (liga em 01/12)":

| Etiqueta (pausada) | Quando | O que leva |
|---|---|---|
| JK Loja Meta - PageView | toda página, menos `/guias`, `/bio`, `/grupo` e `/qrcode` (que têm o pixel do portal) | nada |
| JK Loja Meta - ViewContent | página de produto (`pageCategory` = Produto) | código do produto, nome e preço |
| JK Loja Meta - AddToCart | `jk_add_to_cart` do tema | código, quantidade e valor |
| JK Loja Meta - InitiateCheckout | etapa 1 do fechamento com produtos (o mesmo acionador do Pinterest) | códigos, peças e valor |
| JK Loja Meta - Search | página de busca | o termo buscado |
| JK Loja Meta - Purchase | `purchase` com número de pedido | códigos, peças, valor e o número do pedido, com ID do evento `pedido-{{OrderID}}` |

**O ID do evento da compra é o que evita compra em dobro.** O painel manda a
mesma compra pelo servidor com `pedido-<número>` (`idDoEvento` em
`src/lib/meta/compra.ts`), e o Meta junta as duas. Mudou um lado, muda o outro.

**O código do produto é o da Tray**, o mesmo `g:id` do catálogo: na página do
produto 47 o `dataLayer` traz `idProduct: "47"` (conferido em 17/11). O do
carrinho, do fechamento e da compra vem do mesmo campo `id` que o Pinterest já
usa, e precisa ser conferido no Visualizar no dia (no Meta, "Eventos de teste"
mostra os `content_ids`).

**A compra do cartão recusado NÃO é barrada aqui**, ao contrário do Google: o
servidor manda a Purchase de todo pedido criado e não sabe do recusado, e uma
compra que só chega pelo servidor conta do mesmo jeito. No Meta, Purchase é
"pedido criado", como era na Tray; o pago é a `CompraPaga`, que só sai do
servidor. Quem quiser otimizar por venda paga troca o evento da campanha.

**Usa variáveis que já existem no contêiner** e não estão no arquivo:
`OrderData`, `OrderID`, `transactionTotal`, `JK CHK - produtos`,
`JK CHK - valor`, `JK ATC - dados`, `JK ATC - valor`, `dtl - idProduct`,
`dtl - nameProduct`, `dtl - priceSell`, `dtl - siteSearchTerm`,
`dtl - pageCategory`, `dtl - step - checkout` e `Event ID`. Se alguma tiver sido
apagada ou renomeada, o Visualizar mostra a etiqueta sem o valor.

Sem correspondência avançada no navegador (o e-mail e o telefone vão pelo
servidor, em SHA-256). Ligar isso é decisão à parte, junto da política de
privacidade.

### No dia

1. Aba Versões: a ativa precisa ser a mais recente.
2. **O pixel da Tray desligado antes.** Ela gera números de evento próprios: com
   os dois ligados, cada PageView, ViewContent e compra conta duas vezes. Para
   conferir, na home da loja: nenhum `facebook-conversion.js` iniciando o pixel
   (`fbq.getState().pixels` vazio antes do GTM) e o
   `/nocache/facebook-info.php` sem pixel.
3. Importar `loja-meta.json` num espaço de trabalho novo, despausar as seis
   etiquetas, Visualizar na loja: um PageView por página, ViewContent no
   produto, AddToCart, InitiateCheckout e, numa compra de verdade feita por
   alguém da casa, a Purchase com `pedido-<número>`.
4. Publicar com o cartão no RELATÓRIO DE MUDANÇAS, como manda a regra da casa.
5. Em Integrações, o envio do servidor em teste, conferir em Eventos de teste
   que a compra chega dos dois lados com o mesmo número e aparece como
   desduplicada, e só então ligar.

**Para voltar:** pausar as seis etiquetas da pasta e publicar.

## Espaços de trabalho

O GTM gratuito dá **3** espaços. O "Default Workspace" não some: apagado, o GTM
cria outro na hora, e ele também é recriado a cada publicação. O "Recuperaçao"
(vazio, de abril, da época das versões "Restored") foi apagado em 24/09.

## Opcional, depois: contato pelo portal como conversão no Google Ads

Duas formas, e a primeira é mais simples:

- **Importar do GA4.** No Google Ads, Metas → Conversões → Nova ação →
  Importar → Google Analytics 4, escolhendo `clique_whatsapp` e os outros
  contatos (precisam estar marcados como eventos-chave no GA4 antes).
- **Tag no GTM.** Criar a ação de conversão no Google Ads, pegar o rótulo e criar
  uma tag "Acompanhamento de conversões do Google Ads" com `{{ID GOOGLE ADS 1.0}}`,
  esse rótulo e o acionador "JK Portal - Lead loja física".

Nos dois casos, marcar a ação como **secundária**. Como principal, ela passaria
a orientar os lances das campanhas de venda com clique de WhatsApp.

## Grupo de ofertas: página /grupo e Lead do Meta

> **Desde 01/12/2026 (cartão 136), NÃO publicar a Mudança 1 nem a Mudança 2.**
> O portal passou a fazer as duas sem o GTM: carrega o pixel do Meta no
> `/grupo` com PageView (`src/lib/bio/pixel-do-meta.ts`, só quando ninguém
> carregou antes) e manda o Lead pelo navegador na bio e no grupo, com o
> `jk_event_id` como ID do evento (`medirCapturaEnviada` em
> `src/lib/bio/medicao.ts`). Publicar a Mudança 1 faria o PageView do /grupo
> contar dois; importar o `portal-grupo.json` mandaria um segundo Lead pelo
> navegador. O motivo: a campanha do grupo virou campanha de cadastro (Lead)
> em 01/12, e o /grupo estava sem pixel nenhum.

**Estado em 01/10/2026: preparado, NÃO publicado.** O portal já manda tudo que
o GTM precisa; faltam as duas mudanças abaixo no contêiner, que seguem as
regras da casa (uma por versão, Visualizar, cartão no RELATÓRIO DE MUDANÇAS).

O que o portal já faz, sem GTM:

- `jkaliancas.com.br/grupo` é a página do anúncio, servida pelo Worker como a
  bio. O formulário manda ao `dataLayer` os mesmos eventos da bio, com
  `jk_origem: "grupo"`: `jk_captura_aberta` (visita à página),
  `jk_captura_enviada` (cadastro, com `jk_event_id`) e `jk_grupo_clique`.
- O GA4 recebe `generate_lead` com `lead_source` = `bio` ou `grupo`.
- O servidor manda o MESMO Lead para a API de Conversões do Meta, com o mesmo
  `event_id`, assim que o token for colado em Integrações. O Meta junta o do
  navegador e o do servidor e conta um.

### Mudança 1: PageView do Meta na página do grupo

Sem ela, **o pixel não carrega em /grupo**, que é justamente a página do
anúncio: o acionador hoje só aceita `/guias` e `/bio`.

Acionador **JK Portal - Páginas /guias e /bio**: trocar a regex de
`^/(guias|bio)(/|$)` para `^/(guias|bio|grupo)(/|$)` e renomear para
"JK Portal - Páginas /guias, /bio e /grupo". A Tray não serve nada em
`/grupo*` (a rota inteira é do Worker, conferido em 01/10).

### Mudança 2: Lead do Meta pelo navegador

Importar `portal-grupo.json` com **Combinar** (nunca Substituir). Entram só
itens novos, na pasta "🟡 JK Portal /guias":

| Tipo | Nome | O que faz |
|---|---|---|
| Variável | JK Portal - event_id | `jk_event_id` do `dataLayer`, o id que o servidor também manda |
| Variável | JK Portal - origem do lead | `jk_origem` (`bio` ou `grupo`) |
| Acionador | JK Portal - Lead do grupo de ofertas | `jk_captura_enviada`, só com `Page Path` em `/guias`, `/bio` ou `/grupo` |
| Tag | JK Portal - Meta Lead (grupo de ofertas) | Evento padrão **Lead**, ID do evento = `{{JK Portal - event_id}}` |

**O ID do evento é o que impede Lead em dobro.** Sem ele, o Lead do navegador
e o do servidor contam como dois.

O acionador fica fora das páginas da loja de propósito: o pop-up do tema da
loja manda o MESMO `jk_captura_enviada`, mas lá não há Lead pelo servidor nem
`jk_event_id`, e a tag de Lead da loja segue como decisão própria (seção do
Meta Pixel, "Lead da captura").

### Para o gestor de tráfego

- **Link do anúncio:** `https://www.jkaliancas.com.br/grupo`, com os
  parâmetros de URL de sempre
  (`utm_source=instagram&utm_medium=paid_social&utm_campaign={{campaign.name}}&utm_content={{ad.name}}`).
  O link não muda quando o grupo enche: troca-se o destino em `/admin/grupo`.
- **Evento de otimização:** Lead (Cadastro). Ele só aparece no Gerenciador de
  Eventos depois do primeiro cadastro com a mudança 2 publicada, ou com o
  token da API de Conversões salvo.
- **Públicos:** "visitou /grupo e não fez Lead" (URL contém `/grupo`, excluindo
  o evento Lead) é quem teve interesse e não se cadastrou. Quem se cadastrou e
  não foi ao grupo sai da planilha em `/admin/grupo` (filtro "Não foi ao
  grupo"), para subir como público de clientes.
- **Para conferir o servidor:** salve um código de teste no cartão do Meta em
  Integrações, faça um cadastro e veja em Eventos de teste. Apague o código
  depois, senão o Meta não usa o evento na campanha.
