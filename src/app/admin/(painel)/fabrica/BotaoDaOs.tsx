import Link from "next/link";
import { Printer } from "lucide-react";

/**
 * Abre a OS impressa do trabalho (cartão 131), em 10 x 15 cm, numa aba nova.
 * Na separação ela é o passo do dia: o papel vai junto do metal, das pedras e
 * da caixinha até a peça sair. Nas outras etapas o botão continua lá, discreto,
 * para reimprimir.
 */
export function BotaoDaOs({ referencia, etapa, className, style }: { referencia: string; etapa: string; className: string; style?: React.CSSProperties }) {
  const naSeparacao = etapa === "separacao";
  return (
    <Link
      href={`/admin/fabrica-os/${encodeURIComponent(referencia)}`}
      target="_blank"
      rel="noopener"
      prefetch={false}
      className={naSeparacao ? `${className} painel-aba-ativa border-transparent` : className}
      style={style}
    >
      <Printer size={13} aria-hidden="true" /> {naSeparacao ? "Imprimir a OS" : "OS impressa"}
    </Link>
  );
}
