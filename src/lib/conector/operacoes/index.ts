import "server-only";
import type { Operacao } from "../tipos";
import { OPERACOES_PAINEL } from "./painel";
import { OPERACOES_CONTEUDOS } from "./conteudos";
import { OPERACOES_MIDIA } from "./midia";
import { OPERACOES_EDITORIAL } from "./editorial";
import { OPERACOES_LOJA } from "./loja";
import { OPERACOES_SITE } from "./site";
import { OPERACOES_CATALOGO } from "./catalogo";
import { OPERACOES_MARGEM } from "./margem";
import { OPERACOES_CUSTOS } from "./custos";
import { OPERACOES_REDES } from "./redes";
import { OPERACOES_ROADMAP } from "./roadmap";
import { OPERACOES_CRIATIVOS } from "./criativos";
import { OPERACOES_SKILLS } from "./skills";

/**
 * O catálogo inteiro do conector. Operação nova entra no arquivo da área e
 * aparece sozinha nos dois modos (código e ferramentas) e na tela
 * /admin/conector. A área nova também precisa de uma linha em AREAS.
 */

export const AREAS: { nome: string; descricao: string }[] = [
  { nome: "painel", descricao: "visão geral, quem está conectado e o que o conector fez" },
  { nome: "conteudos", descricao: "posts: criar, editar, analisar, fontes, capa, produtos, versões, publicar, agendar" },
  { nome: "blocos", descricao: "HTML pronto dos blocos do editor (vitrine de produtos, figura, ferramentas)" },
  { nome: "midia", descricao: "biblioteca de imagens: listar, enviar por link (vira WebP), alt e legenda" },
  { nome: "fatos", descricao: "base de fatos: o que dá para afirmar sobre a JK" },
  { nome: "pautas", descricao: "fila de pautas e oportunidades do Search Console" },
  { nome: "comentarios", descricao: "moderação e resposta da JK" },
  { nome: "autores", descricao: "quem assina e revisa" },
  { nome: "produtos", descricao: "catálogo espelhado da Tray (só leitura) e sincronização" },
  { nome: "catalogo", descricao: "fotos novas dos produtos: fila do que falta, enviar foto do Magnific, padrão de foto" },
  { nome: "margem", descricao: "limite de anúncio por produto: CPA máximo e ROAS mínimo (só administrador)" },
  { nome: "custos", descricao: "custos da empresa por setor (Fábrica e E-commerce), produção da fábrica por mês e custo de fábrica por peça: listar e lançar todo mês a partir de folha, boletos e notas (só administrador)" },
  { nome: "redes", descricao: "redes sociais: contas ligadas, números de cada rede, montar post, enviar mídia, agendar, publicar, ler e responder comentários" },
  { nome: "criativos", descricao: "criativos de anúncio (vídeo, imagem, carrossel) para aprovar: listar, ver com links para assistir, aprovar e recusar (diretoria), mudar a ficha, marcar que subiu no Gerenciador e enviar peça nova (área tráfego)" },
  { nome: "skills", descricao: "as skills do Claude da JK guardadas no painel: a lista, o comando que instala todas no Claude Code e o zip de cada uma para o claude.ai" },
  { nome: "roadmap", descricao: "quadro de trabalho do código do painel: o que fazer, quem está fazendo, em qual ramo e em quais caminhos. Consulte e pegue o cartão antes de mexer no código (diretoria)" },
  { nome: "lojas", descricao: "lojas físicas: endereço, horário, fotos, publicação" },
  { nome: "metricas", descricao: "Search Console (buscas, páginas, números de um post, importação) e visitas do GA4" },
  { nome: "home", descricao: "layout da página inicial" },
  { nome: "bio", descricao: "link da bio do Instagram, com campanhas por data" },
  { nome: "grupo", descricao: "grupo de ofertas do WhatsApp" },
  { nome: "leads", descricao: "contatos do grupo (bio, /grupo, pop-up da loja)" },
  { nome: "qrcodes", descricao: "QR codes impressos e leituras" },
  { nome: "aparencia", descricao: "cores e cantos do site" },
  { nome: "redirects", descricao: "redirects e fila de 404" },
  { nome: "site", descricao: "auditar página no ar, busca do site, revalidar" },
  { nome: "usuarios", descricao: "equipe do painel e convites" },
  { nome: "integracoes", descricao: "situação das integrações (sem chaves)" },
];

export const OPERACOES: Operacao[] = [
  ...OPERACOES_PAINEL,
  ...OPERACOES_CONTEUDOS,
  ...OPERACOES_MIDIA,
  ...OPERACOES_EDITORIAL,
  ...OPERACOES_LOJA,
  ...OPERACOES_SITE,
  ...OPERACOES_CATALOGO,
  ...OPERACOES_MARGEM,
  ...OPERACOES_CUSTOS,
  ...OPERACOES_REDES,
  ...OPERACOES_ROADMAP,
  ...OPERACOES_CRIATIVOS,
  ...OPERACOES_SKILLS,
] as unknown as Operacao[];

// Nome repetido ou área sem linha em AREAS quebraria o `jk` do modo código em silêncio.
const nomes = new Set<string>();
for (const op of OPERACOES) {
  if (nomes.has(op.nome)) throw new Error(`[conector] operação repetida: ${op.nome}`);
  nomes.add(op.nome);
  if (!AREAS.some((a) => op.nome.startsWith(`${a.nome}.`))) throw new Error(`[conector] área sem descrição: ${op.nome}`);
}
