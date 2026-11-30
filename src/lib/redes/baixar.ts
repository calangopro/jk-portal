/**
 * "Baixar post": as contas puras de tirar as mídias de um post do painel e pôr
 * no aparelho de quem toca no botão (a social media posta no TikTok à mão, e o
 * TikTok não tem API de publicação para a JK).
 *
 * Puro de propósito (sem banco, sem navegador): o teste das redes roda tudo
 * daqui. Quem lê o banco é `baixar-dados.ts`; quem fala com o navegador é
 * `components/redes/BaixarPost.tsx`.
 */

/** Um arquivo do post, na ordem do carrossel (ou da sequência de stories). */
export type ArquivoParaBaixar = {
  /** Posição no pacote, de 1 em diante. É o `n` da rota que entrega o arquivo. */
  n: number;
  tipo: "imagem" | "video";
  mime: string;
  /** Bytes, quando o painel sabe. */
  tamanho: number | null;
  /** O endereço público no armazenamento do painel (R2 ou Supabase). */
  url: string;
  /** O nome com que o arquivo cai no aparelho. */
  nome: string;
};

export type PacoteParaBaixar = { postId: string; arquivos: ArquivoParaBaixar[] };

const EXTENSAO: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "video/mp4": "mp4", "video/quicktime": "mov" };
const MIME_DA_EXTENSAO: Record<string, string> = { jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp", mp4: "video/mp4", mov: "video/quicktime" };

/** O tipo do arquivo: o que o painel gravou ou, sem isso, o que a extensão do endereço diz. */
export function mimeDaMidia(m: { tipo: "imagem" | "video"; mime?: string; url: string }): string {
  if (m.mime && EXTENSAO[m.mime]) return m.mime;
  const ext = (m.url.split("?")[0].match(/\.(\w{2,4})$/)?.[1] ?? "").toLowerCase();
  return MIME_DA_EXTENSAO[ext] ?? (m.tipo === "video" ? "video/mp4" : "image/jpeg");
}

/** "Aliança de prata: o brilho que dura!" vira "alianca-de-prata-o-brilho". Sem texto, "post". */
export function slugDoPost(titulo: string | null | undefined, legenda: string | null | undefined): string {
  const base = (titulo?.trim() || legenda?.trim() || "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .split(" ")
    .filter(Boolean)
    .slice(0, 5)
    .join("-")
    .slice(0, 40)
    .replace(/-+$/, "");
  return base || "post";
}

/** O dia do post em São Paulo, "2026-11-30": quando saiu, quando sai ou quando foi montado. */
export function dataDoPost(iso: string | null | undefined): string {
  const t = iso ? Date.parse(iso) : NaN;
  const d = new Date(Number.isFinite(t) ? t : Date.now());
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
}

/** `jk-2026-11-30-alianca-de-prata-01.jpg`. */
export function nomeDoArquivo(data: string, slug: string, n: number, mime: string): string {
  return `jk-${data}-${slug}-${String(n).padStart(2, "0")}.${EXTENSAO[mime] ?? "bin"}`;
}

type MidiaCrua = { tipo: "imagem" | "video"; url: string; mime?: string; tamanho?: number };

/**
 * O pacote de um post: as mídias de cada parte, na ordem. Uma sequência de
 * stories chega aqui já com todos os stories dela, em ordem (cada story é um
 * post no banco depois de liberado).
 */
export function montarPacote(postId: string, partes: { midias: MidiaCrua[] }[], quando: { data: string; slug: string }): PacoteParaBaixar {
  const midias = partes.flatMap((p) => p.midias).filter((m) => m && typeof m.url === "string" && (m.tipo === "imagem" || m.tipo === "video"));
  return {
    postId,
    arquivos: midias.map((m, i) => {
      const mime = mimeDaMidia(m);
      return { n: i + 1, tipo: m.tipo, mime, tamanho: Number.isFinite(m.tamanho) && (m.tamanho ?? 0) > 0 ? (m.tamanho as number) : null, url: m.url, nome: nomeDoArquivo(quando.data, quando.slug, i + 1, mime) };
    }),
  };
}

/**
 * Divide os arquivos em partes que cabem numa folha de compartilhar: no máximo
 * `porParte` arquivos e `bytesPorParte` bytes cada (um arquivo maior que o teto
 * vai sozinho). Mantém a ordem.
 */
export function emPartes<T extends { tamanho: number | null }>(arquivos: T[], porParte: number, bytesPorParte: number): T[][] {
  const partes: T[][] = [];
  let atual: T[] = [];
  let bytes = 0;
  for (const a of arquivos) {
    const t = a.tamanho ?? 0;
    if (atual.length && (atual.length >= porParte || bytes + t > bytesPorParte)) {
      partes.push(atual);
      atual = [];
      bytes = 0;
    }
    atual.push(a);
    bytes += t;
  }
  if (atual.length) partes.push(atual);
  return partes;
}

/** Teto de cada folha de compartilhar. Premissa: o Android costuma recusar acima de 10 arquivos, e vídeo grande demais trava a folha. */
export const POR_PARTE = 10;
export const BYTES_POR_PARTE = 200 * 1024 * 1024;

/** "Salvar 3 imagens", "Salvar o vídeo", "Salvar 2 imagens e 1 vídeo". */
export function rotuloDoSalvar(arquivos: { tipo: "imagem" | "video" }[]): string {
  const img = arquivos.filter((a) => a.tipo === "imagem").length;
  const vid = arquivos.length - img;
  const pedaco = (q: number, um: string, varios: string) => (q === 1 ? `1 ${um}` : `${q} ${varios}`);
  if (img && vid) return `Salvar ${pedaco(img, "imagem", "imagens")} e ${pedaco(vid, "vídeo", "vídeos")}`;
  if (vid) return vid === 1 ? "Salvar o vídeo" : `Salvar ${vid} vídeos`;
  return img === 1 ? "Salvar a imagem" : `Salvar ${img} imagens`;
}

/** "3,4 MB", "820 KB". */
export function tamanhoEmPalavra(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}
