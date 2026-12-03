import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  caminhoValido, conferirArquivo, conferirArquivosDaFicha, conferirDecisao, conferirFicha, ehId, ehProporcao, nomeDoArquivo,
  nomeParaBaixar, ordenar, MAX_ARQUIVOS,
  type ArquivoDoCriativo, type EstadoDoCriativo, type Estilo, type FichaDoCriativo, type Objetivo, type Proporcao, type TipoDoCriativo,
} from "./criativos";

/**
 * Os criativos para aprovar no banco (0258) e no balde privado `criativos`.
 * A tela, as ações e o script de subida chamam daqui; a escrita é só da chave
 * de serviço, e quem chama já conferiu a área (subir) ou a diretoria (decidir).
 */

export const BALDE = "criativos";
/** Duas horas: dá para assistir, decidir e baixar sem o link vencer no meio. */
const VALIDADE = 2 * 60 * 60;

export type Resultado<T = object> = ({ ok: true } & T) | { ok: false; erro: string };
const falha = (erro: string): { ok: false; erro: string } => ({ ok: false, erro });

export type ArquivoNaTela = ArquivoDoCriativo & { url: string | null; baixar: string | null; capaUrl: string | null };

export type Criativo = FichaDoCriativo & {
  id: string;
  estado: EstadoDoCriativo;
  arquivos: ArquivoNaTela[];
  recusaMotivo: string;
  recusaMelhorar: string;
  nota: string;
  criadoEm: string;
  criadoPor: string | null;
  decididoEm: string | null;
  decididoPor: string | null;
  noGerenciadorEm: string | null;
  noGerenciadorPor: string | null;
  substitui: string | null;
  /** Título da peça que esta substitui, para a tela dizer "versão nova de...". */
  substituiTitulo: string | null;
  /** A versão nova que já substitui esta (só em recusada). */
  substituidaPor: string | null;
  origem: "painel" | "claude";
};

type Linha = {
  id: string; titulo: string; tipo: TipoDoCriativo; objetivo: Objetivo; estilo: Estilo; motivo: string; produto: string | null;
  link: string | null; texto_principal: string | null; titulo_anuncio: string | null; fala: string | null; arquivos: unknown;
  estado: EstadoDoCriativo; recusa_motivo: string | null; recusa_melhorar: string | null; nota: string | null;
  decidido_por: string | null; decidido_em: string | null; no_gerenciador_em: string | null; no_gerenciador_por: string | null;
  substitui: string | null; origem: "painel" | "claude"; criado_por: string | null; criado_em: string;
};

function lerArquivos(v: unknown): ArquivoDoCriativo[] {
  if (!Array.isArray(v)) return [];
  return v
    .filter((a): a is Record<string, unknown> => Boolean(a) && typeof a === "object")
    .filter((a) => typeof a.caminho === "string" && ehProporcao(a.proporcao))
    .map((a) => ({
      proporcao: a.proporcao as Proporcao,
      caminho: String(a.caminho),
      mime: String(a.mime ?? ""),
      tamanho: Number(a.tamanho) || 0,
      duracao: a.duracao == null ? null : Number(a.duracao) || null,
      capa: typeof a.capa === "string" ? a.capa : null,
      ordem: Number(a.ordem) || 1,
    }))
    .sort((a, b) => a.ordem - b.ordem);
}

/** Todos os criativos, com os links assinados dos arquivos. Arquivados ficam de fora salvo quando pedidos. */
export async function lerCriativos(db: SupabaseClient, opcoes: { comArquivados?: boolean } = {}): Promise<{ criativos: Criativo[]; erro: string | null }> {
  let q = db.from("trafego_criativos").select("*").order("criado_em", { ascending: false }).limit(300);
  if (!opcoes.comArquivados) q = q.neq("estado", "arquivado");
  const { data, error } = await q;
  if (error) return { criativos: [], erro: `Não deu para ler os criativos: ${error.message}` };
  const linhas = (data ?? []) as Linha[];

  // Os links assinados saem de uma vez, num pedido só ao armazenamento.
  const caminhos = new Set<string>();
  const arquivosDe = new Map<string, ArquivoDoCriativo[]>();
  for (const l of linhas) {
    const arqs = lerArquivos(l.arquivos);
    arquivosDe.set(l.id, arqs);
    for (const a of arqs) {
      caminhos.add(a.caminho);
      if (a.capa) caminhos.add(a.capa);
    }
  }
  const assinado = new Map<string, string>();
  if (caminhos.size) {
    const { data: urls } = await db.storage.from(BALDE).createSignedUrls([...caminhos], VALIDADE);
    for (const u of urls ?? []) if (u.path && u.signedUrl) assinado.set(u.path, u.signedUrl);
  }

  const pessoas = new Set<string>();
  for (const l of linhas) for (const p of [l.criado_por, l.decidido_por, l.no_gerenciador_por]) if (p) pessoas.add(p);
  const nomes = new Map<string, string>();
  if (pessoas.size) {
    const { data: perfis } = await db.from("profiles").select("id, full_name").in("id", [...pessoas]);
    for (const p of perfis ?? []) nomes.set(p.id as string, ((p.full_name as string | null) ?? "").split(" ")[0] || "Alguém");
  }
  const nome = (id: string | null) => (id ? nomes.get(id) ?? "Alguém" : null);

  const tituloDe = new Map(linhas.map((l) => [l.id, l.titulo]));
  const substituidaPor = new Map<string, string>();
  for (const l of linhas) if (l.substitui) substituidaPor.set(l.substitui, l.id);

  const criativos: Criativo[] = linhas.map((l) => ({
    id: l.id,
    titulo: l.titulo,
    tipo: l.tipo,
    objetivo: l.objetivo,
    estilo: l.estilo,
    motivo: l.motivo,
    produto: l.produto ?? "",
    link: l.link ?? "",
    textoPrincipal: l.texto_principal ?? "",
    tituloAnuncio: l.titulo_anuncio ?? "",
    fala: l.fala ?? "",
    estado: l.estado,
    arquivos: (arquivosDe.get(l.id) ?? []).map((a) => {
      const url = assinado.get(a.caminho) ?? null;
      return {
        ...a,
        url,
        baixar: url ? `${url}&download=${encodeURIComponent(nomeParaBaixar(l.titulo, a))}` : null,
        capaUrl: a.capa ? assinado.get(a.capa) ?? null : null,
      };
    }),
    recusaMotivo: l.recusa_motivo ?? "",
    recusaMelhorar: l.recusa_melhorar ?? "",
    nota: l.nota ?? "",
    criadoEm: l.criado_em,
    criadoPor: nome(l.criado_por),
    decididoEm: l.decidido_em,
    decididoPor: nome(l.decidido_por),
    noGerenciadorEm: l.no_gerenciador_em,
    noGerenciadorPor: nome(l.no_gerenciador_por),
    substitui: l.substitui,
    substituiTitulo: l.substitui ? tituloDe.get(l.substitui) ?? null : null,
    substituidaPor: substituidaPor.get(l.id) ?? null,
    origem: l.origem,
  }));
  return { criativos: ordenar(criativos), erro: null };
}

export type EnvioDeArquivo = { caminho: string; urlDeEnvio: string; cabecalhos: Record<string, string> };

/**
 * Prepara a subida dos arquivos de UMA peça: confere tipo, tamanho e
 * proporção e assina um endereço por arquivo, na pasta da peça. O navegador
 * sobe direto para o armazenamento, sem passar pela função da Vercel.
 */
export async function prepararArquivos(
  db: SupabaseClient,
  idDoCriativo: string,
  arquivos: { mime: string; tamanho: number; proporcao: string; ordem?: number }[],
): Promise<Resultado<{ envios: EnvioDeArquivo[] }>> {
  if (!ehId(idDoCriativo)) return falha("Peça sem identificador. Recarregue a tela.");
  if (!Array.isArray(arquivos) || !arquivos.length) return falha("Anexe pelo menos um arquivo.");
  if (arquivos.length > MAX_ARQUIVOS) return falha(`No máximo ${MAX_ARQUIVOS} arquivos por peça.`);
  const { data: existe } = await db.from("trafego_criativos").select("id").eq("id", idDoCriativo).maybeSingle();
  if (existe) return falha("Essa peça já foi enviada. Recarregue a tela.");

  const envios: EnvioDeArquivo[] = [];
  for (const a of arquivos) {
    const problema = conferirArquivo(a);
    if (problema) return falha(problema);
    const caminho = `${idDoCriativo}/${nomeDoArquivo(a.proporcao as Proporcao, a.mime, Number(a.ordem) || 1)}`;
    const { data, error } = await db.storage.from(BALDE).createSignedUploadUrl(caminho, { upsert: true });
    if (error || !data) return falha(`O armazenamento não aceitou preparar o envio: ${error?.message ?? "sem resposta"}`);
    envios.push({ caminho, urlDeEnvio: data.signedUrl, cabecalhos: { "content-type": a.mime, "x-upsert": "true" } });
  }
  return { ok: true, envios };
}

/** O que existe na pasta da peça, com o tamanho de cada arquivo. É a prova de que a subida aconteceu. */
async function arquivosNaPasta(db: SupabaseClient, idDoCriativo: string): Promise<Map<string, { tamanho: number; mime: string }>> {
  const { data } = await db.storage.from(BALDE).list(idDoCriativo, { limit: 100 });
  const m = new Map<string, { tamanho: number; mime: string }>();
  for (const f of data ?? []) {
    const meta = (f.metadata ?? {}) as { size?: number; mimetype?: string };
    m.set(`${idDoCriativo}/${f.name}`, { tamanho: Number(meta.size) || 0, mime: String(meta.mimetype ?? "") });
  }
  return m;
}

export type ArquivoEnviado = { caminho: string; proporcao: string; mime: string; duracao?: number | null; capa?: string | null; ordem?: number };

/**
 * Grava a peça depois que os arquivos subiram. Confere a ficha, que cada
 * caminho é da pasta da peça e que o arquivo está de fato no balde; o tamanho
 * gravado é o que o armazenamento diz, não o que a tela mandou.
 */
export async function gravarCriativo(
  db: SupabaseClient,
  entrada: {
    id: string;
    autor: string | null;
    ficha: Record<string, unknown>;
    arquivos: ArquivoEnviado[];
    substitui?: string | null;
    origem?: "painel" | "claude";
  },
): Promise<Resultado<{ id: string }>> {
  if (!ehId(entrada.id)) return falha("Peça sem identificador. Recarregue a tela.");
  const ficha = conferirFicha(entrada.ficha ?? {});
  if (!ficha.ok) return ficha;
  const lista = Array.isArray(entrada.arquivos) ? entrada.arquivos : [];
  const problemaDaLista = conferirArquivosDaFicha(ficha.ficha.tipo, lista.map((a) => ({ mime: String(a.mime ?? ""), proporcao: a.proporcao as Proporcao })));
  if (problemaDaLista) return falha(problemaDaLista);

  const naPasta = await arquivosNaPasta(db, entrada.id);
  const arquivos: ArquivoDoCriativo[] = [];
  for (const a of lista) {
    if (!caminhoValido(entrada.id, String(a.caminho)) || !ehProporcao(a.proporcao)) return falha("Arquivo fora da pasta da peça.");
    const visto = naPasta.get(a.caminho);
    if (!visto) return falha("Um dos arquivos não chegou ao armazenamento. Mande de novo.");
    const capa = a.capa && caminhoValido(entrada.id, a.capa) && naPasta.has(a.capa) ? a.capa : null;
    const duracao = Number(a.duracao);
    arquivos.push({
      proporcao: a.proporcao,
      caminho: a.caminho,
      mime: visto.mime || String(a.mime),
      tamanho: visto.tamanho,
      duracao: Number.isFinite(duracao) && duracao > 0 ? Math.round(duracao * 10) / 10 : null,
      capa,
      ordem: Number(a.ordem) || 1,
    });
  }

  let substitui: string | null = null;
  if (entrada.substitui) {
    if (!ehId(entrada.substitui)) return falha("A peça anterior não existe mais.");
    const { data: anterior } = await db.from("trafego_criativos").select("id").eq("id", entrada.substitui).maybeSingle();
    if (!anterior) return falha("A peça anterior não existe mais.");
    substitui = entrada.substitui;
  }

  const f = ficha.ficha;
  const { error } = await db.from("trafego_criativos").insert({
    id: entrada.id,
    titulo: f.titulo,
    tipo: f.tipo,
    objetivo: f.objetivo,
    estilo: f.estilo,
    motivo: f.motivo,
    produto: f.produto || null,
    link: f.link || null,
    texto_principal: f.textoPrincipal || null,
    titulo_anuncio: f.tituloAnuncio || null,
    fala: f.fala || null,
    arquivos,
    substitui,
    origem: entrada.origem ?? "painel",
    criado_por: entrada.autor,
  });
  if (error) return falha(error.code === "23505" ? "Essa peça já foi enviada." : `O banco recusou a peça: ${error.message}`);
  return { ok: true, id: entrada.id };
}

/** Muda a ficha de uma peça que ainda espera aprovação. Depois de decidida, a ficha fica como foi decidida. */
export async function editarFicha(db: SupabaseClient, id: string, entrada: Record<string, unknown>): Promise<Resultado> {
  if (!ehId(id)) return falha("Peça desconhecida.");
  const ficha = conferirFicha(entrada ?? {});
  if (!ficha.ok) return ficha;
  const f = ficha.ficha;
  const { data, error } = await db
    .from("trafego_criativos")
    .update({
      titulo: f.titulo, objetivo: f.objetivo, estilo: f.estilo, motivo: f.motivo, produto: f.produto || null, link: f.link || null,
      texto_principal: f.textoPrincipal || null, titulo_anuncio: f.tituloAnuncio || null, fala: f.fala || null,
    })
    .eq("id", id)
    .eq("estado", "para_aprovar")
    .select("id");
  if (error) return falha(`O banco recusou: ${error.message}`);
  if (!data?.length) return falha("Só dá para mudar a ficha de peça que ainda espera aprovação.");
  return { ok: true };
}

/** Aprovar, recusar, arquivar ou devolver para aprovação. Quem chama já conferiu que é da diretoria. */
export async function decidirCriativo(db: SupabaseClient, quem: string, id: string, entrada: Record<string, unknown>): Promise<Resultado> {
  if (!ehId(id)) return falha("Peça desconhecida.");
  const d = conferirDecisao(entrada ?? {});
  if (!d.ok) return d;
  const dec = d.decisao;
  const agora = new Date().toISOString();
  const mudanca: Record<string, unknown> =
    dec.estado === "aprovado"
      ? { estado: "aprovado", nota: dec.nota || null, recusa_motivo: null, recusa_melhorar: null, decidido_por: quem, decidido_em: agora }
      : dec.estado === "recusado"
        ? { estado: "recusado", recusa_motivo: dec.motivo, recusa_melhorar: dec.melhorar, nota: null, decidido_por: quem, decidido_em: agora }
        : dec.estado === "arquivado"
          ? { estado: "arquivado" }
          : { estado: "para_aprovar", nota: null, recusa_motivo: null, recusa_melhorar: null, decidido_por: null, decidido_em: null, no_gerenciador_em: null, no_gerenciador_por: null };
  const { data, error } = await db.from("trafego_criativos").update(mudanca).eq("id", id).select("id");
  if (error) return falha(`O banco recusou: ${error.message}`);
  if (!data?.length) return falha("Peça não encontrada.");
  return { ok: true };
}

/** Marca (ou desmarca) que a peça aprovada já foi subida no Gerenciador. */
export async function marcarNoGerenciador(db: SupabaseClient, quem: string, id: string, sim: boolean): Promise<Resultado> {
  if (!ehId(id)) return falha("Peça desconhecida.");
  const { data, error } = await db
    .from("trafego_criativos")
    .update(sim ? { no_gerenciador_em: new Date().toISOString(), no_gerenciador_por: quem } : { no_gerenciador_em: null, no_gerenciador_por: null })
    .eq("id", id)
    .eq("estado", "aprovado")
    .select("id");
  if (error) return falha(`O banco recusou: ${error.message}`);
  if (!data?.length) return falha("Só peça aprovada vai para o Gerenciador.");
  return { ok: true };
}
