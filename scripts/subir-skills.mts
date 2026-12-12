/**
 * Sobe as skills da JK para o painel (cartão 149).
 *
 *   npm run skills:subir                         as quatro da JK, da versão mais nova deste Mac
 *   npm run skills:subir -- jk-criativos         só uma
 *   npm run skills:subir -- ~/pasta/minha-skill  uma pasta qualquer com SKILL.md
 *   npm run skills:subir -- --autor=email@...    grava quem subiu
 *   npm run skills:subir -- --simular            mostra o que faria, sem subir
 *
 * Onde procura cada skill pelo nome: `~/.claude/skills/<nome>` (Claude Code) e
 * as pastas de plugin do app do Claude (Cowork), e fica com a que tem o
 * SKILL.md mais recente. Zip igual ao que já está no painel (mesmo sha256) não
 * sobe de novo. Usa a chave de serviço do .env.local.
 */
import { createClient } from "@supabase/supabase-js";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { basename, dirname, join, resolve } from "node:path";
import { SKILLS_DA_JK, descricaoDoSkillMd, nomeValido } from "../src/lib/skills/instalar.ts";

function lerEnv(): Record<string, string> {
  const env: Record<string, string> = {};
  if (!existsSync(".env.local")) return env;
  for (const linha of readFileSync(".env.local", "utf8").split("\n")) {
    const m = /^([A-Z0-9_]+)=(.*)$/.exec(linha.trim());
    if (m) env[m[1]] = m[2].replace(/^["']|["']$/g, "");
  }
  return env;
}

const args = process.argv.slice(2);
const simular = args.includes("--simular");
const autor = args.find((a) => a.startsWith("--autor="))?.slice(8) ?? null;
const pedidos = args.filter((a) => !a.startsWith("--"));

const env = { ...lerEnv(), ...process.env } as Record<string, string | undefined>;
if (!env.NEXT_PUBLIC_SUPABASE_URL || !env.SUPABASE_SERVICE_ROLE_KEY) {
  console.error("Faltam NEXT_PUBLIC_SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY no .env.local.");
  process.exit(1);
}
const db = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });

/** Todas as pastas `skills/<nome>` das sessões do app do Claude (plugins do Cowork). */
function pastasDoApp(nome: string): string[] {
  const raiz = join(homedir(), "Library/Application Support/Claude/local-agent-mode-sessions");
  if (!existsSync(raiz)) return [];
  const achadas: string[] = [];
  const andar = (pasta: string, fundo: number) => {
    if (fundo > 6) return;
    let filhos;
    try {
      filhos = readdirSync(pasta, { withFileTypes: true });
    } catch {
      return;
    }
    for (const f of filhos) {
      if (!f.isDirectory()) continue;
      const caminho = join(pasta, f.name);
      if (f.name === nome && basename(pasta) === "skills" && existsSync(join(caminho, "SKILL.md"))) achadas.push(caminho);
      else andar(caminho, fundo + 1);
    }
  };
  andar(raiz, 0);
  return achadas;
}

function acharPasta(pedido: string): string | null {
  const direta = resolve(pedido.replace(/^~(?=\/)/, homedir()));
  if (existsSync(join(direta, "SKILL.md"))) return direta;
  if (!nomeValido(pedido)) return null;
  const candidatas = [join(homedir(), ".claude/skills", pedido), ...pastasDoApp(pedido)].filter((p) => existsSync(join(p, "SKILL.md")));
  candidatas.sort((a, b) => statSync(join(b, "SKILL.md")).mtimeMs - statSync(join(a, "SKILL.md")).mtimeMs);
  return candidatas[0] ?? null;
}

let autorId: string | null = null;
if (autor) {
  const { data } = await db.from("profiles").select("id").eq("email", autor).maybeSingle();
  if (!data) {
    console.error(`Ninguém no painel com o e-mail ${autor}.`);
    process.exit(1);
  }
  autorId = data.id;
}

const { data: noPainel } = await db.from("skills").select("nome, sha256, versao, caminho");
const atuais = new Map((noPainel ?? []).map((s) => [s.nome, s]));

let falhas = 0;
for (const pedido of pedidos.length ? pedidos : [...SKILLS_DA_JK]) {
  const pasta = acharPasta(pedido);
  if (!pasta) {
    console.error(`  erro: não achei a skill ${pedido} neste Mac.`);
    falhas++;
    continue;
  }
  const nome = basename(pasta);
  if (!nomeValido(nome)) {
    console.error(`  erro: ${nome} não serve de nome de skill (só minúsculas, números e hífen).`);
    falhas++;
    continue;
  }
  const descricao = descricaoDoSkillMd(readFileSync(join(pasta, "SKILL.md"), "utf8"));
  if (!descricao) {
    console.error(`  erro: ${nome} sem description no cabeçalho do SKILL.md.`);
    falhas++;
    continue;
  }

  const tmp = mkdtempSync(join(tmpdir(), "skill-"));
  try {
    const zip = join(tmp, `${nome}.zip`);
    // A pasta vai DENTRO do zip: é o formato que o claude.ai aceita, e o script de instalar espera.
    execFileSync("zip", ["-rqX", zip, nome, "-x", "*.DS_Store", "*/__pycache__/*", "*.pyc"], { cwd: dirname(pasta) });
    const bytes = readFileSync(zip);
    const sha = createHash("sha256").update(bytes).digest("hex");
    const arquivos = execFileSync("zipinfo", ["-1", zip], { encoding: "utf8" }).split("\n").filter((l) => l && !l.endsWith("/")).length;
    const atual = atuais.get(nome);
    const de = pasta.replace(homedir(), "~");

    if (atual?.sha256 === sha) {
      console.log(`  igual  ${nome} (versão ${atual.versao}, de ${de})`);
      continue;
    }
    const versao = (atual?.versao ?? 0) + 1;
    const caminho = `${nome}/${sha}.zip`;
    const linha = `${nome} versão ${versao}, ${arquivos} arquivos, ${(bytes.length / 1024).toFixed(0)} KB, de ${de}`;
    if (simular) {
      console.log(`  subiria ${linha}`);
      continue;
    }

    const { error: erroDoBalde } = await db.storage.from("skills").upload(caminho, bytes, { contentType: "application/zip", upsert: true });
    if (erroDoBalde) throw new Error(erroDoBalde.message);
    const { error } = await db.from("skills").upsert({
      nome, descricao, caminho, versao, arquivos, tamanho: bytes.length, sha256: sha, ativa: true,
      atualizado_em: new Date().toISOString(), atualizado_por: autorId,
    });
    if (error) {
      await db.storage.from("skills").remove([caminho]);
      throw new Error(error.message);
    }
    if (atual?.caminho && atual.caminho !== caminho) await db.storage.from("skills").remove([atual.caminho]);
    console.log(`  subiu  ${linha}`);
  } catch (e) {
    console.error(`  erro: ${nome}: ${(e as Error).message}`);
    falhas++;
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
}

if (falhas) process.exit(1);
