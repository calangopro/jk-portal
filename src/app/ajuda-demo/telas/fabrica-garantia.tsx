import { FORMATOS, ImpressaoDaGarantia, type Formato } from "@/app/admin/fabrica-garantia/[codigo]/Impressao";
import { qrEmSvg } from "@/lib/qrcode/arte";
import type { Demo } from "../tipos";

// Cartão 127: os formatos de impressão da garantia, com um código de exemplo.
async function Todos() {
  const endereco = "https://www.jkaliancas.com.br/guias/garantia/ABCDE23456";
  const qr = await qrEmSvg(endereco);
  const g = { codigo: "ABCDE23456", os: 1003, pedido: 11003, emitidaEm: "2026-11-30", pecas: [] };
  return (
    <div className="space-y-6">
      {(Object.keys(FORMATOS) as Formato[]).map((f) => (
        <ImpressaoDaGarantia key={f} g={g} qr={qr} endereco={endereco} formato={f} />
      ))}
    </div>
  );
}

const demo: Demo = { caminho: "/admin/fabrica-garantia/ABCDE23456", desenho: () => <Todos /> };
export default demo;
