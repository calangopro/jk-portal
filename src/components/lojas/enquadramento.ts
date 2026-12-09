import type { Imagem } from "@/lib/content/types";

/**
 * Quadro da foto de loja que segue a proporção da PRÓPRIA foto.
 *
 * O cartão cortava tudo num retângulo deitado de 3:2, e metade das fachadas é
 * vertical (9:16 e 3:4): o letreiro e o quiosque saíam cortados, e a loja
 * reclamou. Agora o quadro tem a forma da foto, dentro de dois limites. Em pé,
 * no máximo 4:5, senão um cartão só ocuparia a tela inteira do celular. Deitado,
 * no máximo 16:9. Só o que passa desses limites é cortado, e o corte segue o
 * ponto focal da foto (`focal_x`, `focal_y` em `media`), que é onde se diz "o
 * letreiro está em cima".
 */
export const MAIS_ALTA = 4 / 5;
export const MAIS_LARGA = 16 / 9;

export function enquadramento(foto: Imagem): {
  proporcao: number;
  posicao: string | undefined;
} {
  const crua = foto.width > 0 && foto.height > 0 ? foto.width / foto.height : 3 / 2;
  const proporcao = Math.min(MAIS_LARGA, Math.max(MAIS_ALTA, crua));
  const posicao =
    foto.focalX != null || foto.focalY != null
      ? `${(foto.focalX ?? 0.5) * 100}% ${(foto.focalY ?? 0.5) * 100}%`
      : undefined;
  return { proporcao, posicao };
}
