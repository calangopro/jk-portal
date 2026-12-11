import { requireAdmin } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { listarCatalogo } from "@/lib/catalogo/fotos";
import { contaDaProducao } from "@/lib/custo-de-producao/conta";
import { lerGastos, lerParametrosDaProducao, produtosDaProducao, type ProdutosDaProducao } from "@/lib/custo-de-producao/dados";
import { lerFamilias, margensDoCatalogo } from "@/lib/margem/dados";
import { ligarGasto, salvarGasto, salvarParametrosDaProducao } from "./actions";
import { PainelDeCustoDeProducao } from "./PainelDeCustoDeProducao";

export const metadata = { title: "Custo de produção" };

/**
 * Custo de produção: quanto custa fabricar cada aliança.
 *
 * Fica entre as duas telas vizinhas. Custos guarda o que a empresa gasta para
 * funcionar, e Margem calcula o custo da peça com um "resto" digitado à mão.
 * Aqui a diretoria lança os gastos da FÁBRICA (folha com encargos, aluguel,
 * energia, água, internet, insumos) e as peças que ela faz por mês, e a tela
 * devolve o custo de fabricação por peça e o custo de produção de cada produto,
 * com o metal que a Margem já sabe.
 *
 * Só administrador, na tela e na RLS das duas tabelas (0202). Os valores nunca
 * entram no repositório: quem lança é gente, pelo painel.
 *
 * A lista de produtos depende da Margem. Se ela falhar, os gastos aparecem do
 * mesmo jeito e a tela diz que só a lista não veio.
 */
export default async function CustoDeProducaoPage() {
  await requireAdmin();
  const db = await createClient();
  const [gastos, parametros] = await Promise.all([lerGastos(db), lerParametrosDaProducao(db)]);

  let produtos: ProdutosDaProducao | null = null;
  if (gastos && parametros) {
    const conta = contaDaProducao({ gastos, encargos: parametros.encargos, pecasPorMes: parametros.pecasPorMes });
    try {
      const itens = (await listarCatalogo(db)).filter((p) => p.disponivel);
      const [{ parametros: daMargem, porProduto }, familias] = await Promise.all([margensDoCatalogo(db, itens), lerFamilias(db)]);
      produtos = produtosDaProducao({
        itens,
        porProduto,
        familias,
        parametros: daMargem,
        fabricacaoPorPeca: conta.fabricacaoPorPeca,
        perdaDeMetal: parametros.perdaDeMetal,
      });
    } catch (erro) {
      console.error("[custo-de-producao] produtos:", erro instanceof Error ? erro.message : erro);
    }
  }

  return (
    <PainelDeCustoDeProducao
      gastos={gastos}
      parametros={parametros}
      produtos={produtos}
      acoes={{ salvar: salvarGasto, ligar: ligarGasto, parametros: salvarParametrosDaProducao }}
    />
  );
}
