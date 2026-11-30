import Link from "next/link";
import { Tag } from "lucide-react";
import { lerEntrega } from "@/lib/fabrica/etapas";

/**
 * Abre a etiqueta de envio do trabalho numa aba nova (cartão 125). Retirada em
 * loja não sai pelo correio, então o botão nem aparece.
 */
export function BotaoDeEtiqueta({ referencia, entrega, className, style }: { referencia: string; entrega: string | null; className: string; style?: React.CSSProperties }) {
  if (lerEntrega(entrega)?.tipo === "retirada") return null;
  return (
    <Link href={`/admin/fabrica-etiqueta/${encodeURIComponent(referencia)}`} target="_blank" rel="noopener" prefetch={false} className={className} style={style}>
      <Tag size={13} aria-hidden="true" /> Etiqueta
    </Link>
  );
}
