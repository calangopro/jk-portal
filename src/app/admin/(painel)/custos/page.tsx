import { requireAdmin } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { lerCustoDeFabrica, lerDespesas, lerProducao } from "@/lib/custos/dados";
import { lerResumoDeGasto } from "@/lib/trafego/dados";
import { lerResumoDeVendas } from "@/lib/vendas/dados";
import { lerResumoPorFora } from "@/lib/vendas/por-fora";
import { hojeEmSaoPaulo, primeiroDoMes } from "@/lib/vendas/periodo";
import { ligarDespesa, salvarDespesa, salvarProducao } from "./actions";
import { PainelDeCustos, type MesDaLoja } from "./PainelDeCustos";

export const metadata = { title: "Custos da empresa" };

/**
 * Custos da empresa: o que a loja gasta para funcionar, com o comprovante.
 *
 * Substitui a lista de despesas que a dona mandava de cabeça. Cada custo diz se
 * é valor exato ou estimativa e de onde o número veio, e o comprovante fica num
 * bucket privado, aberto por link que vence em uma hora.
 *
 * Só administrador, na tela, na RLS das tabelas e na policy do bucket. Os
 * valores nunca entram no repositório: quem lança é gente, pelo painel.
 *
 * Ao lado do total a tela põe o faturamento pago da loja no mês, lido dos
 * pedidos da Tray, e diz o que ainda falta na conta (custo das peças e Pix por
 * fora), para o número não ser lido como resultado.
 */
export default async function CustosPage() {
  await requireAdmin();
  const db = await createClient();
  const hoje = hojeEmSaoPaulo();
  const [despesas, vendas, porFora, gasto, producao, fabrica] = await Promise.all([
    lerDespesas(db),
    lerResumoDeVendas(db, primeiroDoMes(hoje), hoje),
    lerResumoPorFora(db, primeiroDoMes(hoje), hoje),
    lerResumoDeGasto(db, primeiroDoMes(hoje), hoje),
    lerProducao(db),
    lerCustoDeFabrica(db, hoje).catch(() => null),
  ]);

  const mes: MesDaLoja | null = vendas
    ? {
        hoje,
        diasNoMes: new Date(Date.UTC(Number(hoje.slice(0, 4)), Number(hoje.slice(5, 7)), 0)).getUTCDate(),
        pedidosPagos: vendas.totais.pagos,
        faturamento: Number(vendas.totais.valor_pago),
        porFora: porFora?.valor ?? 0,
        anuncio: gasto ? { gasto: gasto.gasto, dias: gasto.dias_com_gasto } : null,
      }
    : null;

  return (
    <PainelDeCustos
      despesas={despesas}
      mes={mes}
      fabrica={fabrica}
      producao={producao}
      acoes={{ salvar: salvarDespesa, ligar: ligarDespesa, producao: salvarProducao }}
    />
  );
}
