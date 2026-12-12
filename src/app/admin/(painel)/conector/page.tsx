import { headers } from "next/headers";
import { requireConector } from "@/lib/auth/session";
import { createAdminClient } from "@/lib/supabase/admin";
import { origemDosCabecalhos } from "@/lib/conector/base";
import { AREAS, OPERACOES } from "@/lib/conector/operacoes";
import { BASE_PATH } from "@/lib/seo/base-path";
import { QuemEstaMexendo, nomesDoConector } from "./QuemEstaMexendo";
import { TelaDoConector, type Acesso, type Linha } from "./Tela";
import { ehAdmin } from "@/lib/auth/acessos";
import { lerSkills, linksDasSkills, tamanhoLegivel } from "@/lib/skills/dados";
import { comandoDeInstalar } from "@/lib/skills/instalar";
import { SkillsDaJk, type SkillNaTela } from "./SkillsDaJk";
import { limiteEmPalavras, operacaoLiberada } from "@/lib/conector/quem-usa";

export const metadata = { title: "Conector do Claude" };
export const dynamic = "force-dynamic";

/**
 * O conector do Claude (MCP): como ligar, quem está ligado e o que o Claude
 * fez. O servidor mora em `lib/conector/` e responde em /guias/api/mcp.
 *
 * Os acessos e o histórico ficam em tabelas sem policy (só a service_role
 * lê), então esta tela usa o cliente admin, depois do `requireConector`. Quem
 * não é administrador vê só os próprios acessos e o próprio histórico.
 */

export default async function ConectorPage() {
  const perfil = await requireConector();
  const limite = limiteEmPalavras(perfil.role);
  const admin = ehAdmin(perfil.role);
  const db = createAdminClient();
  const base = `${origemDosCabecalhos(await headers())}${BASE_PATH}`;
  const mcp = `${base}/api/mcp`;
  const nomes = nomesDoConector(perfil.fullName);

  let consultaAcessos = db
    .from("conector_chaves")
    .select("id, nome, prefixo, escopo, cliente, oauth_codigo, criado_em, ultimo_uso_em, profile_id, profiles:profile_id(full_name, email)")
    .is("revogada_em", null)
    .order("criado_em", { ascending: false });
  if (!admin) consultaAcessos = consultaAcessos.eq("profile_id", perfil.id);

  let consultaRegistro = db
    .from("conector_registro")
    .select("id, criado_em, ferramenta, operacao, risco, ok, erro, alvo, profiles:profile_id(full_name, email)")
    .not("operacao", "is", null)
    .order("criado_em", { ascending: false })
    .limit(80);
  if (!admin) consultaRegistro = consultaRegistro.eq("profile_id", perfil.id);

  const [{ data: acessos }, { data: registro }, skills] = await Promise.all([consultaAcessos, consultaRegistro, skillsDaTela(db)]);
  const lista = (acessos ?? []) as Acesso[];
  const linhas = (registro ?? []) as Linha[];

  const porArea = AREAS.map((a) => ({ ...a, ops: OPERACOES.filter((o) => o.nome.startsWith(`${a.nome}.`) && operacaoLiberada(perfil.role, o.nome)) })).filter(
    (a) => a.ops.length,
  );

  return (
    <TelaDoConector
      admin={admin}
      limite={limite}
      mcp={mcp}
      nomes={nomes}
      lista={lista}
      linhas={linhas}
      porArea={porArea}
      skills={<SkillsDaJk skills={skills.lista} erro={skills.erro} comando={comandoDeInstalar(base)} />}
      quemEstaMexendo={<QuemEstaMexendo quem={perfil.fullName ?? perfil.email ?? "?"} nomes={nomes} />}
    />
  );
}

/** As skills, com o zip de cada uma por link assinado de uma hora. Falha aqui não derruba a tela do conector. */
async function skillsDaTela(db: ReturnType<typeof createAdminClient>): Promise<{ lista: SkillNaTela[]; erro: string | null }> {
  try {
    const skills = await lerSkills(db);
    const links = await linksDasSkills(db, skills, 3600, true);
    const dia = new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", year: "numeric" });
    return {
      erro: null,
      lista: skills.map((s) => ({
        nome: s.nome,
        descricao: s.descricao,
        versao: s.versao,
        tamanho: tamanhoLegivel(s.tamanho),
        atualizada: dia.format(new Date(s.atualizadoEm)),
        por: s.atualizadoPor,
        zip: links.get(s.nome) ?? null,
      })),
    };
  } catch {
    return { lista: [], erro: "Não deu para ler as skills agora. Recarregue a página em um minuto." };
  }
}
