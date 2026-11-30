import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { ShieldCheck } from "lucide-react";
import { comBasePath } from "@/lib/seo/base-path";
import { achar } from "./actions";
import { BuscarGarantia } from "./BuscarGarantia";

export const metadata: Metadata = {
  title: "Sua garantia",
  robots: { index: false, follow: false },
};

/**
 * A página do QR único (cartão 128): todo cartão de garantia sai da gráfica
 * com o mesmo QR, que abre aqui. O cliente digita o celular da compra e o
 * número do pedido (ou da OS), e vai para a garantia dele já aberta.
 */
export default function AcharGarantiaPage() {
  return (
    <main className="min-h-dvh bg-[#f7f3ec] px-4 py-8 text-[#1a1815]">
      <div className="mx-auto max-w-lg">
        <Link href="/" className="inline-block">
          <Image src={comBasePath("/logo.svg")} alt="JK Alianças" width={132} height={44} className="h-9 w-auto" priority />
        </Link>
        <section className="mt-6 rounded-[22px] bg-white p-5 shadow-[0_10px_30px_rgba(26,24,21,0.08)]">
          <p className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-[0.18em] text-[#84663c]">
            <ShieldCheck size={16} aria-hidden="true" /> Certificado de garantia
          </p>
          <h1 className="mt-2 text-2xl font-semibold">Acesse sua garantia</h1>
          <p className="mt-2 text-sm leading-relaxed text-[#5d5850]">
            Digite o celular que você deu na compra e o número do pedido. Você vê as suas peças, a gravação e pode registrar as datas do casal.
          </p>
          <BuscarGarantia achar={achar} />
        </section>
      </div>
    </main>
  );
}
