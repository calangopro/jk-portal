import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { cronAutorizado } from "@/lib/cron/autorizar";
import { registrarPulso } from "@/lib/cron/pulso";
import { lerItensDasPlataformas } from "@/lib/trafego/itens";
import { lerGastoDasPlataformas } from "@/lib/trafego/plataformas";
import { hojeEmSaoPaulo } from "@/lib/vendas/periodo";
import { DIAS_DA_RELEITURA_LONGA, ehReleituraLonga } from "@/lib/trafego/releitura";

/**
 * Lê o gasto de anúncio no Meta e no Google Ads e grava em `anuncios_gasto`.
 *
 * Quem chama é o `pg_cron` do Supabase, de hora em hora (migration 0060), com
 * o mesmo segredo da publicação agendada. Plataforma sem acesso não derruba a
 * outra: cada uma grava o próprio resultado em `sync_logs`, e é de lá que a
 * tela de tráfego tira "lida há X" ou o que falta configurar.
 */

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function POST(request: Request) {
  const supabase = createAdminClient();
  if (!(await cronAutorizado(request, supabase))) {
    return NextResponse.json({ erro: "segredo inválido" }, { status: 401 });
  }
  const hoje = hojeEmSaoPaulo();
  // A rotina manda corpo vazio e relê sete dias. Para preencher um período mais
  // longo de uma vez (plataforma recém-ligada), o corpo pode trazer `dias`.
  const corpo = (await request.json().catch(() => ({}))) as { dias?: unknown };
  const dias = Math.min(Math.max(Math.round(Number(corpo.dias) || 7), 1), 90);
  // Cartão 105: uma vez por semana os itens do Google são relidos por 35 dias, porque o Google
  // põe a conversão no dia do clique, até 30 dias depois.
  const longa = !corpo.dias && ehReleituraLonga(new Date());
  // O total por dia e o detalhe por campanha são leituras independentes: uma não espera nem derruba a outra.
  const [resultados, itens] = await Promise.all([
    lerGastoDasPlataformas(supabase, hoje, dias),
    lerItensDasPlataformas(supabase, hoje, dias, longa ? { google: Math.max(dias, DIAS_DA_RELEITURA_LONGA) } : {}),
  ]);
  // Cartão 105: o pulso só é bom quando nenhuma leitura falhou. Antes ficava bom mesmo com os itens
  // de campanha falhando, e ninguém via. Plataforma sem acesso não é falha (é ligação não feita).
  const falhas = [
    ...resultados.filter((r) => r.estado === "erro").map((r) => `gasto ${r.plataforma}: ${r.mensagem ?? "erro"}`),
    ...itens.filter((r) => r.estado === "erro").map((r) => `itens ${r.plataforma}: ${r.mensagem ?? "erro"}`),
  ];
  await registrarPulso(
    supabase,
    "anuncios",
    falhas.length === 0,
    falhas.length === 0 ? `${dias} dias relidos${longa ? `; itens do Google por ${DIAS_DA_RELEITURA_LONGA}` : ""}` : falhas.join(" | ").slice(0, 400),
  );
  return NextResponse.json({ resultados, itens });
}
