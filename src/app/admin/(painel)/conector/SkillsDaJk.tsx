import { Download, Sparkles } from "lucide-react";
import { BotaoCopiar } from "../bio/LinksParaDivulgar";

export type SkillNaTela = {
  nome: string;
  descricao: string;
  versao: number;
  tamanho: string;
  atualizada: string;
  por: string | null;
  zip: string | null;
};

/**
 * As skills da JK (cartão 149): o comando que instala todas no Claude Code e o
 * zip de cada uma para o claude.ai. Quem sobe é o `npm run skills:subir`; a
 * lista e os zips moram no banco e no balde privado `skills`.
 */
export function SkillsDaJk({ skills, comando, erro }: { skills: SkillNaTela[]; comando: string; erro: string | null }) {
  return (
    <section id="skills" aria-labelledby="titulo-skills" className="mt-10 scroll-mt-24">
      <h2 id="titulo-skills" className="flex items-center gap-2 font-display text-2xl text-ink">
        <Sparkles size={18} aria-hidden className="text-brand-nav" />
        Skills da JK
      </h2>
      <p className="mt-1 max-w-2xl text-sm text-muted">
        O jeito de trabalhar da casa, ensinado ao Claude: foto e vídeo de produto, criativos, feed e fotos das lojas. Instale no
        seu Claude para ele seguir as mesmas regras.
      </p>

      <div className="mt-4 grid gap-5 lg:grid-cols-2">
        <div className="glass min-w-0 rounded-[18px] p-5">
          <h3 className="font-medium text-ink">No Claude Code: um comando</h3>
          <p className="mt-2 text-sm text-ink/85">
            Troque <code className="rounded bg-ink/5 px-1">jk_SUA_CHAVE</code> pela sua chave (a mesma do conector, criada
            acima) e rode no terminal. Instala ou atualiza todas em <code className="rounded bg-ink/5 px-1">~/.claude/skills</code>;
            a versão que já estava lá fica guardada em <code className="rounded bg-ink/5 px-1">~/.claude/skills-antes</code>.
          </p>
          <div className="mt-3 flex items-start gap-2 rounded-[12px] border border-border bg-white/70 p-2.5">
            <code className="min-w-0 flex-1 break-all text-xs text-ink">{comando}</code>
            <BotaoCopiar valor={comando} />
          </div>
          <p className="mt-2 text-xs text-muted">
            Depois, abra uma conversa nova. Para instalar só algumas, some <code>?so=nome-1,nome-2</code> ao endereço.
          </p>
        </div>

        <div className="glass min-w-0 rounded-[18px] p-5">
          <h3 className="font-medium text-ink">No claude.ai e no app</h3>
          <ol className="mt-2 list-decimal space-y-1.5 pl-5 text-sm text-ink/85">
            <li>Baixe o zip de cada skill na lista abaixo.</li>
            <li>
              Em claude.ai, abra <strong>Configurações</strong>, <strong>Recursos</strong>, <strong>Skills</strong> e
              clique em <strong>Enviar skill</strong>.
            </li>
            <li>Escolha o zip, sem descompactar. Repita para cada uma.</li>
          </ol>
        </div>
      </div>

      {erro ? (
        <p role="alert" className="mt-4 rounded-[14px] border border-wine/30 p-4 text-sm text-wine">{erro}</p>
      ) : skills.length === 0 ? (
        <p className="mt-4 rounded-[14px] border border-dashed border-border p-5 text-sm text-muted">
          Nenhuma skill no painel ainda. Quem tem as skills no computador sobe com <code>npm run skills:subir</code>.
        </p>
      ) : (
        <ul className="mt-4 grid grid-cols-1 gap-3">
          {skills.map((s) => (
            <li key={s.nome} className="glass flex min-w-0 flex-col gap-3 rounded-[16px] p-4 sm:flex-row sm:items-start">
              <div className="min-w-0 flex-1">
                <p className="font-mono text-sm font-semibold text-ink [overflow-wrap:anywhere]">{s.nome}</p>
                <p className="mt-1 line-clamp-3 text-sm text-ink/80">{s.descricao}</p>
                <p className="mt-1.5 text-xs text-muted">
                  Versão {s.versao}, {s.tamanho}, atualizada em {s.atualizada}
                  {s.por ? ` por ${s.por}` : ""}
                </p>
              </div>
              {s.zip ? (
                <a
                  href={s.zip}
                  className="inline-flex shrink-0 items-center gap-1.5 self-start rounded-full border border-border px-3.5 py-1.5 text-xs font-semibold text-ink transition-colors hover:border-brand"
                >
                  <Download size={14} aria-hidden />
                  Baixar zip
                </a>
              ) : null}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
