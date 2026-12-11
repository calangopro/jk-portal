/**
 * Os estados de foto de um produto, com o nome que a equipe lê na tela.
 *
 * O estado mora em `produto_foto_fila` e quem o mantém é o gatilho da
 * migration 0047, a partir das fotos. Este arquivo só dá nome e cor, e vale no
 * servidor, no navegador e no conector.
 */

export const ESTADOS = ["falta", "refazer", "aguardando", "aprovada", "na_loja", "dispensada"] as const;
export type EstadoDoProduto = (typeof ESTADOS)[number];

/** A sequência da loja: 1 produto, 2 face, 3 uso (mãos, busto ou orelha). */
export const TIPOS_DE_FOTO = ["produto", "face", "uso"] as const;
export type TipoDeFoto = (typeof TIPOS_DE_FOTO)[number];

export const ESTADOS_DA_FOTO = ["aguardando", "aprovada", "recusada", "na_loja", "substituida"] as const;
export type EstadoDaFoto = (typeof ESTADOS_DA_FOTO)[number];

export const ROTULO: Record<EstadoDoProduto, string> = {
  falta: "Falta foto",
  refazer: "Refazer",
  aguardando: "Para aprovar",
  aprovada: "Aprovada",
  na_loja: "Na loja",
  dispensada: "Dispensada",
};

/** O que cada estado pede de quem olha a tela. */
export const EXPLICACAO: Record<EstadoDoProduto, string> = {
  falta: "Ainda não tem foto nova.",
  refazer: "A foto nova foi recusada. O motivo está na nota.",
  aguardando: "Tem foto nova esperando alguém aprovar.",
  aprovada: "Pronta para ir para a loja pela planilha.",
  na_loja: "A loja já mostra a foto nova.",
  dispensada: "Não precisa de foto nova.",
};

export const COR: Record<EstadoDoProduto, string> = {
  falta: "bg-ink/[0.07] text-muted",
  refazer: "bg-wine/10 text-wine",
  aguardando: "bg-brand/25 text-brand-strong",
  aprovada: "bg-brand-strong text-white",
  na_loja: "bg-emerald-100 text-emerald-800",
  dispensada: "bg-ink/[0.04] text-muted line-through decoration-muted/40",
};

/** Cor cheia do estado, para a barra de progresso e o ponto do filtro. */
export const PONTO: Record<EstadoDoProduto, string> = {
  falta: "bg-ink/20",
  refazer: "bg-wine",
  aguardando: "bg-brand",
  aprovada: "bg-brand-strong",
  na_loja: "bg-emerald-600",
  dispensada: "bg-ink/35",
};

export const ROTULO_DO_TIPO: Record<TipoDeFoto, string> = {
  produto: "1 Produto",
  face: "2 Face",
  uso: "3 Em uso",
};

export const ROTULO_DA_FOTO: Record<EstadoDaFoto, string> = {
  aguardando: "Para aprovar",
  aprovada: "Aprovada",
  recusada: "Recusada",
  na_loja: "Na loja",
  substituida: "Substituída",
};

/**
 * Onde a peça aparece na foto 3 (uso), pela categoria e pelo nome. Namoro e
 * compromisso vão na mão direita no Brasil; casamento, na esquerda.
 */
export function cenaDeUso(nome: string, categoria: string): string {
  const t = `${nome} ${categoria}`.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
  if (t.includes("caixinha") || t.includes("porta joia")) return "Sem foto de uso: só produto e face.";
  if (t.includes("brinco")) return "Orelha de perfil, cabelo preso, pele natural.";
  if (t.includes("colar") || t.includes("gargantilha") || t.includes("corrente") || t.includes("pingente") || t.includes("conjunto")) {
    return "Busto: pescoço e colo, roupa clara e lisa, sem o rosto inteiro.";
  }
  if (t.includes("tornozeleira")) return "Tornozelo, pele natural, fundo claro.";
  if (t.includes("pulseira")) return "Pulso feminino apoiado em superfície clara.";
  if (t.includes("alianca")) {
    const lado = t.includes("casamento") && !t.includes("namoro") ? "esquerdas" : "direitas";
    return `Mãos ${lado} do casal sobre mármore branco ou linho branco. Kit com solitário: o solitário no mesmo dedo dela.`;
  }
  if (t.includes("anel") || t.includes("aneis") || t.includes("solitario")) return "Mão feminina sobre mármore branco ou linho branco.";
  return "A peça em uso, em cena limpa e clara, com luz natural.";
}

/** Conta para a barra de progresso: o que já tem foto nova resolvida. */
export const RESOLVIDO: ReadonlySet<EstadoDoProduto> = new Set(["aprovada", "na_loja", "dispensada"]);

/** Ordem de quem pega a fila: primeiro o que foi recusado (alguém já começou), depois o que falta. */
export const ESTADOS_DA_FILA: EstadoDoProduto[] = ["refazer", "falta"];

/**
 * Os tipos de foto que precisam ser refeitos (cartão 147): recusado, e sem
 * outra foto do mesmo tipo esperando, aprovada ou na loja. O estado do produto
 * é um só e "Aprovada" ganha de "Refazer" (gatilho da 0047), então um produto
 * com a face aprovada e o uso recusado aparecia como Aprovada e o uso nunca
 * voltava para a fila de geração. A fila passa a olhar foto por foto.
 * A nota é a da recusa mais recente daquele tipo.
 */
export function tiposParaRefazer(
  fotos: ReadonlyArray<{ tipo: TipoDeFoto; status: EstadoDaFoto; nota: string | null; revisadaEm: string | null }>,
): Array<{ tipo: TipoDeFoto; nota: string | null }> {
  const resolvido = new Set(fotos.filter((f) => f.status === "aguardando" || f.status === "aprovada" || f.status === "na_loja").map((f) => f.tipo));
  return TIPOS_DE_FOTO.filter((t) => !resolvido.has(t))
    .map((tipo) => {
      const recusadas = fotos
        .filter((f) => f.tipo === tipo && f.status === "recusada")
        .sort((a, b) => (b.revisadaEm ?? "").localeCompare(a.revisadaEm ?? ""));
      return recusadas.length ? { tipo, nota: recusadas[0].nota } : null;
    })
    .filter((x): x is { tipo: TipoDeFoto; nota: string | null } => x !== null);
}

/**
 * Referência ruim (cartão 140): a foto da loja não deixa a IA ler a peça
 * (pedras, friso, acabamento). Marcado e sem foto da peça de verdade, o
 * produto fica fora da geração, para não gastar geração com peça inventada.
 */
export function esperandoFotoReal(p: { referenciaRuim?: boolean; referencias?: number }): boolean {
  return Boolean(p.referenciaRuim) && !(p.referencias ?? 0);
}

export const ROTULO_REFERENCIA_RUIM = "Imagem de referência ruim";

/**
 * As fotos base do método das pratas (cartão 141), guardadas no balde `media`
 * com endereço fixo. O caminho é relativo ao balde; o conector monta a URL.
 *
 * A foto de USO de casal não se gera do zero: o modelo de imagem faz mão
 * esquerda quase sempre, mesmo pedindo a direita. O certo é EDITAR a foto de
 * uso aprovada da Cherí (1873), trocando só as alianças. A IA também mantém a
 * largura das alianças da base, então par fino usa a base fina (2887, 3,5 mm).
 * Casamento usa as mesmas fotos espelhadas, com mãos esquerdas.
 */
export const BASES_DE_FOTO = {
  estilo_produto: "referencias/bases/estilo-produto.jpg",
  estilo_face: "referencias/bases/estilo-face.jpg",
  uso_maos_direitas: "referencias/bases/uso-maos-direitas.jpg",
  uso_maos_esquerdas: "referencias/bases/uso-maos-esquerdas.jpg",
  uso_fino_maos_direitas: "referencias/bases/uso-fino-maos-direitas.jpg",
  uso_fino_maos_esquerdas: "referencias/bases/uso-fino-maos-esquerdas.jpg",
} as const;
export type BaseDeFoto = keyof typeof BASES_DE_FOTO;

/** Até esta largura (mm) a aliança é "fina" e usa a base fina. */
export const LARGURA_FINA = 3.5;

const semAcento = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");

/** A largura escrita no nome ("3mm", "3,5 mm"). Cópia da de `margem/calculo.ts`: módulo puro não importa função de irmão. */
function larguraEscrita(nome: string): number | null {
  const m = nome.toLowerCase().match(/(\d+(?:[.,]\d+)?)\s*mm/);
  if (!m) return null;
  const v = Number(m[1].replace(",", "."));
  return Number.isFinite(v) && v > 0 && v <= 20 ? v : null;
}

/**
 * Qual base de USO editar para este produto. Só par de alianças tem base
 * (mãos do casal); aliança unitária, anel e o resto ficam com nulo: a cena se
 * gera do zero e quem aprova confere a mão e o dedo.
 */
export function baseDeUso(nome: string, categoria: string): BaseDeFoto | null {
  const t = ` ${semAcento(`${nome} ${categoria}`)} `;
  const n = ` ${semAcento(nome)} `;
  const par = n.includes(" par ") || n.includes(" aliancas ");
  if (!par || !t.includes("alianc")) return null;
  const casamento = t.includes("casamento") && !t.includes("namoro");
  const largura = larguraEscrita(nome);
  const fina = largura !== null && largura <= LARGURA_FINA;
  if (casamento) return fina ? "uso_fino_maos_esquerdas" : "uso_maos_esquerdas";
  return fina ? "uso_fino_maos_direitas" : "uso_maos_direitas";
}
