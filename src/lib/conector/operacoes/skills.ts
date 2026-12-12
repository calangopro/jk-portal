import "server-only";
import { z } from "zod";
import { lerSkills, linksDasSkills, tamanhoLegivel } from "@/lib/skills/dados";
import { comandoDeInstalar } from "@/lib/skills/instalar";
import { operacao } from "../tipos";
import { painel, quando } from "./apoio";

/**
 * As skills da JK (cartão 149) pelo conector. O Claude não instala nada pela
 * sandbox (ela não tem rede nem disco): esta operação devolve a lista, o
 * comando de instalar e o zip de cada skill, e quem roda o comando é o Claude
 * Code no computador da pessoa, com a chave `jk_` dela.
 */
export const OPERACOES_SKILLS = [
  operacao({
    nome: "skills.listar",
    resumo: "As skills do Claude da JK guardadas no painel, o comando que instala todas no Claude Code e o zip de cada uma para o claude.ai.",
    detalhe:
      "Para instalar no Claude Code: rode `comando` no terminal da pessoa, trocando jk_SUA_CHAVE pela chave dela (criada em /admin/conector, a mesma do conector; no Claude Code costuma estar na linha JK_CONECTOR_CHAVE do .env.local do jk-portal). Nunca use a chave de outra pessoa. Para o claude.ai ou o app: baixe o `zip` e suba em Configurações, Recursos, Skills. Os links valem uma hora.",
    entrada: z.object({}),
    retorno: "{ skills: Array<{ nome, descricao, versao, arquivos, tamanho, atualizada_em, atualizada_por, zip }>, comando, so_algumas, painel }",
    risco: "leitura",
    async executar(_a, ctx) {
      const skills = await lerSkills(ctx.db);
      const links = await linksDasSkills(ctx.db, skills, 3600, true);
      return {
        skills: skills.map((s) => ({
          nome: s.nome,
          descricao: s.descricao,
          versao: s.versao,
          arquivos: s.arquivos,
          tamanho: tamanhoLegivel(s.tamanho),
          atualizada_em: quando(s.atualizadoEm),
          atualizada_por: s.atualizadoPor,
          zip: links.get(s.nome) ?? null,
        })),
        comando: comandoDeInstalar(ctx.base),
        so_algumas: `${ctx.base}/api/skills/instalar?so=nome-1,nome-2`,
        painel: painel(ctx, "/conector#skills"),
      };
    },
  }),
];
