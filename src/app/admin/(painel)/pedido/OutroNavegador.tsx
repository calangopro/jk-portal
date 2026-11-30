"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";

/**
 * O clique em anúncio que veio de OUTRO navegador da mesma pessoa (cartão 119):
 * quem clicou no navegador do Instagram e comprou pelo Safari. A pessoa é o
 * telefone ou o e-mail do pedido, casado com outro pedido ou com um cadastro
 * (`chegadas_da_pessoa`, 0227). Sem nada, o bloco não aparece.
 */

type Clique = { em: string; canal: string | null; campaign: string | null; content: string | null; medium: string | null };

const quando = (iso: string) =>
  new Date(iso).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
const CANAL: Record<string, string> = { meta: "Instagram e Facebook", google_ads: "Google Ads", tiktok: "TikTok" };
const legivel = (v: string | null) => {
  if (!v) return null;
  try {
    return decodeURIComponent(v.replace(/\+/g, " "));
  } catch {
    return v;
  }
};

export function OutroNavegador({ numero }: { numero: number }) {
  const [cliques, setCliques] = useState<Clique[]>([]);
  useEffect(() => {
    let vivo = true;
    setCliques([]);
    void (async () => {
      try {
        const { data, error } = await createClient().rpc("chegadas_da_pessoa", { p_numero: numero });
        if (!vivo || error || !Array.isArray(data)) return;
        setCliques(
          (data as Record<string, unknown>[])
            .map((c) => ({
              em: String(c.em ?? ""),
              canal: (c.canal as string | null) ?? null,
              campaign: (c.campaign as string | null) ?? null,
              content: (c.content as string | null) ?? null,
              medium: (c.medium as string | null) ?? null,
            }))
            .filter((c) => c.em),
        );
      } catch {
        // Sem rede ou sem acesso: o bloco simplesmente não aparece.
      }
    })();
    return () => {
      vivo = false;
    };
  }, [numero]);

  if (cliques.length === 0) return null;
  return (
    <div className="mt-2 rounded-[10px] bg-ink/[0.04] px-2.5 py-2">
      <p className="text-xs font-semibold text-ink">Clique em anúncio em outro navegador da mesma pessoa</p>
      <p className="mt-0.5 text-[0.7rem] leading-snug text-muted">
        Ligado pelo telefone ou e-mail de outro pedido ou cadastro. É o caso de quem clica no anúncio dentro do Instagram e compra
        depois pelo Safari ou pela busca do Google.
      </p>
      <ul className="mt-1.5 space-y-1 text-xs text-ink">
        {cliques.slice(0, 5).map((c, i) => (
          <li key={i} className="[overflow-wrap:anywhere]">
            <span className="font-semibold">{quando(c.em)}</span> · {CANAL[c.canal ?? ""] ?? c.canal ?? "Anúncio"}
            {legivel(c.campaign) ? ` · ${legivel(c.campaign)}` : ""}
            {legivel(c.content) ? ` · ${legivel(c.content)}` : ""}
          </li>
        ))}
      </ul>
    </div>
  );
}
