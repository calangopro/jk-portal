"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Search } from "lucide-react";
import type { GarantiaAchada } from "@/lib/garantia/dados";

type Achar = (telefone: string, numero: string) => Promise<GarantiaAchada>;

const FRASE: Record<string, string> = {
  formato: "Confira o celular com DDD e o número do pedido.",
  nao_achou: "Não achamos uma garantia com esse celular e esse número. Confira os dois: o celular é o mesmo que você deu na compra.",
  travada: "Muitas tentativas. Tente de novo daqui a uma hora, ou fale com a loja.",
  falhou: "Não deu agora. Tente de novo em alguns segundos.",
};

/** A chave em que a página da garantia acha os 4 números e abre sozinha. Só nesta aba, e sai ao usar. */
export const chaveDaAbertura = (codigo: string) => `jk:garantia:${codigo}`;

const campo = "mt-1 h-12 w-full rounded-[12px] border border-[#1a1815]/15 bg-white px-3 text-lg outline-none focus:border-[#84663c]";

export function BuscarGarantia({ achar }: { achar: Achar }) {
  const router = useRouter();
  const [telefone, setTelefone] = useState("");
  const [numero, setNumero] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const [ocupado, comecar] = useTransition();

  const enviar = (e: React.FormEvent) => {
    e.preventDefault();
    comecar(async () => {
      setErro(null);
      const r = await achar(telefone, numero);
      if (!r.ok) {
        setErro(FRASE[r.motivo] ?? FRASE.falhou);
        return;
      }
      try {
        sessionStorage.setItem(chaveDaAbertura(r.codigo), r.digitos);
      } catch {
        // Sem armazenamento, a página da garantia pede os 4 números.
      }
      router.push(`/garantia/${r.codigo}`);
    });
  };

  return (
    <form onSubmit={enviar} className="mt-5 space-y-4">
      <label className="block text-sm font-semibold">
        Seu celular, com DDD
        <input
          value={telefone}
          onChange={(e) => setTelefone(e.target.value)}
          inputMode="tel"
          autoComplete="tel-national"
          placeholder="(11) 91234-5678"
          maxLength={20}
          required
          className={campo}
        />
        <span className="mt-1 block text-xs font-normal text-[#5d5850]">O mesmo que você deu na compra.</span>
      </label>
      <label className="block text-sm font-semibold">
        Número do pedido
        <input
          value={numero}
          onChange={(e) => setNumero(e.target.value)}
          inputMode="numeric"
          placeholder="Ex.: 11735"
          maxLength={14}
          required
          className={campo}
        />
        <span className="mt-1 block text-xs font-normal text-[#5d5850]">Está no seu cartão de garantia ou no e-mail da compra.</span>
      </label>
      {erro ? <p role="alert" className="rounded-[10px] bg-[#fde8e8] px-3 py-2 text-sm font-semibold text-[#9b1c1c]">{erro}</p> : null}
      <button
        type="submit"
        disabled={ocupado}
        className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-full bg-[#1a1815] px-5 text-base font-semibold text-white disabled:opacity-60"
      >
        {ocupado ? <Loader2 size={18} className="animate-spin" aria-hidden="true" /> : <Search size={18} aria-hidden="true" />} Ver minha garantia
      </button>
    </form>
  );
}
