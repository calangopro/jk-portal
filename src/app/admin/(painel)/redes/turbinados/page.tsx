import { requireArea } from "@/lib/auth/session";
import { lerTurbinados } from "@/lib/redes/turbinados-dados";
import { createAdminClient } from "@/lib/supabase/admin";
import { TelaTurbinados } from "./Tela";

export const metadata = { title: "Turbinados" };

/**
 * Os posts turbinados pelo Business Suite (cartão 144). A leitura usa a chave
 * de serviço DEPOIS da área conferida, porque o gasto mora em `anuncios_itens`,
 * que só abre para a área de tráfego; `lerTurbinados` só devolve as campanhas
 * de turbinado.
 */
export default async function TurbinadosPage() {
  await requireArea("redes");
  const dados = await lerTurbinados(createAdminClient());
  return <TelaTurbinados dados={dados} />;
}
