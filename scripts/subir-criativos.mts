/**
 * Sobe criativos prontos para a tela "Criativos para aprovar" (cartão 142).
 *
 *   node --experimental-strip-types scripts/subir-criativos.mts <ficha.json> --autor=<email> [--simular]
 *
 * A ficha é um JSON com `pasta` (onde estão os arquivos, relativa à ficha) e
 * `criativos`: cada um com título, tipo, objetivo, estilo, motivo, produto,
 * link, texto principal, título do anúncio, fala e a lista de arquivos com a
 * proporção. Exemplo em `entregas/anuncios-video/criativos.json` (fora do git).
 *
 * Para cada vídeo, tira uma capa do quadro de 1 segundo (ffmpeg) e mede a
 * duração (ffprobe). Os arquivos vão para o balde PRIVADO `criativos`, na
 * pasta da peça, e a peça entra como "Para aprovar", com a origem "claude".
 * Peça com o mesmo título que ainda não foi arquivada é pulada: rodar de novo
 * não duplica.
 *
 * Usa a chave de serviço do .env.local. A regra da ficha é a mesma da tela
 * (`src/lib/trafego/criativos.ts`).
 */
import { createClient } from "@supabase/supabase-js";
import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import {
  conferirArquivo, conferirArquivosDaFicha, conferirFicha, ehProporcao, nomeDoArquivo, type ArquivoDoCriativo, type Proporcao,
} from "../src/lib/trafego/criativos.ts";

function lerEnv(): Record<string, string> {
  const env: Record<string, string> = {};
  if (!existsSync(".env.local")) return env;
  for (const linha of readFileSync(".env.local", "utf8").split("\n")) {
    const m = /^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/.exec(linha);
    if (m) env[m[1]] = m[2].replace(/^["']|["']$/g, "");
  }
  return env;
}

const opcao = (nome: string) => process.argv.find((a) => a.startsWith(`--${nome}=`))?.split("=")[1];
const simular = process.argv.includes("--simular");
const fichaArq = process.argv.slice(2).find((a) => !a.startsWith("--"));
const autorEmail = opcao("autor");
if (!fichaArq || !autorEmail) {
  console.error("Uso: subir-criativos.mts <ficha.json> --autor=<email> [--simular]");
  process.exit(1);
}

const env = { ...lerEnv(), ...process.env } as Record<string, string | undefined>;
if (!env.NEXT_PUBLIC_SUPABASE_URL || !env.SUPABASE_SERVICE_ROLE_KEY) {
  console.error("Faltam NEXT_PUBLIC_SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY no .env.local.");
  process.exit(1);
}
const db = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
const BALDE = "criativos";
const MIME: Record<string, string> = { mp4: "video/mp4", mov: "video/quicktime", jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp" };

const { data: autor } = await db.from("profiles").select("id, full_name").eq("email", autorEmail).maybeSingle();
if (!autor) {
  console.error(`Nenhum perfil com o e-mail ${autorEmail}.`);
  process.exit(1);
}

const manifesto = JSON.parse(readFileSync(fichaArq, "utf8")) as { pasta?: string; criativos: Record<string, unknown>[] };
const pasta = resolve(dirname(fichaArq), manifesto.pasta ?? ".");
const temporaria = mkdtempSync(join(tmpdir(), "criativos-"));

const { data: existentes } = await db.from("trafego_criativos").select("titulo").neq("estado", "arquivado");
const jaTem = new Set((existentes ?? []).map((e) => String(e.titulo)));

let subidos = 0;
let pulados = 0;
try {
  for (const item of manifesto.criativos) {
    const ficha = conferirFicha(item);
    if (!ficha.ok) throw new Error(`${String(item.titulo)}: ${ficha.erro}`);
    if (jaTem.has(ficha.ficha.titulo)) {
      console.log(`pulado (já existe): ${ficha.ficha.titulo}`);
      pulados++;
      continue;
    }
    const lista = (item.arquivos as { arquivo: string; proporcao: string }[]) ?? [];
    const preparados = lista.map((a, i) => {
      const caminhoLocal = join(pasta, a.arquivo);
      if (!existsSync(caminhoLocal)) throw new Error(`Arquivo não encontrado: ${caminhoLocal}`);
      if (!ehProporcao(a.proporcao)) throw new Error(`Proporção desconhecida em ${a.arquivo}`);
      const ext = a.arquivo.split(".").pop()!.toLowerCase();
      const mime = MIME[ext] ?? "";
      const tamanho = readFileSync(caminhoLocal).length;
      const problema = conferirArquivo({ mime, tamanho, proporcao: a.proporcao });
      if (problema) throw new Error(`${a.arquivo}: ${problema}`);
      return { caminhoLocal, mime, tamanho, proporcao: a.proporcao as Proporcao, ordem: ficha.ficha.tipo === "carrossel" ? i + 1 : 1 };
    });
    const problemaDaLista = conferirArquivosDaFicha(ficha.ficha.tipo, preparados);
    if (problemaDaLista) throw new Error(`${ficha.ficha.titulo}: ${problemaDaLista}`);

    const id = randomUUID();
    const arquivos: ArquivoDoCriativo[] = [];
    for (const p of preparados) {
      const caminho = `${id}/${nomeDoArquivo(p.proporcao, p.mime, p.ordem)}`;
      let duracao: number | null = null;
      let capa: string | null = null;
      if (p.mime.startsWith("video/")) {
        duracao = Number(execFileSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", p.caminhoLocal]).toString().trim()) || null;
        const capaLocal = join(temporaria, `${id}-${p.proporcao}.jpg`);
        execFileSync("ffmpeg", ["-v", "error", "-y", "-ss", "1", "-i", p.caminhoLocal, "-frames:v", "1", "-q:v", "3", capaLocal]);
        capa = `${id}/capa-${p.proporcao}.jpg`;
        if (!simular) {
          const { error } = await db.storage.from(BALDE).upload(capa, readFileSync(capaLocal), { contentType: "image/jpeg", upsert: true });
          if (error) throw new Error(`Capa de ${ficha.ficha.titulo}: ${error.message}`);
        }
      }
      if (!simular) {
        const { error } = await db.storage.from(BALDE).upload(caminho, readFileSync(p.caminhoLocal), { contentType: p.mime, upsert: true });
        if (error) throw new Error(`${ficha.ficha.titulo} ${p.proporcao}: ${error.message}`);
      }
      arquivos.push({ proporcao: p.proporcao, caminho, mime: p.mime, tamanho: p.tamanho, duracao: duracao ? Math.round(duracao * 10) / 10 : null, capa, ordem: p.ordem });
    }

    const f = ficha.ficha;
    if (!simular) {
      const { error } = await db.from("trafego_criativos").insert({
        id, titulo: f.titulo, tipo: f.tipo, objetivo: f.objetivo, estilo: f.estilo, motivo: f.motivo, produto: f.produto || null,
        link: f.link || null, texto_principal: f.textoPrincipal || null, titulo_anuncio: f.tituloAnuncio || null, fala: f.fala || null,
        arquivos, origem: "claude", criado_por: autor.id,
      });
      if (error) throw new Error(`${f.titulo}: o banco recusou: ${error.message}`);
    }
    subidos++;
    console.log(`${simular ? "simulado" : "subido"}: ${f.titulo} (${arquivos.map((a) => a.proporcao).join(", ")})`);
  }
} finally {
  rmSync(temporaria, { recursive: true, force: true });
}
console.log(`\n${subidos} ${simular ? "simulados" : "subidos"}, ${pulados} pulados.`);
