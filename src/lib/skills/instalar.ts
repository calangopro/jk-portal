/**
 * As skills da JK no painel (cartão 149): a parte pura.
 *
 * Uma skill é uma pasta com um `SKILL.md` na raiz. O painel guarda cada uma
 * como um zip com a PASTA dentro (`<nome>/SKILL.md`), que serve para os dois
 * lados: o Claude Code descompacta em `~/.claude/skills`, e o claude.ai aceita
 * o mesmo zip em Configurações, Recursos, Skills.
 *
 * O comando de instalar é um `curl ... | sh`. O script que o painel devolve
 * leva um link assinado de cada zip, curto, e não a chave: quem lê o script
 * depois não ganha acesso a nada.
 */

/** As skills da JK. Skill nova da JK entra aqui e no `npm run skills:subir`. */
export const SKILLS_DA_JK = ["jkaliancas-gerar-imagem", "jk-criativos", "jkaliancas-feed", "jkaliancas-fotos-lojas", "jkaliancas-gerar-video"] as const;

/** O nome da skill vira pasta no computador de quem instala: só letras minúsculas, números e hífen. */
export const nomeValido = (nome: string) => /^[a-z0-9][a-z0-9-]{1,62}$/.test(nome);

export const shaValido = (sha: string) => /^[a-f0-9]{64}$/.test(sha);

/** Link assinado do Storage: https e nada que feche aspas simples no shell. */
export const linkSeguro = (url: string) => /^https:\/\/[^\s'"`\\$]+$/.test(url);

export type SkillParaInstalar = { nome: string; url: string; sha256: string };

/** `?so=a,b`: só estas. Vazio ou ausente, todas. Nome que não é de skill é ignorado. */
export function lerFiltro(so: string | null): string[] | null {
  if (!so) return null;
  const nomes = so.split(",").map((s) => s.trim()).filter(nomeValido);
  return nomes.length ? nomes : null;
}

/** Script que avisa o erro e sai, para o `curl | sh` não terminar calado. */
export function scriptDeErro(mensagem: string): string {
  const limpa = mensagem.replace(/[^\p{L}\p{N} .,:;()/_@-]/gu, " ");
  return `#!/bin/sh\necho 'Skills da JK: ${limpa}' >&2\nexit 1\n`;
}

/**
 * O script de instalação. Confere o sha256 de cada zip antes de descompactar,
 * guarda a versão anterior de cada skill em `~/.claude/skills-antes/` e só
 * então troca a pasta. `CLAUDE_SKILLS_DIR` muda o destino (para testar numa
 * pasta limpa, por exemplo).
 */
export function scriptDeInstalar(skills: SkillParaInstalar[], painel: string): string {
  const validas = skills.filter((s) => nomeValido(s.nome) && shaValido(s.sha256) && linkSeguro(s.url));
  if (!validas.length) return scriptDeErro("nenhuma skill para instalar.");
  const linhas = validas.map((s) => `instalar '${s.nome}' '${s.url}' '${s.sha256}'`);
  return `#!/bin/sh
# Skills da JK Alianças, geradas pelo painel (${painel}).
# Os links abaixo valem por poucos minutos.
set -eu
DESTINO="\${CLAUDE_SKILLS_DIR:-$HOME/.claude/skills}"
ANTES="$HOME/.claude/skills-antes/$(date +%Y%m%d-%H%M%S)"
command -v unzip >/dev/null 2>&1 || { echo "Skills da JK: falta o unzip neste computador." >&2; exit 1; }
command -v curl >/dev/null 2>&1 || { echo "Skills da JK: falta o curl neste computador." >&2; exit 1; }
TMP=$(mktemp -d)
trap 'rm -rf "$TMP"' EXIT
mkdir -p "$DESTINO"

soma() {
  if command -v shasum >/dev/null 2>&1; then shasum -a 256 "$1" | cut -d' ' -f1; else sha256sum "$1" | cut -d' ' -f1; fi
}

instalar() {
  nome=$1; url=$2; sha=$3
  curl -fsSL "$url" -o "$TMP/$nome.zip" || { echo "  erro: não baixou $nome" >&2; return 1; }
  if [ "$(soma "$TMP/$nome.zip")" != "$sha" ]; then echo "  erro: $nome chegou diferente do que o painel guardou" >&2; return 1; fi
  mkdir -p "$TMP/x-$nome"
  unzip -q "$TMP/$nome.zip" -d "$TMP/x-$nome"
  if [ ! -f "$TMP/x-$nome/$nome/SKILL.md" ]; then echo "  erro: $nome sem SKILL.md" >&2; return 1; fi
  if [ -d "$DESTINO/$nome" ]; then mkdir -p "$ANTES"; mv "$DESTINO/$nome" "$ANTES/$nome"; fi
  mv "$TMP/x-$nome/$nome" "$DESTINO/$nome"
  echo "  ok  $nome"
}

echo "Instalando as skills da JK em $DESTINO"
${linhas.join("\n")}
if [ -d "$ANTES" ]; then echo "As versões anteriores ficaram em $ANTES"; fi
echo "Pronto. Abra uma conversa nova do Claude para as skills aparecerem."
`;
}

/** O comando que a tela e o conector mostram. A chave é de cada pessoa. */
export function comandoDeInstalar(base: string, chave = "jk_SUA_CHAVE"): string {
  return `curl -fsSL -H "Authorization: Bearer ${chave}" ${base}/api/skills/instalar | sh`;
}

/** Lê o `description` do cabeçalho de um SKILL.md (linha única ou em bloco `>`/`|`). */
export function descricaoDoSkillMd(texto: string): string | null {
  const m = /^---\r?\n([\s\S]*?)\r?\n---/.exec(texto);
  if (!m) return null;
  const linhas = m[1].split(/\r?\n/);
  const i = linhas.findIndex((l) => /^description:/.test(l));
  if (i < 0) return null;
  let valor = linhas[i].replace(/^description:\s*/, "");
  if (/^[>|][-+]?$/.test(valor)) {
    const resto: string[] = [];
    for (const l of linhas.slice(i + 1)) {
      if (/^\S/.test(l)) break;
      resto.push(l.trim());
    }
    valor = resto.join(" ");
  }
  valor = valor.trim().replace(/^["']|["']$/g, "").trim();
  return valor || null;
}
