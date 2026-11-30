import Link from "next/link";
import type { GarantiaParaImprimir } from "@/lib/garantia/dados";
import { codigoEmBlocos } from "@/lib/garantia/garantia";
import { Imprimir } from "./Imprimir";

/**
 * Os formatos de impressão. O padrão é o ADESIVO (cartão 127): a gráfica faz o
 * cartão de garantia bonito, em quantidade, com um espaço em branco, e a
 * fábrica imprime só o adesivo com o QR e o código na impressora de etiqueta.
 * O cartão inteiro continua para quem não tem o cartão da gráfica.
 */
export const FORMATOS = {
  adesivo: { nome: "Adesivo 50 x 30 mm", largura: 50, altura: 30 },
  quadrado: { nome: "Adesivo 40 x 40 mm", largura: 40, altura: 40 },
  cartao: { nome: "Cartão 85 x 55 mm", largura: 85, altura: 55 },
} as const;
export type Formato = keyof typeof FORMATOS;

/** O que sai na impressão: o adesivo (padrão) ou o cartão inteiro. Separado da página para a demonstração desenhar sem sessão. */
export function ImpressaoDaGarantia({ g, qr, endereco, formato }: { g: GarantiaParaImprimir; qr: string; endereco: string; formato: Formato }) {
  const f = FORMATOS[formato];
  const rodape = [g.pedido ? `Pedido ${g.pedido}` : null, g.os ? `OS ${g.os}` : null].filter(Boolean).join(" · ");
  return (
    <main className="min-h-dvh bg-[#e9e4da] p-6 print:bg-white print:p-0">
      <style>{`@page { size: ${f.largura}mm ${f.altura}mm; margin: 0; } @media print { body { margin: 0; } }`}</style>
      <div className="mx-auto mb-4 max-w-md space-y-3 print:hidden">
        <div className="flex items-center justify-between gap-3">
          <p className="text-sm text-[#5d5850]">{f.nome}. Na impressão, escolha tamanho real (100%) e sem margens.</p>
          <Imprimir />
        </div>
        <nav aria-label="Formato" className="flex flex-wrap gap-2">
          {(Object.keys(FORMATOS) as Formato[]).map((k) => (
            <Link
              key={k}
              href={`?formato=${k}`}
              replace
              aria-current={k === formato ? "page" : undefined}
              className={`inline-flex h-9 items-center rounded-full px-3 text-xs font-semibold ${k === formato ? "bg-[#1a1815] text-white" : "border border-[#cfc8bb] bg-white text-[#1a1815]"}`}
            >
              {FORMATOS[k].nome}
            </Link>
          ))}
        </nav>
        {formato !== "cartao" ? (
          <p className="text-xs text-[#5d5850]">Cole o adesivo no espaço do cartão de garantia da gráfica. Ele leva só o QR e o código: nome, telefone e gravação ficam na página, atrás dos 4 últimos números do celular.</p>
        ) : null}
      </div>
      {formato !== "cartao" ? (
        <article
          className="mx-auto flex items-center overflow-hidden bg-white text-[#1a1815] shadow-lg print:shadow-none"
          style={{
            width: `${f.largura}mm`, height: `${f.altura}mm`, padding: "2mm", gap: "2mm",
            flexDirection: formato === "quadrado" ? "column" : "row", justifyContent: "center",
            fontFamily: "Arial, Helvetica, sans-serif",
          }}
        >
          <div
            style={{ width: formato === "quadrado" ? "27mm" : "26mm", height: formato === "quadrado" ? "27mm" : "26mm" }}
            className="shrink-0 [&>svg]:h-full [&>svg]:w-full"
            dangerouslySetInnerHTML={{ __html: qr }}
          />
          <div className={`min-w-0 ${formato === "quadrado" ? "text-center" : ""}`}>
            <p style={{ fontSize: "5.5pt", letterSpacing: "0.12em" }} className="font-bold uppercase">Garantia JK</p>
            {formato === "quadrado" ? (
              <p style={{ fontSize: "7pt", letterSpacing: "0.06em" }} className="numeros font-bold leading-tight">{codigoEmBlocos(g.codigo)}</p>
            ) : (
              <>
                <p style={{ fontSize: "8.5pt", letterSpacing: "0.06em" }} className="numeros mt-0.5 font-bold leading-tight">{g.codigo.slice(0, 5)}</p>
                <p style={{ fontSize: "8.5pt", letterSpacing: "0.06em" }} className="numeros font-bold leading-tight">{g.codigo.slice(5)}</p>
                {g.os ? <p style={{ fontSize: "6pt" }} className="numeros mt-1 whitespace-nowrap leading-tight">OS {g.os}</p> : null}
              </>
            )}
          </div>
        </article>
      ) : (
      <article
        className="mx-auto flex overflow-hidden bg-white text-[#1a1815] shadow-lg print:shadow-none"
        style={{ width: "85mm", height: "55mm", padding: "4mm", gap: "3mm" }}
      >
        <div className="flex min-w-0 flex-1 flex-col justify-between">
          <div>
            <p style={{ fontSize: "7pt", letterSpacing: "0.14em" }} className="font-bold uppercase text-[#84663c]">Garantia</p>
            <p style={{ fontSize: "12pt" }} className="font-semibold leading-tight">JK Alianças</p>
            <p style={{ fontSize: "6.5pt" }} className="mt-1 leading-snug text-[#5d5850]">
              Aponte a câmera para o QR e registre a sua garantia.
            </p>
          </div>
          <div>
            <p style={{ fontSize: "6pt" }} className="text-[#5d5850]">Código</p>
            <p style={{ fontSize: "10pt", letterSpacing: "0.08em" }} className="numeros font-bold">{codigoEmBlocos(g.codigo)}</p>
            <p style={{ fontSize: "6pt" }} className="numeros mt-0.5 text-[#5d5850]">
              {rodape}
            </p>
          </div>
        </div>
        {/* O SVG do QR é gerado aqui no servidor, pela mesma biblioteca dos QR dos impressos. */}
        <div style={{ width: "40mm", height: "40mm" }} className="shrink-0 self-center [&>svg]:h-full [&>svg]:w-full" dangerouslySetInnerHTML={{ __html: qr }} />
      </article>
      )}
      <p className="numeros mx-auto mt-3 max-w-md break-all text-center text-xs text-[#5d5850] print:hidden">{endereco}</p>
    </main>
  );
}
