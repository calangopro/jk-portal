import type { LucideIcon } from "lucide-react";
import {
  Clapperboard,
  ClipboardCheck,
  Factory,
  Gauge,
  Activity, Banknote, Calculator, CircleHelp, BellRing, BookCheck, Bot, Cable, CalendarDays, Contact, Crosshair, FileText, Filter, Flame, Globe, Hammer, HandCoins,
  Handshake, HeartPulse, Kanban, History, ImageIcon, LayoutDashboard, LayoutTemplate, LibraryBig, LifeBuoy, Lightbulb, ListChecks, MapPin, MessageCircle,
  MessageSquareText, MessagesSquare, Milestone, Package, PackageSearch, Palette, PenLine, Percent, Plug, QrCode, RotateCcw, Route, Send, Settings,
  Share2, ShoppingBag, Rocket, Layers, Funnel as FunnelIcon, Waypoints, Smartphone, Sparkles, Star, Store, Table2, Tags, TrendingUp, Trophy, Users, UsersRound, Wallet, Workflow,
} from "lucide-react";
import type { Area } from "@/lib/auth/acessos";

/**
 * Os setores do painel: o escritório da JK, sala por sala.
 *
 * O menu antigo era uma lista de vinte e nove telas em cinco grupos, e a pessoa
 * precisava ler tudo para achar o que queria. Agora são dez salas, cada uma
 * com a sua cor, e dentro de cada sala ficam as telas dela. Este arquivo é a
 * ÚNICA lista: dele saem a barra lateral do computador, a barra de baixo do
 * celular, as abas de cada setor e a folha "Mais". Tela nova entra aqui e
 * aparece nos quatro lugares.
 *
 * Quem vê o quê continua sendo decisão do banco (`acessos_por_papel`): cada
 * item diz a área que ele pede, e item sem área (`null`) é de qualquer pessoa
 * ativa. Setor em que a pessoa não tem nenhum item some inteiro.
 *
 * A cor do setor é de navegação, não de dado. Verde, âmbar e vermelho ficam de
 * fora de propósito: no painel eles querem dizer bom, atenção e ruim, e sempre
 * vêm com ícone e palavra. As cores abaixo foram medidas: todas passam de
 * 5,4:1 sobre o marfim do painel, de 6:1 sobre branco e de 4,5:1 sobre a
 * própria cor a 12% (o fundo da aba ativa). Ao trocar uma, meça de novo.
 */

export type ItemDoSetor = {
  href: string;
  /** Área que a tela pede. `null`: qualquer pessoa com sessão. */
  area: Area | null;
  label: string;
  /** Nome curto para a barra de baixo e as abas do celular. */
  curto?: string;
  Icone: LucideIcon;
  desc: string;
};

export type SetorId = "diretoria" | "vendas" | "time" | "trafego" | "redes" | "loja" | "fabrica" | "conteudo" | "site" | "sistema";

export type Setor = {
  id: SetorId;
  nome: string;
  /** Uma linha dizendo o que se resolve ali. */
  frase: string;
  /** Cor forte: texto, ícone e aba ativa. */
  cor: string;
  Icone: LucideIcon;
  itens: ItemDoSetor[];
};

export const SETORES: Setor[] = [
  {
    id: "diretoria",
    nome: "Diretoria",
    frase: "O negócio numa tela",
    cor: "#1a1815",
    Icone: LayoutDashboard,
    itens: [
      // Hoje é a primeira tela de todo mundo: a lista do que a pessoa precisa fazer agora. A área `time` é a que TODO nível tem.
      { href: "/admin/hoje", area: "time", label: "Hoje", Icone: ListChecks, desc: "O que você precisa fazer agora" },
      { href: "/admin", area: null, label: "Visão geral", curto: "Início", Icone: LayoutDashboard, desc: "Os números e os avisos do seu acesso" },
      { href: "/admin/gargalos", area: "vendas", label: "Gargalos", Icone: Filter, desc: "Onde o dinheiro vaza" },
      { href: "/admin/custos", area: "custos", label: "Custos", Icone: Wallet, desc: "O que a loja gasta por mês" },
      { href: "/admin/custo-de-producao", area: "custos", label: "Custo de produção", curto: "Produção", Icone: Calculator, desc: "Quanto custa fabricar cada peça" },
      { href: "/admin/margem", area: "margem", label: "Margem", Icone: Percent, desc: "Custo, ouro e margem mínima" },
    ],
  },
  {
    id: "vendas",
    nome: "Vendas",
    frase: "Pedidos, clientes e vendedores",
    cor: "#1a64a8",
    Icone: Banknote,
    itens: [
      // O balcão da loja física (cartão 71): primeiro, porque é a tela do dia inteiro de quem está na loja.
      { href: "/admin/balcao", area: "balcao", label: "Balcão da loja", curto: "Balcão", Icone: Store, desc: "Pedido da loja física: sinal, fábrica e retirada" },
      { href: "/admin/vendas", area: "vendas", label: "Pedidos da loja", curto: "Pedidos", Icone: Banknote, desc: "O que foi pago, por dia e por origem" },
      { href: "/admin/funil", area: "vendas", label: "Funil da Kommo", curto: "Funil", Icone: FunnelIcon, desc: "As conversas da Kommo por fase, e quem espera resposta" },
      { href: "/admin/consulta", area: "consulta", label: "Consulta", Icone: PackageSearch, desc: "Produto, pronta entrega e prazo" },
      { href: "/admin/registrar-venda", area: "lancar_venda", label: "Registrar venda", curto: "Registrar", Icone: HandCoins, desc: "O que foi fechado fora da loja" },
      { href: "/admin/pedidos-do-site", area: "lancar_venda", label: "Pedidos do site", curto: "Do site", Icone: ShoppingBag, desc: "Ache a venda que você fez pelo site e marque como sua" },
      // Passar é de quem vende (`lancar_venda`); assumir e fechar é da área `suporte`, que a própria tela confere por dentro.
      { href: "/admin/suporte", area: "lancar_venda", label: "Suporte pós-venda", curto: "Suporte", Icone: LifeBuoy, desc: "Passe o caso do cliente para o gerente" },
      { href: "/admin/na-fabrica", area: "lancar_venda", label: "Na fábrica", curto: "Fábrica", Icone: Factory, desc: "Em que etapa está o pedido, OS de troca e alteração" },
      { href: "/admin/oportunidades", area: "lancar_venda", label: "Oportunidades", curto: "Chamar", Icone: BellRing, desc: "Quem vale chamar nos próximos dias" },
      { href: "/admin/clientes", area: "lancar_venda", label: "Clientes", Icone: Contact, desc: "A ficha de cada cliente" },
      { href: "/admin/vendas-da-kommo", area: "lancar_venda", label: "Vendas da Kommo", curto: "Kommo", Icone: Waypoints, desc: "Venda ganha na Kommo que entrou sozinha, e a fila de conferência" },
      { href: "/admin/vendedores", area: "vendas", label: "Vendedores", Icone: Trophy, desc: "Quanto cada um vendeu" },
      { href: "/admin/recuperacao", area: "recuperacao", label: "Recuperação", curto: "Recuperar", Icone: RotateCcw, desc: "Quem não pagou o pedido" },
    ],
  },
  // O Time é a única sala que TODO nível tem. Fica em terceiro para caber na
  // barra de baixo do celular de qualquer pessoa: é onde chega o aviso de
  // mensagem do chat, e aviso escondido no "Mais" ninguém vê.
  {
    id: "time",
    nome: "Time",
    frase: "Respostas da casa e conversa entre setores",
    cor: "#8a3aa0",
    Icone: Handshake,
    itens: [
      { href: "/admin/tutor", area: "time", label: "Tutor", Icone: Sparkles, desc: "Pergunte com o print da conversa" },
      { href: "/admin/biblioteca", area: "time", label: "Biblioteca JK", curto: "Biblioteca", Icone: LibraryBig, desc: "As respostas da casa, prontas para colar" },
      { href: "/admin/chat", area: "time", label: "Chat do time", curto: "Chat", Icone: MessagesSquare, desc: "Conversa entre setores, ao vivo" },
      { href: "/admin/avisos", area: "time", label: "Avisos no celular", curto: "Avisos", Icone: Smartphone, desc: "Aviso de mensagem com o painel fechado" },
      { href: "/admin/ajuda", area: "time", label: "Como usar", Icone: CircleHelp, desc: "Passo a passo animado de cada tela, para o seu nível" },
      { href: "/admin/sugestoes", area: "time", label: "Sugestões", Icone: Lightbulb, desc: "O que o time pede para melhorar o painel" },
    ],
  },
  {
    id: "trafego",
    nome: "Tráfego",
    frase: "O que os anúncios vendem",
    cor: "#6548c0",
    Icone: Activity,
    itens: [
      { href: "/admin/trafego", area: "trafego", label: "Gasto e retorno", curto: "Resumo", Icone: Activity, desc: "Quanto saiu e quanto voltou" },
      { href: "/admin/trafego/plano", area: "trafego", label: "Plano de criativos", curto: "Plano", Icone: Clapperboard, desc: "Estrutura, peças e o check de cada uma" },
      { href: "/admin/trafego/criativos", area: "trafego", label: "Criativos para aprovar", curto: "Criativos", Icone: ClipboardCheck, desc: "A peça pronta, aprovar ou recusar" },
      { href: "/admin/trafego/campanhas", area: "trafego", label: "Campanhas e anúncios", curto: "Anúncios", Icone: Table2, desc: "Campanha, conjunto e anúncio" },
      { href: "/admin/trafego/origem", area: "trafego", label: "Origem dos pedidos", curto: "Origem", Icone: Route, desc: "De qual anúncio veio cada venda" },
      { href: "/admin/trafego/utms", area: "trafego", label: "Links e UTMs", curto: "UTMs", Icone: Tags, desc: "O padrão de etiqueta para copiar" },
      { href: "/admin/anuncios", area: "anuncios", label: "Limite de anúncio", curto: "Limite", Icone: Crosshair, desc: "Quanto dá para pagar por venda" },
    ],
  },
  // Social Media: as redes sociais da JK, desenhado para quem cuida delas. O id
  // continua `redes` (é a área no banco e o começo dos endereços); o nome na
  // tela é Social Media, a pedido do dono em 16/11. A cor (azul ultramar) foi
  // medida como as outras: 9,3:1 sobre o marfim, 10,3:1 sobre branco e 8,3:1
  // sobre ela mesma a 12%. Tela nova entra aqui quando existir, nunca antes.
  {
    id: "redes",
    nome: "Social Media",
    frase: "Instagram, Facebook e YouTube",
    cor: "#24339e",
    Icone: Share2,
    itens: [
      { href: "/admin/redes", area: "redes", label: "Hoje nas redes", curto: "Hoje", Icone: Share2, desc: "O que sai, o que comentaram e o que está em alta" },
      { href: "/admin/redes/calendario", area: "redes", label: "Calendário", Icone: CalendarDays, desc: "O que sai e o que saiu, dia a dia" },
      { href: "/admin/redes/publicar", area: "redes", label: "Posts e stories", curto: "Posts", Icone: Send, desc: "Criar, agendar e acompanhar o que sai" },
      { href: "/admin/redes/conteudos", area: "redes", label: "Em alta", Icone: Flame, desc: "O que mais viralizou, post a post" },
      { href: "/admin/redes/turbinados", area: "redes", label: "Turbinados", Icone: Rocket, desc: "Posts turbinados: gasto, visitas ao perfil e seguidores" },
      { href: "/admin/redes/ideias", area: "redes", label: "Ideias", Icone: Lightbulb, desc: "O que postar: guardado, sugerido e planejado" },
      { href: "/admin/redes/comentarios", area: "redes", label: "Comentários", Icone: MessageSquareText, desc: "O que comentaram, e a resposta da JK" },
      { href: "/admin/redes/automacoes", area: "redes", label: "Automações", Icone: Workflow, desc: "Resposta pronta a comentário, por palavra" },
      { href: "/admin/redes/contas", area: "redes", label: "Contas ligadas", curto: "Contas", Icone: Cable, desc: "O que está ligado e o que falta" },
    ],
  },
  {
    id: "loja",
    nome: "Loja",
    frase: "Produtos e descontos",
    cor: "#aa3570",
    Icone: Store,
    itens: [
      { href: "/admin/produtos", area: "catalogo", label: "Produtos", Icone: Package, desc: "Fotos, preço e estoque de cada peça" },
      { href: "/admin/campanhas", area: "campanhas", label: "Campanhas de desconto", curto: "Descontos", Icone: Tags, desc: "Descontos com aprovação" },
      { href: "/admin/alteracoes-na-loja", area: "loja", label: "Alterações na loja", curto: "Alterações", Icone: History, desc: "Quem mudou o quê na Tray" },
      { href: "/admin/lojas", area: "catalogo", label: "Lojas físicas", curto: "Lojas", Icone: MapPin, desc: "Endereço e horário" },
      { href: "/admin/avaliacoes", area: "catalogo", label: "Avaliações do Google", curto: "Avaliações", Icone: Star, desc: "Responder e trazer o horário das lojas" },
    ],
  },
  {
    id: "fabrica",
    nome: "Fábrica",
    frase: "Do pedido pago ao envio",
    cor: "#566217",
    Icone: Hammer,
    itens: [
      { href: "/admin/fabrica", area: "fabrica", label: "Fila da fábrica", curto: "Fila", Icone: Hammer, desc: "O que produzir e o que enviar" },
      { href: "/admin/fabrica/resumo", area: "vendas", label: "Resumo da fábrica", curto: "Resumo", Icone: Gauge, desc: "Agora, atrasos, saídas e tempo por etapa" },
    ],
  },
  {
    id: "conteudo",
    nome: "Conteúdo",
    frase: "Posts e busca do Google",
    cor: "#0b6f6a",
    Icone: FileText,
    itens: [
      { href: "/admin/conteudos", area: "conteudo", label: "Conteúdos", curto: "Posts", Icone: FileText, desc: "Posts do site" },
      { href: "/admin/pautas", area: "conteudo", label: "Pautas", Icone: ListChecks, desc: "O que escrever a seguir" },
      { href: "/admin/calendario", area: "conteudo", label: "Calendário", Icone: CalendarDays, desc: "Quando cada coisa sai" },
      { href: "/admin/metricas", area: "metricas", label: "Métricas", Icone: TrendingUp, desc: "Visitas, busca e cliques" },
      { href: "/admin/comentarios", area: "conteudo", label: "Comentários", Icone: MessageCircle, desc: "Fila de moderação" },
      { href: "/admin/midia", area: "conteudo", label: "Mídia", Icone: ImageIcon, desc: "Imagens do site" },
      { href: "/admin/autores", area: "equipe", label: "Autores", Icone: PenLine, desc: "Quem assina" },
      { href: "/admin/fatos", area: "conteudo", label: "Base de fatos", curto: "Fatos", Icone: BookCheck, desc: "O que dá para afirmar" },
    ],
  },
  {
    id: "site",
    nome: "Site",
    frase: "Home, bio, grupo e QR",
    cor: "#76582b",
    Icone: Globe,
    itens: [
      { href: "/admin/home", area: "site", label: "Home", Icone: LayoutTemplate, desc: "Seções da página inicial" },
      { href: "/admin/bio", area: "site", label: "Link da bio", curto: "Bio", Icone: Smartphone, desc: "A página do Instagram" },
      { href: "/admin/grupo", area: "site", label: "Grupo de ofertas", curto: "Grupo", Icone: UsersRound, desc: "Página do anúncio e contatos" },
      { href: "/admin/qrcode", area: "site", label: "QR codes", Icone: QrCode, desc: "Um por lugar, com as leituras" },
      { href: "/admin/aparencia", area: "equipe", label: "Aparência", Icone: Palette, desc: "Cores e cantos" },
      { href: "/admin/redirects", area: "site", label: "Redirects", Icone: Milestone, desc: "Endereços que mudaram" },
    ],
  },
  {
    id: "sistema",
    nome: "Sistema",
    frase: "Pessoas e integrações",
    cor: "#55606e",
    Icone: Settings,
    itens: [
      { href: "/admin/usuarios", area: "equipe", label: "Usuários", Icone: Users, desc: "Acesso e níveis" },
      { href: "/admin/integracoes", area: "equipe", label: "Integrações", Icone: Plug, desc: "Google, Meta e a loja" },
      { href: "/admin/kommo", area: "equipe", label: "Quem é quem na Kommo", curto: "Kommo", Icone: Waypoints, desc: "Usuário da Kommo, pessoa do painel e loja" },
      { href: "/admin/kommo/fases", area: "equipe", label: "Fases da Kommo", curto: "Fases", Icone: Layers, desc: "Cada etapa dos funis da Kommo numa fase padrão" },
      { href: "/admin/kommo/automacoes", area: "equipe", label: "Automações da Kommo", curto: "Avisos", Icone: Workflow, desc: "O que o painel cria e move na Kommo sozinho, ligado pela diretoria" },
      { href: "/admin/saude", area: "equipe", label: "Saúde das ligações", curto: "Saúde", Icone: HeartPulse, desc: "O que roda sozinho e o que parou" },
      { href: "/admin/conector", area: "equipe", label: "Conector do Claude", curto: "Conector", Icone: Bot, desc: "Claude lendo e escrevendo aqui" },
      { href: "/admin/roadmap", area: "roadmap", label: "Roadmap", Icone: Kanban, desc: "O que mexer no código, quem está mexendo e onde" },
    ],
  },
];

/** Os setores que a pessoa enxerga, cada um só com as telas que o nível dela abre. */
export function setoresDe(areas: readonly Area[]): Setor[] {
  return SETORES.map((s) => ({
    ...s,
    itens: s.itens.filter((i) => i.area === null || areas.includes(i.area)),
  })).filter((s) => s.itens.length > 0);
}

/** `/admin/trafego/campanhas` está em `/admin/trafego`, mas `/admin/trafegos` não. */
function dentroDe(caminho: string, href: string): boolean {
  if (href === "/admin") return caminho === "/admin";
  return caminho === href || caminho.startsWith(`${href}/`);
}

/**
 * Onde a pessoa está: o setor e o item da tela aberta.
 *
 * Vale o endereço MAIS COMPRIDO que casa. Sem isso, em
 * `/admin/trafego/campanhas` acenderiam duas abas, porque o endereço também
 * começa com `/admin/trafego`.
 */
export function ondeEstou(setores: Setor[], caminho: string): { setor: Setor | null; item: ItemDoSetor | null } {
  let melhor: { setor: Setor; item: ItemDoSetor } | null = null;
  for (const setor of setores) {
    for (const item of setor.itens) {
      if (dentroDe(caminho, item.href) && (!melhor || item.href.length > melhor.item.href.length)) {
        melhor = { setor, item };
      }
    }
  }
  return melhor ?? { setor: null, item: null };
}

/** As telas da primeira sala que todo mundo tem. Quem só tem estas não está na diretoria. */
const DE_TODOS = ["/admin", "/admin/hoje"];

/**
 * Nome do primeiro setor para quem olha. Quem só tem a Visão geral e o Hoje
 * ali (um vendedor, um autor) não está na diretoria: para essa pessoa a sala
 * se chama Início.
 */
export function nomeDoSetor(setor: Setor): string {
  return setor.id === "diretoria" && setor.itens.every((i) => DE_TODOS.includes(i.href)) ? "Início" : setor.nome;
}

/** Quantas abas cabem na barra de baixo antes do "Mais". */
export const ABAS_NA_BARRA = 4;

export type AbaDaBarra = { href: string; label: string; Icone: LucideIcon; cor: string; setor: SetorId };

/**
 * As abas da barra de baixo do celular.
 *
 * Quem tem três setores ou mais navega por SETOR: cada aba abre a primeira tela
 * daquele setor, e as outras telas ficam nas abas de cima. Quem tem um ou dois
 * (um autor: início e conteúdo) navega direto pelas TELAS, porque para essa
 * pessoa um nível a mais de menu só atrapalha. Desde que o Time existe, o
 * vendedor tem três salas (início, vendas e time) e navega por setor.
 */
export function abasDaBarra(setores: Setor[]): AbaDaBarra[] {
  if (setores.length >= 3) {
    return setores.slice(0, ABAS_NA_BARRA).map((s) => ({
      href: s.itens[0].href,
      label: s.id === "diretoria" ? "Início" : s.nome,
      Icone: s.Icone,
      cor: s.cor,
      setor: s.id,
    }));
  }
  return setores
    .flatMap((s) => s.itens.map((i) => ({ href: i.href, label: i.curto ?? i.label, Icone: i.Icone, cor: s.cor, setor: s.id })))
    .slice(0, ABAS_NA_BARRA);
}
