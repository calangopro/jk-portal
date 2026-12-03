import { ehAdmin } from "@/lib/auth/acessos";
import { requireArea } from "@/lib/auth/session";
import { createAdminClient } from "@/lib/supabase/admin";
import { lerCriativos } from "@/lib/trafego/criativos-dados";
import { decidir, editar, enviar, noGerenciador, preparar } from "./actions";
import { TelaDosCriativos } from "./Tela";

export const metadata = { title: "Criativos para aprovar" };
export const dynamic = "force-dynamic";

/**
 * Criativos para aprovar (cartão 142): a peça pronta, com o vídeo já legendado
 * e a ficha (motivo, objetivo, estilo, texto do anúncio). A diretoria aprova
 * ou recusa dizendo o que melhorar. A regra mora em `lib/trafego/criativos.ts`;
 * o desenho, em `Tela.tsx`. A leitura usa a chave de serviço depois da área,
 * porque o balde é privado e os links saem assinados.
 */
export default async function CriativosPage() {
  const perfil = await requireArea("trafego");
  const { criativos, erro } = await lerCriativos(createAdminClient());
  return (
    <TelaDosCriativos
      criativos={criativos}
      erro={erro}
      podeDecidir={ehAdmin(perfil.role)}
      acoes={{ preparar, enviar, editar, decidir, noGerenciador }}
    />
  );
}
