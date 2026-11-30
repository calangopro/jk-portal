/**
 * A aba Qualidade do catálogo (cartão 111): o que cada produto precisa para
 * vender melhor no Google e na loja, na ordem da venda de 90 dias. Conta pura,
 * sem banco e sem `server-only`: serve à tela e ao teste
 * (`npm run verificar:catalogo`).
 *
 * As tarefas saem do que o painel já sabe: o estado da foto nova, o custo e a
 * margem (só para quem administra), o prazo de produção que a loja declara e a
 * situação de venda, que é a MESMA régua dos rótulos do arquivo do Google
 * (`situacoesDeVenda` em `arquivo.ts`). Nenhuma tarefa é palpite: cada uma diz
 * o que falta e onde se resolve.
 */

export type ChaveDaTarefa = "fora_do_google" | "nunca_vendeu" | "parado" | "foto" | "custo" | "margem" | "preparo";

export type Tarefa = { chave: ChaveDaTarefa; texto: string };

/** O nome curto de cada tarefa, para o filtro. */
export const NOME_DA_TAREFA: Record<ChaveDaTarefa, string> = {
  fora_do_google: "Fora do Google",
  nunca_vendeu: "Nunca vendeu",
  parado: "Parou de vender",
  foto: "Foto nova",
  custo: "Sem custo",
  margem: "Margem baixa",
  preparo: "Sem prazo de produção",
};

/** A ordem do filtro e das etiquetas: primeiro o que tira o produto do anúncio, depois o que melhora o que já vende. */
export const ORDEM_DAS_TAREFAS: ChaveDaTarefa[] = ["fora_do_google", "nunca_vendeu", "parado", "foto", "custo", "margem", "preparo"];

export type SituacaoNaQualidade = "mais vendido" | "vende" | "parado" | "nunca vendeu" | "novo";

export type EntradaDaQualidade = {
  /** O estado da foto nova (`produto_foto_fila`). */
  estadoDaFoto: "falta" | "refazer" | "aguardando" | "aprovada" | "na_loja" | "dispensada";
  /** A situação de venda; nula quando a leitura de vendas falhou. */
  situacao: SituacaoNaQualidade | null;
  /** Os dias de produção que a loja declara; nulo quando o produto não diz. */
  diasDePreparo: number | null;
  /** Só para quem administra: undefined quando quem olha não vê custo. */
  margem?: { semCusto: boolean; abaixoDaMinima: boolean };
  /** Por que a peça não entra no arquivo do Google (a régua do arquivo); nulo quando entra. */
  foraDoGoogle?: string | null;
};

export function tarefasDoProduto(e: EntradaDaQualidade): Tarefa[] {
  const t: Tarefa[] = [];
  // Fora do arquivo, a situação de venda não vira tarefa: ela é o rótulo que o Google recebe, e a peça nem chega lá.
  if (e.foraDoGoogle) {
    t.push({ chave: "fora_do_google", texto: `Fora do arquivo do Google (${e.foraDoGoogle}): a peça não aparece no Google nem nos anúncios. Resolva na loja.` });
  } else if (e.situacao === "nunca vendeu") {
    t.push({ chave: "nunca_vendeu", texto: "Nunca vendeu desde 2025: está fora dos anúncios do Shopping (segue na listagem grátis). Reveja título, foto e preço, ou desative na loja." });
  } else if (e.situacao === "parado") {
    t.push({ chave: "parado", texto: "Vendeu antes e nada nos últimos 90 dias: reveja preço e foto." });
  }
  const foto: Partial<Record<EntradaDaQualidade["estadoDaFoto"], string>> = {
    falta: "Gerar a foto nova.",
    refazer: "Refazer a foto nova (o motivo está na nota).",
    aguardando: "Aprovar a foto nova que está esperando.",
    aprovada: "Levar a foto aprovada para a loja.",
  };
  const f = foto[e.estadoDaFoto];
  if (f) t.push({ chave: "foto", texto: f });
  if (e.margem?.semCusto) t.push({ chave: "custo", texto: "Lançar o custo: sem ele não há margem, e o Google recebe a peça como \"sem custo\"." });
  else if (e.margem?.abaixoDaMinima) t.push({ chave: "margem", texto: "Margem abaixo da mínima no preço de hoje: reveja o preço." });
  if (e.diasDePreparo === null) t.push({ chave: "preparo", texto: "Escrever na loja o prazo de produção (\"Disponível em N dias úteis\"): é o prazo de preparo que vai ao Google." });
  return t;
}

/**
 * A ordem da aba: a venda de 90 dias, da maior para a menor; sem venda, quem
 * parou antes de quem nunca vendeu (parado já provou que vende); depois o
 * nome.
 */
export function ordemDaQualidade(
  a: { vendidos: number; nome: string; situacao: SituacaoNaQualidade | null },
  b: { vendidos: number; nome: string; situacao: SituacaoNaQualidade | null },
): number {
  const peso = (s: SituacaoNaQualidade | null) => (s === "parado" ? 0 : s === "novo" ? 1 : s === "nunca vendeu" ? 2 : 1);
  return b.vendidos - a.vendidos || peso(a.situacao) - peso(b.situacao) || a.nome.localeCompare(b.nome, "pt-BR");
}
