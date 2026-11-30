/**
 * As peças do pedido do balcão (cartão 131), pensadas para tocar e não para
 * digitar: as opções prontas de cada passo, a busca no catálogo, o que a peça
 * já diz pelo nome e o resumo que aparece no cartão da peça.
 *
 * Arquivo puro (teste em `scripts/teste-balcao.mts`): só importa TIPO de outro
 * arquivo.
 */

import type { LocalDeGravacao, OndeVaiAPedra, PecaDoFormulario, TipoDePecaDaLoja } from "@/lib/vendas/producao";

export type OpcaoDeTipo = {
  chave: TipoDePecaDaLoja;
  nome: string;
  frase: string;
  /** Quantos aros de aliança a peça tem (0, 1 ou 2) e se tem anel. Decide os campos de numeração. */
  aros: 0 | 1 | 2;
  anel: boolean;
};

export const TIPOS_DE_PECA: OpcaoDeTipo[] = [
  { chave: "par", nome: "Par de alianças", frase: "Duas alianças", aros: 2, anel: false },
  { chave: "alianca", nome: "Uma aliança", frase: "Só uma", aros: 1, anel: false },
  { chave: "solitario", nome: "Anel solitário", frase: "Anel com uma pedra", aros: 0, anel: true },
  { chave: "par_solitario", nome: "Par + solitário", frase: "Duas alianças e o anel", aros: 2, anel: true },
  { chave: "meia", nome: "Meia aliança", frase: "Pedras na metade", aros: 1, anel: false },
  { chave: "anel", nome: "Outro anel", frase: "Anel sem ser solitário", aros: 0, anel: true },
  { chave: "outro", nome: "Outra peça", frase: "Corrente, brinco, pingente...", aros: 0, anel: false },
];

export const tipoDaPeca = (chave: string | undefined | null) => TIPOS_DE_PECA.find((t) => t.chave === chave) ?? null;

/** Os materiais, na ordem em que a loja mais vende. `cor` é a amostra do botão. */
export const MATERIAIS_DA_LOJA: { nome: string; cor: string }[] = [
  { nome: "Prata 950", cor: "#c9ccd1" },
  { nome: "Ouro 18k amarelo", cor: "#d9a93a" },
  { nome: "Ouro 18k branco", cor: "#e6e3da" },
  { nome: "Ouro 18k rosé", cor: "#d89a85" },
  { nome: "Ouro 10k amarelo", cor: "#c9a24c" },
  { nome: "Ouro 10k branco", cor: "#dcd9cf" },
  { nome: "Ouro 10k rosé", cor: "#c99282" },
  { nome: "Prata com ouro 18k", cor: "linear-gradient(90deg,#c9ccd1 50%,#d9a93a 50%)" },
  { nome: "Prata com banho de ouro", cor: "#e0bc62" },
  { nome: "Moeda antiga", cor: "#b8893b" },
  { nome: "Bodas (ouro de várias cores)", cor: "linear-gradient(90deg,#d9a93a 33%,#e6e3da 33% 66%,#d89a85 66%)" },
];

export const LARGURAS = ["2", "2,5", "3", "3,5", "4", "5", "6", "7", "8"];

export const PEDRAS = ["Zircônia", "Diamante", "Moissanite", "Rubi", "Safira", "Esmeralda", "Outra"];
export const TAMANHOS_DE_PEDRA = ["1", "1,25", "1,5", "2", "2,5", "3", "4", "5", "6"];
/** Quantidades prontas: 16 é a meia volta e 41 a volta completa (as regras de custo da casa). */
export const QUANTIDADES_DE_PEDRA: { n: number; nome: string }[] = [
  { n: 1, nome: "1" },
  { n: 3, nome: "3" },
  { n: 5, nome: "5" },
  { n: 7, nome: "7" },
  { n: 16, nome: "16 (meia volta)" },
  { n: 41, nome: "41 (volta completa)" },
];
export const NOME_DO_ONDE_DA_PEDRA: Record<OndeVaiAPedra, string> = { todas: "Em todas", aro1: "Aro 01", aro2: "Aro 02", anel: "No anel" };

export const LOCAIS_DE_GRAVACAO: { chave: LocalDeGravacao; nome: string; frase: string }[] = [
  { chave: "interna", nome: "Dentro", frase: "Por dentro da aliança" },
  { chave: "lateral", nome: "Lateral", frase: "Na beirada" },
  { chave: "externa", nome: "Em cima", frase: "Por fora, à vista" },
];

/** Numerações de aro que aparecem em botão. Fora delas, a pessoa digita. */
export const NUMERACOES = Array.from({ length: 28 }, (_, i) => String(i + 8));

const semAcento = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

/** O que o nome do produto do catálogo já diz da peça: preenche os botões para a loja só conferir. */
export function oQueONomeDiz(nome: string): Partial<PecaDoFormulario> {
  const t = ` ${semAcento(nome)} `;
  const antes = t.includes("+") ? t.slice(0, t.indexOf("+")) : t;
  const r: Partial<PecaDoFormulario> = {};
  if (/\bpar\b|aliancas/.test(antes)) r.tipo = /\+.*(solitario|anel)/.test(t) ? "par_solitario" : "par";
  else if (/meia alianca/.test(antes)) r.tipo = "meia";
  else if (/alianca/.test(antes)) r.tipo = "alianca";
  else if (/solitario/.test(antes)) r.tipo = "solitario";
  else if (/\banel\b/.test(antes)) r.tipo = "anel";

  if (/banhad/.test(t)) r.material = "Prata com banho de ouro";
  else if (/prata/.test(t) && /ouro|filete/.test(t)) r.material = "Prata com ouro 18k";
  else if (/prata/.test(t)) r.material = "Prata 950";
  else if (/moeda/.test(t)) r.material = "Moeda antiga";
  else if (/10k/.test(t)) r.material = /branc/.test(t) ? "Ouro 10k branco" : /rose/.test(t) ? "Ouro 10k rosé" : "Ouro 10k amarelo";
  else if (/ouro|18k/.test(t)) r.material = /branc/.test(t) ? "Ouro 18k branco" : /rose/.test(t) ? "Ouro 18k rosé" : "Ouro 18k amarelo";

  const mm = /(\d+(?:[.,]\d+)?)\s*mm/.exec(antes);
  if (mm) r.largura = mm[1].replace(".", ",");
  if (/anatom/.test(antes)) r.conforto = "anatomica";
  else if (/\breta\b/.test(antes)) r.conforto = "reta";
  if (/zirconia|cravejad|pedra|diamante|brilhante|meia volta|volta completa/.test(antes)) r.acabamento = "com_pedra";
  else if (/\blisa\b|polida|fosca/.test(antes)) r.acabamento = "lisa";
  return r;
}

export type ProdutoDaBusca = { codigo: string; nome: string; miniatura: string | null; modelo?: string | null; preco?: number | null };

/**
 * Procura no catálogo pelo que a loja digitar: o código da Tray, o modelo
 * (JK3501, "jk 35") ou palavras do nome, sem acento e em qualquer ordem. Código
 * e modelo exatos vêm primeiro.
 */
export function buscarProdutos<T extends ProdutoDaBusca>(produtos: T[], texto: string, limite = 12): T[] {
  const q = semAcento(texto).trim();
  if (!q) return [];
  const compacto = q.replace(/[^a-z0-9]/g, "");
  const palavras = q.split(/\s+/).filter(Boolean);
  const pontos: { p: T; n: number }[] = [];
  for (const p of produtos) {
    const codigo = p.codigo.toLowerCase();
    const modelo = semAcento(p.modelo ?? "").replace(/[^a-z0-9]/g, "");
    const nome = semAcento(`${p.nome} ${p.modelo ?? ""} ${p.codigo}`);
    let n = 0;
    if (compacto && (codigo === compacto || modelo === compacto)) n = 100;
    else if (compacto.length >= 3 && modelo.startsWith(compacto)) n = 80;
    else if (compacto.length >= 3 && codigo.startsWith(compacto)) n = 70;
    else if (palavras.every((w) => nome.includes(w))) n = 10;
    if (n) pontos.push({ p, n });
  }
  return pontos.sort((a, b) => b.n - a.n).slice(0, limite).map((x) => x.p);
}

/** As linhas curtas do cartão da peça, para a loja conferir de relance. */
export function resumoDaPeca(p: PecaDoFormulario): string[] {
  const linhas: string[] = [];
  const t = tipoDaPeca(p.tipo);
  const cabeca = [t && t.nome !== p.nome ? t.nome : null, p.material || null, p.largura ? `${p.largura.replace(/\s*mm$/i, "")} mm` : null].filter(Boolean);
  if (cabeca.length) linhas.push(cabeca.join(" · "));
  const forma = [p.acabamento === "lisa" ? "Lisa" : p.acabamento === "com_pedra" ? "Com pedra" : null, p.conforto === "reta" ? "Reta" : p.conforto === "anatomica" ? "Anatômica" : null].filter(Boolean);
  if (forma.length) linhas.push(forma.join(" · "));
  const aros = [p.aro1 ? `Aro 01: ${p.aro1}` : null, p.aro2 ? `Aro 02: ${p.aro2}` : null, p.anel ? `Anel: ${p.anel}` : null].filter(Boolean);
  if (aros.length) linhas.push(aros.join(" · "));
  for (const pd of p.pedras ?? []) {
    if (!pd.pedra) continue;
    linhas.push(`${pd.quantidade}x ${pd.pedra}${pd.tamanho ? ` ${pd.tamanho} mm` : ""}${pd.onde && pd.onde !== "todas" ? ` (${NOME_DO_ONDE_DA_PEDRA[pd.onde].toLowerCase()})` : ""}`);
  }
  if (p.gravacao !== "sem") {
    const locais = (p.locais ?? []).map((l) => LOCAIS_DE_GRAVACAO.find((x) => x.chave === l.local)?.nome.toLowerCase()).filter(Boolean);
    linhas.push(`Gravação ${p.gravacao === "laser" ? "a laser" : p.gravacao === "manual" ? "manual" : "a confirmar"}${locais.length ? `: ${locais.join(", ")}` : ""}`);
  }
  if (p.personalizado) linhas.push("Personalizada");
  return linhas;
}

/** O que falta na peça para ela poder ir. Lista vazia: pronta. */
export function faltaNaPeca(p: PecaDoFormulario): string[] {
  const falta: string[] = [];
  if (p.nome.trim().length < 2) falta.push("o nome da peça");
  if (p.gravacao !== "sem") {
    const locais = p.locais ?? [];
    if (locais.length) {
      if (locais.some((l) => !l.aro1.trim() && !l.aro2.trim())) falta.push("o texto da gravação");
    } else if (!p.gravar1.trim() && !p.gravar2.trim()) falta.push("o texto da gravação");
  }
  if (p.personalizado && !p.detalhes.trim()) falta.push("como é a personalização");
  return falta;
}

/** Um nome para a peça quando ela não veio do catálogo: "Par de alianças Prata 950 3 mm". */
export function nomeMontado(p: Pick<PecaDoFormulario, "tipo" | "material" | "largura" | "modelo">): string {
  const t = tipoDaPeca(p.tipo);
  return [t ? t.nome : null, p.modelo?.trim() || null, p.material || null, p.largura ? `${p.largura.replace(/\s*mm$/i, "")} mm` : null].filter(Boolean).join(" ");
}

// ------------------------------------------------------------------ valores

/** "1299,9" vira "1.299,90"; o que não é valor volta como veio. */
export function valorNaTela(texto: string): string {
  let s = String(texto ?? "").replace(/[R$\s]/g, "");
  if (!s) return "";
  if (s.includes(",")) s = s.replace(/\./g, "").replace(",", ".");
  else if (/^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, "");
  if (!/^\d+(\.\d{0,2})?$/.test(s)) return texto;
  const n = Number(s);
  if (!Number.isFinite(n)) return texto;
  return n.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

/** Troca os centavos do valor pelos pedidos (",99" num "1.300" vira "1.300,99"). Sem reais, fica só os centavos. */
export function comCentavos(texto: string, centavos: string): string {
  const c = centavos.replace(/\D/g, "").padEnd(2, "0").slice(0, 2);
  const reais = String(texto ?? "").split(",")[0].replace(/\D/g, "");
  const n = Number(reais || "0");
  return `${n.toLocaleString("pt-BR")},${c}`;
}
