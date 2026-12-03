/**
 * Criativos para aprovar (cartão 142, 03/12/2026).
 *
 * A peça pronta (vídeo já legendado, imagem ou carrossel) entra com a ficha
 * dela: o motivo, o objetivo, se é produzida ou orgânica, o texto do anúncio e
 * o link. A diretoria aprova, e a peça vai para a fila do que o tráfego pode
 * usar; ou recusa, dizendo o porquê e o que melhorar, para a próxima versão
 * sair certa. A versão nova aponta para a recusada (`substitui`).
 *
 * Aqui mora só a regra: os nomes, a conferência da ficha e da decisão, e a
 * ordem das listas. A tela, as ações e o script de subida chamam as mesmas
 * funções. Arquivo puro, sem `@/`: roda no teste com
 * `node --experimental-strip-types`.
 */

export type TipoDoCriativo = "video" | "imagem" | "carrossel";
export type Objetivo = "vendas" | "remarketing" | "alcance" | "mensagens" | "engajamento";
export type Estilo = "produzido" | "organico";
export type EstadoDoCriativo = "para_aprovar" | "aprovado" | "recusado" | "arquivado";
export type Proporcao = "9x16" | "4x5" | "1x1" | "16x9";

export const TIPOS: { id: TipoDoCriativo; nome: string }[] = [
  { id: "video", nome: "Vídeo" },
  { id: "imagem", nome: "Imagem" },
  { id: "carrossel", nome: "Carrossel" },
];

export const OBJETIVOS: { id: Objetivo; nome: string; frase: string }[] = [
  { id: "vendas", nome: "Vendas", frase: "Levar ao site para comprar" },
  { id: "remarketing", nome: "Remarketing", frase: "Trazer de volta quem já viu ou quase comprou" },
  { id: "alcance", nome: "Alcance", frase: "Fazer a JK ser conhecida por gente nova" },
  { id: "mensagens", nome: "Mensagens", frase: "Abrir conversa no WhatsApp" },
  { id: "engajamento", nome: "Engajamento", frase: "Comentário, salvamento e compartilhamento" },
];

export const ESTILOS: { id: Estilo; nome: string; frase: string }[] = [
  { id: "produzido", nome: "Produzido", frase: "Editado, com trilha, texto na tela ou narração" },
  { id: "organico", nome: "Estilo orgânico", frase: "Cara de post de gente, gravado no celular" },
];

export const ESTADOS: { id: EstadoDoCriativo; nome: string }[] = [
  { id: "para_aprovar", nome: "Para aprovar" },
  { id: "aprovado", nome: "Pode usar" },
  { id: "recusado", nome: "Recusado" },
  { id: "arquivado", nome: "Arquivado" },
];

export const PROPORCOES: { id: Proporcao; nome: string; onde: string }[] = [
  { id: "9x16", nome: "9:16", onde: "Reels e Stories" },
  { id: "4x5", nome: "4:5", onde: "Feed" },
  { id: "1x1", nome: "1:1", onde: "Feed e Facebook" },
  { id: "16x9", nome: "16:9", onde: "YouTube" },
];

export const TIPOS_DE_ARQUIVO: Record<string, string> = {
  "video/mp4": "mp4",
  "video/quicktime": "mov",
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

/** O teto do balde `criativos` (0258), que é o teto de arquivo do projeto no Supabase. */
export const LIMITE_DO_ARQUIVO = 50 * 1024 * 1024;
export const MAX_ARQUIVOS = 12;

export const ehTipo = (v: unknown): v is TipoDoCriativo => TIPOS.some((t) => t.id === v);
export const ehObjetivo = (v: unknown): v is Objetivo => OBJETIVOS.some((o) => o.id === v);
export const ehEstilo = (v: unknown): v is Estilo => ESTILOS.some((e) => e.id === v);
export const ehEstado = (v: unknown): v is EstadoDoCriativo => ESTADOS.some((e) => e.id === v);
export const ehProporcao = (v: unknown): v is Proporcao => PROPORCOES.some((p) => p.id === v);

export const nomeDoObjetivo = (id: Objetivo) => OBJETIVOS.find((o) => o.id === id)?.nome ?? id;
export const nomeDoEstilo = (id: Estilo) => ESTILOS.find((e) => e.id === id)?.nome ?? id;
export const nomeDoTipo = (id: TipoDoCriativo) => TIPOS.find((t) => t.id === id)?.nome ?? id;
export const nomeDaProporcao = (id: Proporcao) => PROPORCOES.find((p) => p.id === id)?.nome ?? id;

/** Um arquivo da peça, como fica guardado em `trafego_criativos.arquivos`. */
export type ArquivoDoCriativo = {
  proporcao: Proporcao;
  /** `<id do criativo>/<nome>` no balde `criativos`. */
  caminho: string;
  mime: string;
  tamanho: number;
  /** Segundos, só vídeo. */
  duracao: number | null;
  /** A imagem de capa do vídeo, no mesmo balde. */
  capa: string | null;
  /** Ordem dentro do carrossel (1, 2, 3...). Fora de carrossel, 1. */
  ordem: number;
};

export type FichaDoCriativo = {
  titulo: string;
  tipo: TipoDoCriativo;
  objetivo: Objetivo;
  estilo: Estilo;
  motivo: string;
  produto: string;
  link: string;
  textoPrincipal: string;
  tituloAnuncio: string;
  fala: string;
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
export const ehId = (v: unknown): v is string => typeof v === "string" && UUID.test(v);

const limpo = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/\s+\n/g, "\n").trim().slice(0, max) : "");

/** Travessão vira vírgula, como em todo texto do painel. */
export const semTravessao = (t: string) => t.replace(/\s*[—–]\s*/g, ", ");

/**
 * Confere a ficha que veio da tela ou do script. Devolve a ficha limpa ou o
 * problema em uma frase, sempre o primeiro que a pessoa precisa resolver.
 */
export function conferirFicha(entrada: Record<string, unknown>): { ok: true; ficha: FichaDoCriativo } | { ok: false; erro: string } {
  const titulo = semTravessao(limpo(entrada.titulo, 120));
  if (titulo.length < 3) return { ok: false, erro: "Dê um nome à peça." };
  if (!ehTipo(entrada.tipo)) return { ok: false, erro: "Diga se é vídeo, imagem ou carrossel." };
  if (!ehObjetivo(entrada.objetivo)) return { ok: false, erro: "Escolha o objetivo da peça." };
  if (!ehEstilo(entrada.estilo)) return { ok: false, erro: "Diga se a peça é produzida ou de estilo orgânico." };
  const motivo = semTravessao(limpo(entrada.motivo, 1000));
  if (motivo.length < 3) return { ok: false, erro: "Escreva o motivo da peça: a ideia, a dúvida que ela responde, para quem é." };
  const link = limpo(entrada.link, 500);
  if (link && !/^https:\/\/[^\s]+$/.test(link)) return { ok: false, erro: "O link precisa começar com https://." };
  return {
    ok: true,
    ficha: {
      titulo,
      tipo: entrada.tipo,
      objetivo: entrada.objetivo,
      estilo: entrada.estilo,
      motivo,
      produto: semTravessao(limpo(entrada.produto, 160)),
      link,
      textoPrincipal: semTravessao(limpo(entrada.textoPrincipal, 2000)),
      tituloAnuncio: semTravessao(limpo(entrada.tituloAnuncio, 120)),
      fala: semTravessao(limpo(entrada.fala, 3000)),
    },
  };
}

/** O arquivo que a tela quer subir: confere antes de assinar o endereço. */
export function conferirArquivo(a: { mime: string; tamanho: number; proporcao: string }): string | null {
  if (!TIPOS_DE_ARQUIVO[a.mime]) return "Tipo de arquivo não aceito. Use MP4 ou MOV para vídeo e JPEG, PNG ou WebP para imagem.";
  if (!Number.isFinite(a.tamanho) || a.tamanho <= 0) return "Arquivo vazio.";
  if (a.tamanho > LIMITE_DO_ARQUIVO) return "O arquivo passa de 50 MB, o máximo que o armazenamento aceita. Exporte mais leve.";
  if (!ehProporcao(a.proporcao)) return "Escolha a proporção do arquivo (9:16, 4:5, 1:1 ou 16:9).";
  return null;
}

/** O tipo da peça tem que bater com os arquivos: vídeo leva vídeo, imagem e carrossel levam imagem. */
export function conferirArquivosDaFicha(tipo: TipoDoCriativo, arquivos: Pick<ArquivoDoCriativo, "mime" | "proporcao">[]): string | null {
  if (!arquivos.length) return "Anexe pelo menos um arquivo.";
  if (arquivos.length > MAX_ARQUIVOS) return `No máximo ${MAX_ARQUIVOS} arquivos por peça.`;
  const video = arquivos.filter((a) => a.mime.startsWith("video/")).length;
  if (tipo === "video" && video !== arquivos.length) return "Peça de vídeo leva só vídeo (uma versão por proporção).";
  if (tipo !== "video" && video > 0) return "Imagem e carrossel levam só imagem.";
  if (tipo === "carrossel" && arquivos.length < 2) return "Carrossel precisa de pelo menos duas imagens.";
  if (tipo !== "carrossel") {
    const props = arquivos.map((a) => a.proporcao);
    if (new Set(props).size !== props.length) return "Uma versão por proporção: tem dois arquivos com a mesma.";
  }
  return null;
}

/** Caminho de arquivo no balde: só dentro da pasta da peça, sem subir de pasta. */
export function caminhoValido(idDoCriativo: string, caminho: string): boolean {
  return (
    ehId(idDoCriativo) &&
    caminho.startsWith(`${idDoCriativo}/`) &&
    /^[0-9a-f-]{36}\/[a-z0-9][a-z0-9._-]{0,80}\.(mp4|mov|jpg|png|webp)$/.test(caminho) &&
    !caminho.includes("..")
  );
}

export type Decisao =
  | { estado: "aprovado"; nota: string }
  | { estado: "recusado"; motivo: string; melhorar: string }
  | { estado: "arquivado" }
  | { estado: "para_aprovar" };

/** A decisão da diretoria. Recusa sem o porquê e sem o que melhorar não passa: é o que a próxima versão vai ler. */
export function conferirDecisao(entrada: Record<string, unknown>): { ok: true; decisao: Decisao } | { ok: false; erro: string } {
  const estado = entrada.estado;
  if (estado === "aprovado") return { ok: true, decisao: { estado, nota: semTravessao(limpo(entrada.nota, 1000)) } };
  if (estado === "recusado") {
    const motivo = semTravessao(limpo(entrada.motivo, 1000));
    const melhorar = semTravessao(limpo(entrada.melhorar, 1000));
    if (motivo.length < 3) return { ok: false, erro: "Diga por que a peça foi recusada." };
    if (melhorar.length < 3) return { ok: false, erro: "Diga o que melhorar ou mudar na próxima versão." };
    return { ok: true, decisao: { estado, motivo, melhorar } };
  }
  if (estado === "arquivado" || estado === "para_aprovar") return { ok: true, decisao: { estado } };
  return { ok: false, erro: "Decisão desconhecida." };
}

/** O nome do arquivo no balde: a proporção e a ordem, para o download sair legível. */
export function nomeDoArquivo(proporcao: Proporcao, mime: string, ordem = 1): string {
  return `${proporcao}${ordem > 1 ? `-${ordem}` : ""}.${TIPOS_DE_ARQUIVO[mime] ?? "bin"}`;
}

/** O nome com que o arquivo baixa: o título da peça sem acento, mais a proporção. */
export function nomeParaBaixar(titulo: string, arquivo: Pick<ArquivoDoCriativo, "proporcao" | "mime" | "ordem">): string {
  const base = titulo
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 60);
  return `jk-${base || "criativo"}-${nomeDoArquivo(arquivo.proporcao, arquivo.mime, arquivo.ordem)}`;
}

export type CriativoParaOrdenar = { estado: EstadoDoCriativo; criadoEm: string; decididoEm: string | null };

/**
 * A ordem de cada aba. Para aprovar: o mais antigo primeiro (é fila, quem
 * espera mais vai antes). Pode usar e recusados: a decisão mais recente
 * primeiro.
 */
export function ordenar<T extends CriativoParaOrdenar>(lista: T[]): T[] {
  return [...lista].sort((a, b) => {
    if (a.estado === "para_aprovar" && b.estado === "para_aprovar") return a.criadoEm.localeCompare(b.criadoEm);
    return (b.decididoEm ?? b.criadoEm).localeCompare(a.decididoEm ?? a.criadoEm);
  });
}

export function contar(lista: { estado: EstadoDoCriativo }[]): Record<EstadoDoCriativo, number> {
  const c: Record<EstadoDoCriativo, number> = { para_aprovar: 0, aprovado: 0, recusado: 0, arquivado: 0 };
  for (const i of lista) c[i.estado]++;
  return c;
}

/** Duração legível: 28,4 s vira "28 s"; acima de um minuto, "1 min 05 s". */
export function duracaoLegivel(s: number | null): string {
  if (s == null || !Number.isFinite(s) || s <= 0) return "";
  const t = Math.round(s);
  if (t < 60) return `${t} s`;
  return `${Math.floor(t / 60)} min ${String(t % 60).padStart(2, "0")} s`;
}

export function tamanhoLegivel(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${(bytes / 1024 / 1024).toFixed(1).replace(".", ",")} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}
