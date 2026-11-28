import { BASE_PATH } from "@/lib/seo/base-path";
import { ShoppingBag } from "lucide-react";
import { FORMATOS, cenarioDoFormato, reais, type FormatoId } from "@/lib/trafego/plano";

/**
 * O visual de exemplo de uma peça: o cenário do formato (imagem do Magnific,
 * só ideia, não é foto da JK) com o gancho, o preço e o botão por cima, do jeito
 * que vai aparecer no Instagram. O texto é HTML, não está na imagem: muda junto
 * com a peça e com o preço da loja.
 *
 * Três desenhos de sobreposição, pelo tipo do formato: vídeo (legenda de Reels
 * e barra de compra), caixinha de perguntas (o adesivo de pergunta) e estático
 * (faixa de título, preço grande e botão).
 */
export function Mockup({
  formato, gancho, produto, preco, largura = 180, prioridade = false,
}: {
  formato: FormatoId;
  gancho: string;
  produto?: string;
  preco?: number | null;
  /** Largura em px; a altura sai da proporção do formato. */
  largura?: number;
  prioridade?: boolean;
}) {
  const f = FORMATOS.find((x) => x.id === formato)!;
  const c = cenarioDoFormato(formato);
  const deitado = c.altura < 1000;
  const escala = largura / 180;
  const fonte = (px: number) => `${Math.round(px * escala * 10) / 10}px`;
  const precoTexto = preco ? reais(preco) : null;

  return (
    <div
      className="relative shrink-0 overflow-hidden rounded-[14px] bg-black/10 shadow-sm ring-1 ring-black/10"
      style={{ width: largura, aspectRatio: deitado ? "4 / 5" : "9 / 16" }}
      aria-label={`Exemplo visual: ${f.nome}. ${gancho}`}
      role="img"
    >
      {/* <img> e não next/image: o otimizador recusou o webp local ("isn't a valid image") e o arquivo já é pequeno.
          Sem o otimizador, o prefixo /guias entra à mão (ver CLAUDE.md, basePath). */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={`${BASE_PATH}${c.src}`} alt="" width={c.largura} height={c.altura} loading={prioridade ? "eager" : "lazy"} decoding="async" className="absolute inset-0 h-full w-full object-cover" />

      {f.tipo === "estatico" || f.tipo === "carrossel" ? (
        <>
          <div className="absolute inset-x-0 top-0 bg-gradient-to-b from-[#f7efe4] via-[#f7efe4]/90 to-transparent px-[8%] pb-[14%] pt-[8%]">
            <p className="font-display leading-[1.1] text-[#2a211a]" style={{ fontSize: fonte(13) }}>{gancho}</p>
          </div>
          <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#f7efe4] via-[#f7efe4]/95 to-transparent px-[8%] pb-[7%] pt-[12%]">
            {produto ? <p className="font-semibold uppercase tracking-wide text-[#2a211a]/70" style={{ fontSize: fonte(7) }}>{produto}</p> : null}
            {precoTexto ? <p className="font-bold text-[#2a211a]" style={{ fontSize: fonte(15) }}>{precoTexto}</p> : null}
            <span className="mt-[4%] inline-flex items-center gap-1 rounded-full bg-[#2a211a] font-bold text-white" style={{ fontSize: fonte(7.5), padding: `${fonte(3)} ${fonte(8)}` }}>
              <ShoppingBag size={Math.round(8 * escala)} aria-hidden /> Comprar agora
            </span>
            {f.tipo === "carrossel" ? <span className="absolute bottom-[8%] right-[8%] rounded-full bg-black/50 text-white" style={{ fontSize: fonte(7), padding: `${fonte(1)} ${fonte(5)}` }}>1/5</span> : null}
          </div>
        </>
      ) : f.tipo === "catalogo" ? (
        <>
          <p className="absolute inset-x-[7%] top-[9%] text-center font-bold leading-tight text-white [text-shadow:0_1px_6px_rgb(0_0_0/0.7)]" style={{ fontSize: fonte(12) }}>{gancho}</p>
          <div className="absolute inset-x-0 bottom-0 bg-white px-[5%] py-[5%]">
            <div className="flex gap-[4%]">
              {[0, 1, 2].map((i) => (
                <div key={i} className="flex-1 rounded-[6px] bg-black/[0.06]">
                  <div className="aspect-square rounded-t-[6px] bg-gradient-to-br from-[#e8e1d6] to-[#cfc6b8]" />
                  <p className="truncate px-[6%] py-[4%] font-bold text-[#2a211a]" style={{ fontSize: fonte(6.5) }}>{i === 0 && precoTexto ? precoTexto : "R$ ..."}</p>
                </div>
              ))}
            </div>
          </div>
        </>
      ) : (
        <>
          {formato === "caixinha_perguntas" ? (
            <div className="absolute inset-x-[10%] top-[12%] overflow-hidden rounded-[10px] bg-white text-center shadow-lg">
              <p className="bg-gradient-to-r from-[#8a5cf6] to-[#e1306c] py-[4%] font-bold text-white" style={{ fontSize: fonte(7) }}>Faça uma pergunta</p>
              <p className="px-[6%] py-[6%] font-semibold leading-tight text-[#1a1a1a]" style={{ fontSize: fonte(10) }}>{gancho}</p>
            </div>
          ) : (
            <p
              className="absolute inset-x-[7%] top-[14%] text-center font-extrabold leading-tight text-white [text-shadow:0_1px_8px_rgb(0_0_0/0.8)]"
              style={{ fontSize: fonte(13) }}
            >
              {gancho}
            </p>
          )}
          <div className="absolute inset-x-[5%] bottom-[4%] flex items-center gap-[4%] rounded-[8px] bg-white/95 px-[5%] py-[4%] shadow">
            <div className="min-w-0 flex-1">
              <p className="truncate font-bold text-[#1a1a1a]" style={{ fontSize: fonte(7.5) }}>{produto || "Par de alianças"}</p>
              {precoTexto ? <p className="font-semibold text-[#1a1a1a]/70" style={{ fontSize: fonte(7) }}>{precoTexto}</p> : null}
            </div>
            <span className="shrink-0 rounded-[6px] bg-[#0866ff] font-bold text-white" style={{ fontSize: fonte(7), padding: `${fonte(3)} ${fonte(6)}` }}>Comprar</span>
          </div>
        </>
      )}
      <span className="absolute left-[5%] top-[3%] rounded-full bg-black/45 font-semibold text-white" style={{ fontSize: fonte(6.5), padding: `${fonte(1)} ${fonte(5)}` }}>
        {f.duracao ? `Vídeo ${f.proporcao.split(" ")[0]}` : f.proporcao.split(" ")[0]}
      </span>
    </div>
  );
}
