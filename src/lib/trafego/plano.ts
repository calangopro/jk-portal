/**
 * O plano de criativos e campanhas do tráfego (cartão 86, 28/11/2026).
 *
 * A tela `/admin/trafego/plano` sugere a estrutura das campanhas, monta a
 * lista de peças (formato x ângulo x quem aparece x produto), escreve o gancho
 * e o roteiro de cada uma e mede a diversidade. Tudo daqui é conta pura: a
 * tela e o teste (`npm run verificar:trafego-plano`) chamam as mesmas funções.
 *
 * POR QUE DIVERSIDADE (o Andromeda do Meta)
 *
 * Desde 2025 o Meta escolhe o anúncio para cada pessoa olhando o CRIATIVO, não
 * o público que a conta segmenta. Dois anúncios parecidos (a mesma foto com
 * outro texto, o mesmo vídeo cortado diferente) são tratados como um só e
 * disputam a mesma entrega. O que abre público novo é criativo DIFERENTE:
 * outro formato, outro ângulo, outra pessoa, outro cenário. Por isso o plano
 * nunca repete a dupla formato e ângulo, espalha quem aparece e mede isso.
 * O público fica amplo e o criativo faz a segmentação.
 *
 * O QUE NÃO SE INVENTA
 *
 * Gancho só usa o que a JK pode afirmar: o nome e o preço do produto como
 * estão na loja, o solitário que vem no nome do par, prata 950 com 95% de
 * prata, garantia do teor (fato aprovado), fábrica própria em São Paulo (fato
 * aprovado). Prazo de Natal, parcelamento e frete grátis só entram quando a
 * pessoa preenche o número na tela; sem ele o ângulo fica travado e a tela diz
 * o que falta. Nada de "falso", "outras lojas" ou escassez inventada.
 *
 * Arquivo puro, sem `@/`: roda no teste com `node --experimental-strip-types`.
 */

// ---------------------------------------------------------------------------
// Formatos
// ---------------------------------------------------------------------------

export type FormatoId =
  | "pessoa_falando"
  | "caixinha_perguntas"
  | "estatico_oferta"
  | "motion"
  | "abrindo_caixinha"
  | "meme"
  | "catalogo_abertura"
  | "gravacao_laser"
  | "carrossel_educativo"
  | "pov_pedido"
  | "maos_do_casal";

export type Esforco = "baixo" | "medio" | "alto";
export type Funil = "topo" | "meio" | "fundo";

export type Formato = {
  id: FormatoId;
  nome: string;
  /** Duas a quatro letras, entra no código do anúncio. */
  sigla: string;
  tipo: "video" | "estatico" | "carrossel" | "catalogo";
  /** Aparece gente falando para a câmera: é o que mais diferencia para o Andromeda. */
  temPessoa: boolean;
  proporcao: string;
  duracao: string | null;
  esforco: Esforco;
  funil: Funil[];
  /** Quanto do plano esse formato ocupa, em relação aos outros. */
  peso: number;
  porQue: string;
  /** O que a conta já mostrou com esse formato (90 dias até 28/11), quando há. */
  naConta: string | null;
  /** Como fazer, passo a passo. `{gancho}` vira o gancho da peça. */
  roteiro: string[];
  /** Onde gravar ou montar. */
  onde: "loja" | "fabrica" | "estudio" | "edicao" | "qualquer";
};

export const FORMATOS: Formato[] = [
  {
    id: "pessoa_falando",
    nome: "Pessoa falando para a câmera",
    sigla: "FAL",
    tipo: "video",
    temPessoa: true,
    proporcao: "9:16",
    duracao: "20 a 35 s",
    esforco: "medio",
    funil: ["topo", "meio"],
    peso: 5,
    porQue: "Parece post de gente, não anúncio. Uma tarde de gravação rende seis a oito cortes, e cada corte com outro gancho é outro anúncio para o Meta.",
    naConta: "\"Quem Somos\" com catálogo foi o melhor da conta: CPA de R$ 87 pela plataforma.",
    roteiro: [
      "0 a 3 s: {rosto} olha para a câmera e fala o gancho: \"{gancho}\". Nada de logo nem música alta antes.",
      "3 a 12 s: mostra o par na mão, de perto, girando devagar.",
      "12 a 25 s: um motivo concreto (o solitário que vem junto, a prata 950, a gravação, a medida).",
      "Fim: \"o link está aqui embaixo\" com o par na tela e o preço escrito.",
      "Legenda escrita na tela palavra por palavra: 80% assiste sem som.",
    ],
    onde: "loja",
  },
  {
    id: "caixinha_perguntas",
    nome: "Caixinha de perguntas respondida",
    sigla: "CXP",
    tipo: "video",
    temPessoa: true,
    proporcao: "9:16",
    duracao: "15 a 30 s",
    esforco: "baixo",
    funil: ["meio", "fundo"],
    peso: 4,
    porQue: "A pergunta na tela é o gancho, e quem tem a mesma dúvida para de rolar. Responde objeção (tamanho, prazo, prata) sem parecer venda.",
    naConta: null,
    roteiro: [
      "Abre com o adesivo de caixinha de perguntas na tela, com a pergunta: \"{gancho}\".",
      "{rosto} responde em uma frase, olhando para a câmera.",
      "Mostra a prova: o medidor, a caixinha, a peça gravada, o par na mão.",
      "Fecha com o par e o preço: \"tem o link aqui\".",
      "Grava cinco perguntas no mesmo dia, uma por vídeo.",
    ],
    onde: "loja",
  },
  {
    id: "estatico_oferta",
    nome: "Estático com oferta direta",
    sigla: "EST",
    tipo: "estatico",
    temPessoa: false,
    proporcao: "4:5 e 9:16",
    duracao: null,
    esforco: "baixo",
    funil: ["fundo", "meio"],
    peso: 4,
    porQue: "Quem já está decidido só quer ver a peça, o preço e o que vem junto. É o formato que fecha a venda e o mais rápido de trocar.",
    naConta: "Unity R$ 319 e Prata 950 2 mm R$ 399 saíram com CPA de R$ 80 a R$ 103.",
    roteiro: [
      "Foto do par em fundo limpo ou na mão, ocupando metade da arte.",
      "Em cima, o título curto: \"{gancho}\".",
      "Nome do modelo e o preço da loja no dia, grande.",
      "Uma linha do que vem junto (o solitário, a caixinha) e o botão.",
      "Fazer a versão 4:5 para o feed e a 9:16 para story e reels.",
    ],
    onde: "edicao",
  },
  {
    id: "motion",
    nome: "Motion (produto animado com texto)",
    sigla: "MOT",
    tipo: "video",
    temPessoa: false,
    proporcao: "9:16 e 4:5",
    duracao: "8 a 15 s",
    esforco: "medio",
    funil: ["meio", "fundo"],
    peso: 3,
    porQue: "Movimento segura o olho mais que estático, e se faz com as fotos que já existem, sem gravar. Bom para testar ângulo rápido.",
    naConta: null,
    roteiro: [
      "0 a 2 s: texto grande com o gancho \"{gancho}\" entrando com o par.",
      "2 a 8 s: o par gira, aproxima no detalhe (solitário, acabamento).",
      "8 a 12 s: o nome, o preço e o que vem junto, um por vez.",
      "Fim: o botão e o endereço. Música de banco de sons livre.",
    ],
    onde: "edicao",
  },
  {
    id: "abrindo_caixinha",
    nome: "Abrindo a caixinha",
    sigla: "CXA",
    tipo: "video",
    temPessoa: true,
    proporcao: "9:16",
    duracao: "12 a 25 s",
    esforco: "baixo",
    funil: ["topo", "meio"],
    peso: 3,
    porQue: "Mostra o que a pessoa recebe em casa: a embalagem, o par, o solitário. Tira o medo de comprar joia pela internet.",
    naConta: null,
    roteiro: [
      "Abre com as mãos segurando a caixa fechada e o texto \"{gancho}\".",
      "Abre devagar, som da caixa (ASMR funciona).",
      "Tira o par e o solitário, mostra de perto.",
      "Coloca no dedo. Fecha com o preço e o link.",
    ],
    onde: "qualquer",
  },
  {
    id: "meme",
    nome: "Meme ou trend do momento",
    sigla: "MEM",
    tipo: "video",
    temPessoa: true,
    proporcao: "9:16",
    duracao: "6 a 15 s",
    esforco: "baixo",
    funil: ["topo"],
    peso: 2,
    porQue: "Alcance barato e público novo. Vende menos sozinho: entra para alimentar o remarketing, nunca como peça principal.",
    naConta: "Os posts de alto clique e sem venda (\"Começou o esquenta\", \"Luana Grupo\") mostram o risco: clique não é compra. Medir pela compra.",
    roteiro: [
      "Usar um áudio ou formato que está em alta no Reels nesta semana.",
      "A piada é a situação: \"{gancho}\".",
      "O par aparece no fim, com o nome e o preço na tela.",
      "Nada que dependa de marca, música ou pessoa famosa de terceiros.",
    ],
    onde: "qualquer",
  },
  {
    id: "catalogo_abertura",
    nome: "Catálogo com vídeo de abertura",
    sigla: "CAT",
    tipo: "catalogo",
    temPessoa: true,
    proporcao: "1:1 e 9:16",
    duracao: "abertura de 6 a 10 s",
    esforco: "baixo",
    funil: ["meio", "fundo"],
    peso: 3,
    porQue: "Um vídeo curto abre e o carrossel de produtos vem atrás, cada pessoa vendo as peças que combinam com ela. Foi o que mais vendeu na conta.",
    naConta: "\"Cat. Winner\" e \"Cat. All Eclipse\": 33 compras cada, CPA de R$ 87 e R$ 102.",
    roteiro: [
      "Abertura de 6 a 10 s com {rosto} ou com o par: \"{gancho}\".",
      "Em seguida, o catálogo da loja filtrado no conjunto de produtos do plano.",
      "Moldura do catálogo com o selo do solitário que vem no par.",
      "Um conjunto de produtos por modelo âncora, para também rodar o catálogo de um modelo só.",
    ],
    onde: "edicao",
  },
  {
    id: "gravacao_laser",
    nome: "Gravação a laser de perto",
    sigla: "LAS",
    tipo: "video",
    temPessoa: false,
    proporcao: "9:16",
    duracao: "10 a 15 s",
    esforco: "medio",
    funil: ["topo", "meio"],
    peso: 2,
    porQue: "O nome aparecendo na prata hipnotiza e mostra a fábrica própria. É o tipo de cena que nenhum anúncio de banco de imagem tem.",
    naConta: null,
    roteiro: [
      "Plano fechado no laser escrevendo um nome (de exemplo, nunca de cliente).",
      "Texto na tela: \"{gancho}\".",
      "O par gravado girando na mão.",
      "Fecha com o preço e o link. Não dizer que a gravação é grátis sem estar confirmado.",
    ],
    onde: "fabrica",
  },
  {
    id: "carrossel_educativo",
    nome: "Carrossel que ensina",
    sigla: "CAR",
    tipo: "carrossel",
    temPessoa: false,
    proporcao: "4:5",
    duracao: null,
    esforco: "baixo",
    funil: ["meio"],
    peso: 2,
    porQue: "Quem pesquisa antes de comprar salva e volta. Explica prata 950, medida ou como escolher, e o último card vende.",
    naConta: null,
    roteiro: [
      "Card 1: a pergunta grande, \"{gancho}\".",
      "Cards 2 a 4: uma ideia por card, com número e foto.",
      "Card 5: o par com o nome, o preço e o botão.",
    ],
    onde: "edicao",
  },
  {
    id: "pov_pedido",
    nome: "Pedido de namoro encenado",
    sigla: "POV",
    tipo: "video",
    temPessoa: true,
    proporcao: "9:16",
    duracao: "10 a 20 s",
    esforco: "alto",
    funil: ["topo"],
    peso: 2,
    porQue: "A loja monta o pedido (caixinha, bilhete, o par) e quem assiste se coloca na cena. Foi o formato que mais gerou pergunta de preço e de onde comprar nos Shorts de aliança.",
    naConta: "Nos Shorts (28/11): o pedido encenado da Lóra teve 1 em cada 4 comentários perguntando preço ou onde comprar; pedidos de namoro reais, com 26 milhões de views somados, tiveram zero. A peça precisa ser a protagonista, com preço no fim.",
    roteiro: [
      "Texto na tela desde o primeiro segundo: \"{gancho}\".",
      "Mesa arrumada pela loja: a caixinha fechada, um bilhete escrito à mão, luz quente.",
      "Mãos abrindo a caixinha devagar: o par e o solitário aparecem de perto.",
      "O par no dedo dela, close.",
      "Fecha com o nome do par, o preço e \"o link está aqui\". Sem preço, o vídeo vira só alcance.",
    ],
    onde: "qualquer",
  },
  {
    id: "maos_do_casal",
    nome: "Foto das mãos do casal",
    sigla: "MAO",
    tipo: "estatico",
    temPessoa: false,
    proporcao: "4:5",
    duracao: null,
    esforco: "baixo",
    funil: ["topo", "meio"],
    peso: 2,
    porQue: "Mostra o tamanho real da peça no dedo, que é a dúvida número um. Visual diferente do estático de fundo limpo.",
    naConta: null,
    roteiro: [
      "As duas mãos juntas, com o par, luz natural.",
      "Texto curto: \"{gancho}\".",
      "Nome do modelo, a largura em mm e o preço.",
      "Chamada explícita no fim (\"comenta EU QUERO\" ou o preço): close na mão gera desejo, mas quase não gera pergunta sozinho.",
    ],
    onde: "estudio",
  },
];

// ---------------------------------------------------------------------------
// Ângulos
// ---------------------------------------------------------------------------

export type AnguloId =
  | "desejo"
  | "presente"
  | "tamanho"
  | "brinde"
  | "natal_prazo"
  | "prata_950"
  | "garantia_teor"
  | "gravacao"
  | "mais_escolhido"
  | "fabrica"
  | "pedido_namoro"
  | "parcelamento"
  | "loja_fisica";

/** O que a tela precisa ter preenchido para o ângulo poder ser usado. */
export type Exigencia = "dataDeCorte" | "parcelas" | "freteGratis";

export type Persona = "ele_presenteia" | "ela_deseja" | "casal" | "indeciso";

export const NOME_DA_PERSONA: Record<Persona, string> = {
  ele_presenteia: "Quem vai dar de presente",
  ela_deseja: "Quem quer ganhar",
  casal: "O casal escolhendo junto",
  indeciso: "Quem ainda está em dúvida",
};

export type Angulo = {
  id: AnguloId;
  nome: string;
  sigla: string;
  persona: Persona;
  funil: Funil;
  peso: number;
  /** Ganchos de exemplo. `{produto}`, `{preco}`, `{corte}`, `{parcelas}`, `{frete}` são trocados. */
  ganchos: string[];
  /** O texto principal do anúncio no Meta (o que vai em cima da peça). */
  texto: string;
  exige: Exigencia[];
  /** Formatos em que o ângulo funciona melhor, do melhor para o pior. */
  formatos: FormatoId[];
};

export const ANGULOS: Angulo[] = [
  {
    id: "desejo",
    nome: "O modelo que ela quer ganhar",
    sigla: "DES",
    persona: "ela_deseja",
    funil: "topo",
    peso: 5,
    ganchos: [
      "Esse é o modelo de aliança que toda mulher gostaria de ganhar",
      "Se ele te der essa aliança, você aceita?",
      "Manda esse vídeo pra ele sem falar nada",
    ],
    texto: "{produto}: par de alianças em prata 950 com o solitário junto. {preco} na loja da JK.",
    exige: [],
    formatos: ["pessoa_falando", "meme", "maos_do_casal", "catalogo_abertura", "motion"],
  },
  {
    id: "presente",
    nome: "Sem ideia de presente",
    sigla: "PRE",
    persona: "ele_presenteia",
    funil: "topo",
    peso: 5,
    ganchos: [
      "Tá sem ideia de qual aliança presentear?",
      "O presente de Natal que ela vai mostrar para todo mundo",
      "Três alianças que acertam em cheio, de R$ {preco_min} a R$ {preco_max}",
    ],
    texto: "Não sabe qual escolher? O {produto} é par de alianças em prata 950 com o solitário junto, {preco}.",
    exige: [],
    formatos: ["pessoa_falando", "carrossel_educativo", "estatico_oferta", "catalogo_abertura", "motion"],
  },
  {
    id: "tamanho",
    nome: "Dúvida do tamanho",
    sigla: "TAM",
    persona: "ele_presenteia",
    funil: "meio",
    peso: 5,
    ganchos: [
      "Tá com dúvida do tamanho da aliança dela?",
      "Como descobrir o tamanho do dedo dela sem ela saber",
      "Comprei aliança pela internet e serviu?",
      "E se o tamanho vier errado?",
    ],
    texto: "Medir o dedo leva um minuto com o medidor do site da JK. Escolha o {produto} e acerte a numeração.",
    exige: [],
    formatos: ["caixinha_perguntas", "pessoa_falando", "carrossel_educativo", "maos_do_casal"],
  },
  {
    id: "brinde",
    nome: "O solitário vem junto",
    sigla: "BRI",
    persona: "casal",
    funil: "fundo",
    peso: 4,
    ganchos: [
      "Par de alianças e o solitário junto, por {preco}",
      "Ela ganha o par e ainda leva o solitário",
      "O que vem na caixinha do {produto}",
    ],
    texto: "{produto}: o par de alianças em prata 950 e o anel solitário na mesma caixinha. {preco}.",
    exige: [],
    formatos: ["estatico_oferta", "abrindo_caixinha", "motion", "catalogo_abertura"],
  },
  {
    id: "natal_prazo",
    nome: "Chega antes do Natal",
    sigla: "NAT",
    persona: "ele_presenteia",
    funil: "fundo",
    peso: 4,
    ganchos: [
      "Pedindo até {corte}, chega antes do Natal",
      "Ainda dá tempo: aliança para o Natal pedindo até {corte}",
      "Última semana para receber antes do Natal",
    ],
    texto: "Pedidos até {corte} chegam antes do Natal. {produto}, prata 950 com o solitário, {preco}.",
    exige: ["dataDeCorte"],
    formatos: ["estatico_oferta", "motion", "caixinha_perguntas", "catalogo_abertura"],
  },
  {
    id: "prata_950",
    nome: "Prata 950, não 925",
    sigla: "950",
    persona: "indeciso",
    funil: "meio",
    peso: 3,
    ganchos: [
      "Prata 925 ou prata 950: qual a diferença?",
      "Por que a nossa aliança é de prata 950",
      "O número gravado dentro da aliança quer dizer isso",
      "Quanto custa um par de alianças de prata 950?",
    ],
    texto: "Prata 950 tem 95% de prata pura; a 925 tem 92,5%. O {produto} é prata 950, {preco}.",
    exige: [],
    formatos: ["carrossel_educativo", "caixinha_perguntas", "pessoa_falando", "motion"],
  },
  {
    id: "garantia_teor",
    nome: "Teor garantido",
    sigla: "GAR",
    persona: "indeciso",
    funil: "meio",
    peso: 2,
    ganchos: [
      "A JK garante o teor da sua aliança por tempo indeterminado",
      "Como saber se a aliança é de prata de verdade",
    ],
    texto: "Na JK Alianças o teor dos materiais da peça é garantido por tempo indeterminado. {produto}, {preco}.",
    exige: [],
    formatos: ["pessoa_falando", "carrossel_educativo", "caixinha_perguntas"],
  },
  {
    id: "gravacao",
    nome: "Com o nome de vocês",
    sigla: "GRV",
    persona: "casal",
    funil: "topo",
    peso: 3,
    ganchos: [
      "O nome dele gravado por dentro da aliança",
      "Olha o laser escrevendo o nome de vocês",
      "Que nome você gravaria?",
    ],
    texto: "Personalize por dentro com o nome ou a data de vocês. {produto}, prata 950, {preco}.",
    exige: [],
    formatos: ["gravacao_laser", "pessoa_falando", "abrindo_caixinha", "meme"],
  },
  {
    id: "mais_escolhido",
    nome: "O que mais casais escolheram",
    sigla: "TOP",
    persona: "indeciso",
    funil: "meio",
    peso: 3,
    ganchos: [
      "O par que mais casais escolheram na JK este ano",
      "Esse é o par que mais sai na JK",
    ],
    texto: "O {produto} é o par mais escolhido da JK. Prata 950, solitário junto, {preco}.",
    exige: [],
    formatos: ["estatico_oferta", "catalogo_abertura", "pessoa_falando", "motion"],
  },
  {
    id: "fabrica",
    nome: "Feita na nossa fábrica",
    sigla: "FAB",
    persona: "indeciso",
    funil: "topo",
    peso: 2,
    ganchos: [
      "Essa aliança foi feita aqui, na fábrica da JK em São Paulo",
      "Do metal ao par pronto: veja como fazemos sua aliança",
    ],
    texto: "A JK Alianças produz as próprias alianças em São Paulo desde 2003. {produto}, {preco}.",
    exige: [],
    formatos: ["gravacao_laser", "pessoa_falando", "catalogo_abertura"],
  },
  {
    id: "pedido_namoro",
    nome: "O pedido de namoro",
    sigla: "PED",
    persona: "ele_presenteia",
    funil: "topo",
    peso: 3,
    ganchos: [
      "Vai pedir ela em namoro no Natal?",
      "POV: você abriu a caixinha na ceia",
      "O pedido de namoro mais esperado do ano",
      "Imagina ser pedida em namoro assim?",
    ],
    texto: "O pedido de namoro merece o par certo. {produto}, prata 950 com o solitário, {preco}.",
    exige: [],
    formatos: ["pov_pedido", "meme", "pessoa_falando", "abrindo_caixinha"],
  },
  {
    id: "parcelamento",
    nome: "Cabe no bolso",
    sigla: "PAR",
    persona: "casal",
    funil: "fundo",
    peso: 2,
    ganchos: [
      "Par de alianças em até {parcelas}x sem juros",
      "{produto} em {parcelas}x sem juros",
    ],
    texto: "{produto} em até {parcelas}x sem juros. Prata 950, solitário junto, {preco}.",
    exige: ["parcelas"],
    formatos: ["estatico_oferta", "motion", "catalogo_abertura"],
  },
  {
    id: "loja_fisica",
    nome: "Retire na loja",
    sigla: "LOJ",
    persona: "casal",
    funil: "fundo",
    peso: 1,
    ganchos: [
      "Compre online e prove na loja da JK mais perto",
      "Tem loja JK perto de você",
    ],
    texto: "Escolha no site e retire numa das lojas da JK Alianças. {produto}, {preco}.",
    exige: [],
    formatos: ["pessoa_falando", "estatico_oferta"],
  },
];

// ---------------------------------------------------------------------------
// Produtos do plano
// ---------------------------------------------------------------------------

export type PapelDoProduto = "ancora" | "entrada" | "teste";

export type ProdutoDoPlano = {
  trayId: string;
  /** Nome curto, para gancho: "Eternal Love". */
  nome: string;
  preco: number;
  vendidos: number;
  imagem: string | null;
  papel: PapelDoProduto;
};

export const NOME_DO_PAPEL: Record<PapelDoProduto, string> = {
  ancora: "Âncora (prospecção)",
  entrada: "Entrada (remarketing e catálogo)",
  teste: "Teste",
};

/**
 * O nome curto que vai no gancho, tirado do nome da Tray:
 * "Par de Alianças de Namoro Eternal Love em Prata 950 3mm + Anel..." vira
 * "Eternal Love". Sem nome próprio, fica "Par de prata 950 2 mm".
 */
export function nomeCurto(nomeDaTray: string): string {
  const antesDoMais = nomeDaTray.split("+")[0].replace(/\(.*?\)/g, " ");
  const sem = antesDoMais
    .replace(/\bpar de alian[çc]as\b/gi, " ")
    .replace(/\bde namoro\b|\bnoivado\b|\bcompromisso\b|\bcasamento\b|\bpara\b|\be\b|\bde\b|\bdo\b|\bda\b|\bem\b|,/gi, " ")
    .replace(/\bprata\s*9[25][05]\b|\bprata\b|\bouro\s*\d+k\b|\banat[ôo]mic[ao]\b|\breta\b/gi, " ")
    .replace(/\d+(?:[.,]\d+)?\s*mm\b/gi, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (sem.length >= 3) return sem;
  const mm = antesDoMais.match(/(\d+(?:[.,]\d+)?)\s*mm/i);
  return `Par de prata 950${mm ? ` ${mm[1].replace(".", ",")} mm` : ""}`;
}

/**
 * O papel de cada produto pelo preço e pelas vendas: com o ticket pago perto
 * de R$ 400, par abaixo de R$ 300 não aguenta pagar prospecção (ver a aba de
 * planejamento do tráfego) e vai para remarketing; os mais vendidos acima
 * disso são âncora; o resto é teste.
 */
export function papelSugerido(preco: number, posicaoEmVendas: number): PapelDoProduto {
  if (preco < 300) return "entrada";
  if (posicaoEmVendas < 3) return "ancora";
  return "teste";
}

// ---------------------------------------------------------------------------
// Montar o plano
// ---------------------------------------------------------------------------

export type Configuracao = {
  /** "2026-12" */
  mes: string;
  quantidade: number;
  /** Quem aparece falando. */
  rosto: string;
  /** "18/12", ou vazio. */
  dataDeCorte: string;
  /** Quantas vezes sem juros, ou 0. */
  parcelas: number;
  /** Piso do frete grátis em reais, ou 0. */
  freteGratis: number;
  produtos: ProdutoDoPlano[];
  /** Formatos que a pessoa tirou do plano. */
  semFormatos: FormatoId[];
  /** O primeiro número do código (o mês já tem peças salvas: começa depois delas). */
  inicio?: number;
};

export type PecaSugerida = {
  codigo: string;
  formato: FormatoId;
  angulo: AnguloId;
  persona: Persona;
  produtoTrayId: string | null;
  produtoNome: string;
  gancho: string;
  roteiro: string[];
  texto: string;
  /** 1 a 4: em qual semana do mês a peça entra no ar. */
  semana: number;
  funil: Funil;
  ondeRoda: "vendas" | "remarketing" | "teste";
};

const MESES = ["JAN", "FEV", "MAR", "ABR", "MAI", "JUN", "JUL", "AGO", "SET", "OUT", "NOV", "DEZ"];

export function prefixoDoMes(mes: string): string {
  const m = Number(mes.slice(5, 7));
  return MESES[m - 1] ?? "MES";
}

export const reais = (v: number) => `R$ ${v.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

/** O que trava cada ângulo, em palavras, para a tela dizer o que falta. */
export const NOME_DA_EXIGENCIA: Record<Exigencia, string> = {
  dataDeCorte: "a data de corte do Natal (a fábrica diz)",
  parcelas: "quantas vezes sem juros a loja dá",
  freteGratis: "o piso do frete grátis",
};

export function exigenciasQueFaltam(a: Angulo, c: Pick<Configuracao, "dataDeCorte" | "parcelas" | "freteGratis">): Exigencia[] {
  return a.exige.filter((e) => (e === "dataDeCorte" ? !c.dataDeCorte.trim() : e === "parcelas" ? !(c.parcelas > 0) : !(c.freteGratis > 0)));
}

export function preencher(modelo: string, vars: Record<string, string>): string {
  return modelo.replace(/\{(\w+)\}/g, (inteiro, k: string) => (k in vars ? vars[k] : inteiro));
}

/** Onde a peça roda pela etapa do funil do ângulo e pelo formato. */
function ondeRoda(f: Formato, a: Angulo): PecaSugerida["ondeRoda"] {
  if (f.id === "meme") return "teste";
  if (a.funil === "fundo" && (f.tipo === "estatico" || f.tipo === "catalogo")) return "remarketing";
  return "vendas";
}

/**
 * Monta o plano. Determinístico: a mesma configuração dá sempre o mesmo plano.
 *
 * 1. Monta todos os pares formato x ângulo possíveis (o ângulo precisa citar o
 *    formato, o formato não pode estar fora e o ângulo não pode estar travado).
 * 2. Ordena pela nota (peso do formato x peso do ângulo x posição do formato
 *    na lista do ângulo).
 * 3. Escolhe em ordem, sem repetir o par e com teto por formato (35% do plano)
 *    e por ângulo, para espalhar.
 * 4. Dá o produto: âncora para topo e meio, entrada para fundo, em rodízio.
 * 5. Semana: as primeiras 40% entram na semana 1 (o lançamento precisa de
 *    oito a dez criativos de uma vez), o resto se divide entre as semanas 2 a 4.
 */
export function montarPlano(c: Configuracao): PecaSugerida[] {
  const n = Math.max(1, Math.min(60, Math.floor(c.quantidade)));
  const formatos = FORMATOS.filter((f) => !c.semFormatos.includes(f.id));
  const angulos = ANGULOS.filter((a) => exigenciasQueFaltam(a, c).length === 0);
  const pares: { f: Formato; a: Angulo; nota: number }[] = [];
  for (const a of angulos) {
    a.formatos.forEach((fid, i) => {
      const f = formatos.find((x) => x.id === fid);
      if (f) pares.push({ f, a, nota: f.peso * a.peso * (1 - i * 0.12) });
    });
  }
  pares.sort((x, y) => y.nota - x.nota || x.f.id.localeCompare(y.f.id) || x.a.id.localeCompare(y.a.id));

  const tetoFormato = Math.max(1, Math.ceil(n * 0.35));
  const tetoAngulo = Math.max(1, Math.ceil(n / Math.max(1, Math.min(angulos.length, 8))) + 1);
  const porFormato = new Map<FormatoId, number>();
  const porAngulo = new Map<AnguloId, number>();
  const escolhidos: { f: Formato; a: Angulo }[] = [];
  const usados = new Set<string>();

  // Duas passadas: a primeira com os tetos, a segunda sem, para chegar ao número pedido quando há poucos pares.
  for (const comTeto of [true, false]) {
    // Primeiro um par de cada formato, para o plano não sair só com os de peso alto.
    if (comTeto) {
      for (const f of formatos) {
        if (escolhidos.length >= n) break;
        const p = pares.find((x) => x.f.id === f.id && !usados.has(`${x.f.id}|${x.a.id}`) && (porAngulo.get(x.a.id) ?? 0) < tetoAngulo);
        if (!p) continue;
        usados.add(`${p.f.id}|${p.a.id}`);
        escolhidos.push(p);
        porFormato.set(p.f.id, (porFormato.get(p.f.id) ?? 0) + 1);
        porAngulo.set(p.a.id, (porAngulo.get(p.a.id) ?? 0) + 1);
      }
    }
    for (const p of pares) {
      if (escolhidos.length >= n) break;
      const chave = `${p.f.id}|${p.a.id}`;
      if (usados.has(chave)) continue;
      if (comTeto && ((porFormato.get(p.f.id) ?? 0) >= tetoFormato || (porAngulo.get(p.a.id) ?? 0) >= tetoAngulo)) continue;
      usados.add(chave);
      escolhidos.push(p);
      porFormato.set(p.f.id, (porFormato.get(p.f.id) ?? 0) + 1);
      porAngulo.set(p.a.id, (porAngulo.get(p.a.id) ?? 0) + 1);
    }
  }

  // A ordem final intercala formatos, para a semana 1 já sair diversa.
  const fila = intercalar(escolhidos);

  const ancoras = c.produtos.filter((p) => p.papel === "ancora");
  const entradas = c.produtos.filter((p) => p.papel === "entrada");
  const testes = c.produtos.filter((p) => p.papel === "teste");
  const todos = [...ancoras, ...testes, ...entradas];
  const precos = c.produtos.map((p) => p.preco).filter((v) => v > 0);
  const contador = { ancora: 0, entrada: 0, teste: 0, todos: 0 };
  const pegar = (lista: ProdutoDoPlano[], k: keyof typeof contador): ProdutoDoPlano | null => {
    if (!lista.length) return null;
    const p = lista[contador[k] % lista.length];
    contador[k]++;
    return p;
  };

  const prefixo = prefixoDoMes(c.mes);
  const naSemana1 = Math.max(1, Math.round(fila.length * 0.4));

  return fila.map(({ f, a }, i) => {
    const onde = ondeRoda(f, a);
    // Fundo e remarketing levam o par de entrada; o resto, âncora; teste alterna.
    // "O mais escolhido" só vale para o par que de fato mais vendeu.
    const maisVendido = [...c.produtos].sort((x, y) => y.vendidos - x.vendidos)[0] ?? null;
    const produto =
      (a.id === "mais_escolhido" ? maisVendido : null) ??
      (onde === "remarketing" ? pegar(entradas, "entrada") : null) ??
      (onde === "teste" ? pegar(testes, "teste") : null) ??
      pegar(ancoras, "ancora") ??
      pegar(todos, "todos");
    const vars: Record<string, string> = {
      produto: produto?.nome ?? "o par",
      preco: produto ? reais(produto.preco) : "o preço da loja",
      preco_min: precos.length ? Math.min(...precos).toLocaleString("pt-BR", { maximumFractionDigits: 0 }) : "",
      preco_max: precos.length ? Math.max(...precos).toLocaleString("pt-BR", { maximumFractionDigits: 0 }) : "",
      corte: c.dataDeCorte.trim(),
      parcelas: String(c.parcelas || ""),
      frete: c.freteGratis ? reais(c.freteGratis) : "",
      rosto: c.rosto.trim() || "Quem atende",
    };
    // O gancho anda pela lista do ângulo, para o mesmo ângulo em formatos diferentes não repetir frase.
    const vezDoAngulo = fila.slice(0, i).filter((x) => x.a.id === a.id).length;
    const gancho = preencher(a.ganchos[vezDoAngulo % a.ganchos.length], vars);
    const numero = String((c.inicio ?? 1) + i).padStart(2, "0");
    const semana = i < naSemana1 ? 1 : 2 + ((i - naSemana1) % 3);
    return {
      codigo: `${prefixo}${numero}-${f.sigla}-${a.sigla}`,
      formato: f.id,
      angulo: a.id,
      persona: a.persona,
      produtoTrayId: produto?.trayId ?? null,
      produtoNome: produto?.nome ?? "",
      gancho,
      roteiro: f.roteiro.map((passo) => preencher(passo, { ...vars, gancho })),
      texto: preencher(a.texto, vars),
      semana,
      funil: a.funil,
      ondeRoda: onde,
    };
  });
}

/** Intercala pelo formato: A, B, C, A, B... na ordem em que cada formato apareceu. */
function intercalar<T extends { f: Formato }>(lista: T[]): T[] {
  const grupos = new Map<FormatoId, T[]>();
  for (const x of lista) grupos.set(x.f.id, [...(grupos.get(x.f.id) ?? []), x]);
  const filas = [...grupos.values()];
  const saida: T[] = [];
  while (saida.length < lista.length) {
    for (const g of filas) {
      const x = g.shift();
      if (x) saida.push(x);
    }
  }
  return saida;
}

// ---------------------------------------------------------------------------
// Diversidade
// ---------------------------------------------------------------------------

export type ItemDaDiversidade = { ok: boolean; texto: string; peso: number };
export type Diversidade = { nota: number; itens: ItemDaDiversidade[] };

/** Ao menos os campos que a conta da diversidade olha. Serve à peça sugerida e à salva. */
export type PecaParaMedir = { formato: FormatoId; angulo: AnguloId; persona: Persona; produtoTrayId: string | null };

/**
 * Mede o que o Andromeda premia, em sete regras de peso diferente. Nota de 0 a
 * 100. São regras práticas, não números do Meta: o Meta não publica a conta.
 */
export function medirDiversidade(pecas: PecaParaMedir[]): Diversidade {
  const n = pecas.length;
  const conta = <K extends string>(f: (p: PecaParaMedir) => K) => {
    const m = new Map<K, number>();
    for (const p of pecas) m.set(f(p), (m.get(f(p)) ?? 0) + 1);
    return m;
  };
  const formatos = conta((p) => p.formato);
  const angulos = conta((p) => p.angulo);
  const personas = conta((p) => p.persona);
  const pares = new Set(pecas.map((p) => `${p.formato}|${p.angulo}`));
  const tipos = new Set(pecas.map((p) => FORMATOS.find((f) => f.id === p.formato)?.tipo));
  const comPessoa = pecas.filter((p) => FORMATOS.find((f) => f.id === p.formato)?.temPessoa).length;
  const maiorFormato = Math.max(0, ...formatos.values());
  const produtos = new Set(pecas.map((p) => p.produtoTrayId).filter(Boolean));

  const itens: ItemDaDiversidade[] = [
    { peso: 20, ok: n >= 8, texto: n >= 8 ? `${n} peças: dá para lançar com oito ou mais criativos de uma vez` : `Só ${n} peças: o lançamento pede oito ou mais` },
    { peso: 20, ok: formatos.size >= 5, texto: `${formatos.size} formatos diferentes (o mínimo é 5)` },
    { peso: 15, ok: n > 0 && maiorFormato / n <= 0.35, texto: n ? `O formato mais usado ocupa ${Math.round((maiorFormato / n) * 100)}% (até 35%)` : "Sem peças" },
    { peso: 15, ok: n > 0 && comPessoa / n >= 0.3, texto: n ? `${Math.round((comPessoa / n) * 100)}% com gente aparecendo (30% ou mais)` : "Sem peças" },
    { peso: 10, ok: personas.size >= 3, texto: `${personas.size} tipos de cliente diferentes (3 ou mais)` },
    { peso: 10, ok: pares.size === n, texto: pares.size === n ? "Nenhuma peça repete formato e ângulo" : `${n - pares.size} peça(s) repetem formato e ângulo: o Meta trata como uma só` },
    { peso: 10, ok: tipos.size >= 3 && angulos.size >= 5 && produtos.size >= 2, texto: `${tipos.size} tipos de peça, ${angulos.size} ângulos e ${produtos.size} produtos` },
  ];
  const nota = Math.round(itens.reduce((s, i) => s + (i.ok ? i.peso : 0), 0));
  return { nota, itens };
}

// ---------------------------------------------------------------------------
// Estrutura das campanhas
// ---------------------------------------------------------------------------

export type CampanhaSugerida = {
  plataforma: "meta" | "google";
  nome: string;
  objetivo: string;
  porDia: number;
  publico: string;
  criativos: string;
  regra: string;
};

/**
 * A estrutura sugerida, com a verba dividida pela mesma proporção do plano de
 * dezembro (aba "Preparar o 01/12"). O nome segue o padrão plataforma,
 * objetivo, público e mês, sem prefixo de agência.
 */
export function estruturaSugerida(porDia: number, mes: string): CampanhaSugerida[] {
  const t = Math.max(0, porDia);
  const p = (x: number) => Math.round(t * x);
  const m = prefixoDoMes(mes);
  return [
    {
      plataforma: "meta",
      nome: `META | VENDAS | AMPLO | ${m}`,
      objetivo: "Vendas, otimizando para Compra (para Compra Paga depois de uma semana com o evento certo)",
      porDia: p(0.5),
      publico: "Brasil, 18 anos ou mais, sem interesse escolhido. Advantage+ ligado. O criativo faz a segmentação.",
      criativos: "Um conjunto só, com 8 a 15 peças de formatos diferentes do plano (as de vendas).",
      regra: "Orçamento na campanha. Não mexer por 7 dias. Entram 3 a 5 peças novas por semana; sai o que gastou duas vezes o CPA alvo sem vender.",
    },
    {
      plataforma: "meta",
      nome: `META | REMARKETING | CATALOGO | ${m}`,
      objetivo: "Vendas com catálogo (anúncio dinâmico)",
      porDia: p(0.125),
      publico: "Visitou o site em 30 dias, carrinho e checkout em 7 dias; tira quem comprou em 30 dias.",
      criativos: "Catálogo com moldura e as peças de fundo de funil (estático de oferta, motion de preço).",
      regra: "Teto de R$ 4 mil no mês: remarketing vive do tráfego novo e não escala sozinho.",
    },
    {
      plataforma: "meta",
      nome: `META | TESTE | AMPLO | ${m}`,
      objetivo: "Vendas, orçamento por conjunto",
      porDia: p(0.09),
      publico: "O mesmo público amplo.",
      criativos: "Um conjunto por peça nova (meme, POV, formatos novos). Venceu, sobe para a de vendas com o MESMO post (leva curtidas e comentários).",
      regra: "Cada peça roda 3 a 4 dias. Vencedora: CPA abaixo do alvo com 2 compras ou mais.",
    },
    {
      plataforma: "google",
      nome: `GOOGLE | SHOPPING | PRATA | ${m}`,
      objetivo: "Vendas pelo feed de produtos",
      porDia: p(0.18),
      publico: "Feed de prata do Merchant Center.",
      criativos: "Foto do produto, preço e frete do feed (a primeira foto vende: fundo branco).",
      regra: "Subir 20% por vez, a cada 3 dias, enquanto o ROAS ficar acima de 4.",
    },
    {
      plataforma: "google",
      nome: `GOOGLE | PESQUISA | MARCA | ${m}`,
      objetivo: "Pesquisa pela marca",
      porDia: p(0.04),
      publico: "jk alianças, jk aliança, jkaliancas.",
      criativos: "Anúncio de texto com prata 950, solitário junto e as lojas.",
      regra: "Defensiva e barata: não cortar.",
    },
    {
      plataforma: "google",
      nome: `GOOGLE | PESQUISA | SEM MARCA | ${m}`,
      objetivo: "Pesquisa de quem procura aliança",
      porDia: p(0.065),
      publico: "aliança de namoro prata, aliança de compromisso, par de alianças prata 950.",
      criativos: "Anúncio de texto por grupo de palavras, levando à categoria certa.",
      regra: "Teste de 14 dias. Fica se o CPA ficar abaixo do alvo.",
    },
  ];
}

// ---------------------------------------------------------------------------
// Estados da peça (o check)
// ---------------------------------------------------------------------------

export type EstadoDaPeca = "a_fazer" | "gravado" | "editado" | "no_ar" | "vencedor" | "pausado" | "descartado";

export const ESTADOS: { id: EstadoDaPeca; nome: string }[] = [
  { id: "a_fazer", nome: "A fazer" },
  { id: "gravado", nome: "Gravado" },
  { id: "editado", nome: "Editado" },
  { id: "no_ar", nome: "No ar" },
  { id: "vencedor", nome: "Vencedor" },
  { id: "pausado", nome: "Pausado" },
  { id: "descartado", nome: "Descartado" },
];

/** O passo seguinte do check, para o botão de um toque. Vencedor e pausado não andam sozinhos. */
export function proximoEstado(e: EstadoDaPeca): EstadoDaPeca | null {
  return ({ a_fazer: "gravado", gravado: "editado", editado: "no_ar" } as Partial<Record<EstadoDaPeca, EstadoDaPeca>>)[e] ?? null;
}

/** Formato estático não se grava: o primeiro passo dele já é "editado". */
export function proximoEstadoDaPeca(e: EstadoDaPeca, formato: FormatoId): EstadoDaPeca | null {
  const f = FORMATOS.find((x) => x.id === formato);
  if (e === "a_fazer" && f && (f.tipo === "estatico" || f.tipo === "carrossel")) return "editado";
  return proximoEstado(e);
}

export const ehEstado = (v: unknown): v is EstadoDaPeca => ESTADOS.some((e) => e.id === v);
export const ehFormato = (v: unknown): v is FormatoId => FORMATOS.some((f) => f.id === v);
export const ehAngulo = (v: unknown): v is AnguloId => ANGULOS.some((a) => a.id === v);

/**
 * O resultado do anúncio no Meta, achado pelo código: o nome do anúncio no
 * Gerenciador precisa COMEÇAR com o código da peça ("DEZ03-CXP-TAM ..."). A
 * UTM `{{ad.name}}` leva o mesmo nome até a loja.
 */
export function casaComOCodigo(nomeDoAnuncio: string, codigo: string): boolean {
  return nomeDoAnuncio.trim().toUpperCase().startsWith(codigo.toUpperCase());
}

/** A pauta de gravação: as peças que pedem câmera, agrupadas por lugar. */
export function pautaDeGravacao<T extends { formato: FormatoId; estado?: EstadoDaPeca }>(pecas: T[]): { onde: Formato["onde"]; pecas: T[] }[] {
  const ordem: Formato["onde"][] = ["loja", "fabrica", "estudio", "qualquer"];
  return ordem
    .map((onde) => ({
      onde,
      pecas: pecas.filter((p) => {
        const f = FORMATOS.find((x) => x.id === p.formato);
        return f && f.tipo === "video" && f.onde === onde && (p.estado ?? "a_fazer") === "a_fazer";
      }),
    }))
    .filter((g) => g.pecas.length > 0);
}

export const NOME_DO_LUGAR: Record<Formato["onde"], string> = {
  loja: "Na loja",
  fabrica: "Na fábrica",
  estudio: "Com luz de estúdio ou janela",
  edicao: "Só edição",
  qualquer: "Em qualquer lugar",
};

// ---------------------------------------------------------------------------
// Cenário de cada formato (o visual de exemplo)
// ---------------------------------------------------------------------------

/**
 * A imagem de exemplo de cada formato, gerada no Magnific em 28/11/2026 só para
 * dar a ideia do visual (não é foto da JK nem de produto da JK). Fica em
 * `public/trafego/cenarios/`. A tela põe por cima o gancho, o preço e o botão,
 * para o texto sempre bater com a peça e com o preço da loja.
 */
export function cenarioDoFormato(id: FormatoId): { src: string; largura: number; altura: number } {
  const deitado = id === "estatico_oferta" || id === "carrossel_educativo" || id === "maos_do_casal";
  return { src: `/trafego/cenarios/${id}.webp`, largura: 720, altura: deitado ? 894 : 1274 };
}

/** Referências que se parecem com a peça: mesmo formato ou mesmo ângulo, as de mesmo formato e ângulo primeiro. */
export function referenciasParecidas<T extends { formato: string | null; angulo: string | null }>(refs: T[], formato: FormatoId, angulo: AnguloId, limite = 3): T[] {
  const nota = (r: T) => (r.formato === formato ? 2 : 0) + (r.angulo === angulo ? 1 : 0);
  return refs.filter((r) => nota(r) > 0).sort((a, b) => nota(b) - nota(a)).slice(0, limite);
}
