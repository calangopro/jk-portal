import { requireArea } from "@/lib/auth/session";
import { createAdminClient } from "@/lib/supabase/admin";
import { lerPlano, mesPadrao, mesValido, proximoNumeroDoMes } from "@/lib/trafego/plano-dados";
import { arquivar, criar, editar, marcar, mudarEstado, salvar } from "./actions";
import { TelaDoPlano } from "./Tela";

export const metadata = { title: "Plano de criativos" };

/**
 * O plano de criativos e campanhas do tráfego (cartão 86): as pendências, a
 * estrutura sugerida das campanhas, as peças do mês com o check de cada uma e
 * a pauta de gravação. A regra mora em `lib/trafego/plano.ts`; o desenho, em
 * `Tela.tsx`. A leitura usa a chave de serviço depois da área.
 */
export default async function PlanoPage({ searchParams }: { searchParams: Promise<{ mes?: string }> }) {
  await requireArea("trafego");
  const pedido = (await searchParams).mes ?? "";
  const mes = mesValido(pedido) ? pedido : mesPadrao();
  const admin = createAdminClient();
  const [dados, inicio] = await Promise.all([lerPlano(admin, mes), proximoNumeroDoMes(admin, mes)]);
  return <TelaDoPlano dados={dados} inicio={inicio} acoes={{ salvar, mudarEstado, editar, marcar, criar, arquivar }} />;
}
