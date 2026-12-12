import { PainelDeCustoDeProducao } from "@/app/admin/(painel)/custo-de-producao/PainelDeCustoDeProducao";
import { ENCARGOS_PADRAO, contaDaProducao, custoDeProducaoDoProduto } from "@/lib/custo-de-producao/conta";
import type { Gasto, ParametrosDaProducao, ProdutoDaProducao, ProdutosDaProducao } from "@/lib/custo-de-producao/dados";
import type { Demo } from "../tipos";

// Tudo aqui é inventado e redondo: nenhum nome, salário ou conta de verdade.
const g = (id: string, nome: string, extra: Partial<Gasto>): Gasto => ({
  id,
  nome,
  setor: "fabrica",
  grupo: "outros",
  tipo: "mensal",
  valor: 0,
  beneficios: 0,
  comEncargos: false,
  parte: 1,
  confirmado: true,
  fonte: "Documento de exemplo",
  observacao: null,
  ativo: true,
  atualizado_em: "2026-11-10T12:00:00Z",
  ...extra,
});

const gastos: Gasto[] = [
  g("1", "Torneiro Exemplo", { grupo: "pessoas", valor: 4000, beneficios: 200, comEncargos: true, fonte: "Folha de exemplo" }),
  g("2", "Polidor Exemplo", { grupo: "pessoas", valor: 3000, beneficios: 200, comEncargos: true, fonte: "Folha de exemplo" }),
  g("3", "Cravador Exemplo", { grupo: "pessoas", valor: 5000, comEncargos: true, fonte: "Folha de exemplo" }),
  g("4", "Aluguel do galpão Exemplo", { grupo: "estrutura", valor: 10000, parte: 0.6, fonte: "Contrato de exemplo" }),
  g("5", "Energia", { grupo: "estrutura", valor: 2000, fonte: "Conta de exemplo" }),
  g("6", "Água", { grupo: "estrutura", valor: 300, confirmado: false, fonte: "Estimativa de exemplo" }),
  g("7", "Internet", { grupo: "estrutura", valor: 200, fonte: "Conta de exemplo" }),
  g("8", "Manutenção do torno", { grupo: "maquinas", valor: 500, confirmado: false, fonte: "Estimativa de exemplo" }),
  g("9", "Solda e lixa", { grupo: "insumos", tipo: "por_peca", valor: 4, confirmado: false, fonte: "Estimativa de exemplo" }),
  g("10", "Banho", { grupo: "insumos", tipo: "por_peca", valor: 6, fonte: "Orçamento de exemplo" }),
  g("11", "Social media Exemplo", { setor: "marketing", grupo: "pessoas", valor: 5000, comEncargos: true, fonte: "Folha de exemplo" }),
  g("12", "Auxiliar de marketing Exemplo", { setor: "marketing", grupo: "pessoas", valor: 2000, comEncargos: true, fonte: "Folha de exemplo" }),
  g("13", "Expedição Exemplo", { setor: "administrativo", grupo: "pessoas", valor: 3000, comEncargos: true, fonte: "Folha de exemplo" }),
];

const parametros: ParametrosDaProducao = { pecasPorMes: 500, encargos: ENCARGOS_PADRAO, perdaDeMetal: 0.02 };

const conta = contaDaProducao({ gastos, encargos: parametros.encargos, pecasPorMes: parametros.pecasPorMes });

const p = (codigo: string, nome: string, pecas: 1 | 2, metal: number, restoNaMargem: number, vendidos: number): ProdutoDaProducao => ({
  codigo,
  nome,
  vendidos,
  pecas,
  metal,
  restoNaMargem,
  producao: custoDeProducaoDoProduto({ metal, pecas, fabricacaoPorPeca: conta.fabricacaoPorPeca, perdaDeMetal: parametros.perdaDeMetal }),
});

const produtos: ProdutosDaProducao = {
  linhas: [
    p("1001", "Par de Alianças Exemplo Ouro 18k 3mm Abaulada", 2, 3000, 200, 90),
    p("1002", "Par de Alianças Exemplo Ouro 18k 4mm Reta", 2, 4000, 200, 70),
    p("1003", "Par de Alianças Exemplo Prata 950 4mm", 2, 100, 30, 60),
    p("1004", "Aliança Exemplo Ouro 18k 2mm Anatômica", 1, 1000, 100, 40),
    p("1005", "Anel Exemplo Prata 950 3mm", 1, 40, 30, 20),
  ],
  total: 120,
  comCustoFixo: 30,
  semMetal: 12,
};

const acao = async () => { "use server"; };

const demo: Demo = {
  caminho: "/admin/custo-de-producao",
  desenho: () => (
    <PainelDeCustoDeProducao gastos={gastos} parametros={parametros} produtos={produtos} acoes={{ salvar: acao, ligar: acao, parametros: acao }} />
  ),
};
export default demo;
