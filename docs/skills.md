# Skills da JK no painel (cartão 149)

As skills do Claude que a JK usa ficam guardadas no painel, para qualquer Claude da equipe instalar com um comando.
Hoje são cinco (`SKILLS_DA_JK` em `src/lib/skills/instalar.ts`): `jkaliancas-gerar-imagem`, `jkaliancas-gerar-video`,
`jk-criativos`, `jkaliancas-feed` e `jkaliancas-fotos-lojas`.

## Instalar em outro Claude

**Claude Code** (qualquer computador), com a chave `jk_` da própria pessoa (a mesma do conector, criada em
`/admin/conector`):

```bash
curl -fsSL -H "Authorization: Bearer jk_SUA_CHAVE" https://www.jkaliancas.com.br/guias/api/skills/instalar | sh
```

Instala ou atualiza todas em `~/.claude/skills`. A versão que já estava lá vai para
`~/.claude/skills-antes/<data>`. `?so=jk-criativos,jkaliancas-feed` no endereço instala só essas, e
`CLAUDE_SKILLS_DIR=/outra/pasta` muda o destino. Depois, abrir uma conversa nova. Pede `curl` e `unzip`
(Mac e Linux; no Windows, pelo Git Bash ou pelo WSL).

**claude.ai e o app**: o zip de cada skill está na tela `/admin/conector`, seção Skills da JK (e em
`jk.skills.listar` pelo conector). Em Configurações, Recursos, Skills, Enviar skill, sem descompactar.

Quem gera uma chave nova em `/admin/conector` já recebe o comando de skills pronto, com a chave dentro.

## Subir uma versão nova

Depois de mexer numa skill, no Mac onde ela está:

```bash
npm run skills:subir -- --autor=SEU_EMAIL
```

Sem nomes, sobe as cinco, cada uma da cópia com o `SKILL.md` mais recente entre `~/.claude/skills` e as
pastas de plugin do app do Claude. Com um nome, só ela; com um caminho, uma pasta qualquer que tenha
`SKILL.md`. `--simular` mostra o que faria. Zip igual ao que está no painel não sobe de novo.
Skill nova da JK entra em `SKILLS_DA_JK`.

## Como funciona

- `skills` (0259): a lista, sem policy; o balde PRIVADO `skills` guarda `<nome>/<sha256>.zip`. O repositório
  é público, então as skills nunca vão para o git.
- O zip leva a pasta dentro (`<nome>/SKILL.md`): é o formato do claude.ai e o que o script espera.
- `/api/skills/instalar` confere a chave com o mesmo `identificar` do conector e devolve um script de shell
  com um link assinado de dez minutos para cada zip e o sha256 dele. A chave não vai no script. Erro também
  sai como script (`echo` do motivo e `exit 1`), senão o `curl | sh` terminaria calado.
- O script confere o sha256 antes de descompactar e só troca a pasta depois de ver o `SKILL.md`.
