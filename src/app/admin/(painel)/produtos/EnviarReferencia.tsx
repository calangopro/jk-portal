"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Upload } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { nomeDeArquivo, paraJpeg } from "@/lib/catalogo/jpeg-no-navegador";
import { enviarReferencias } from "./actions";

/** O mesmo teto do servidor (`FOTOS_POR_ENVIO` em lib/catalogo/referencias.ts). */
export const FOTOS_POR_ENVIO = 8;

export type ArquivoSubido = { caminho: string; largura: number; altura: number; bytes: number };

/**
 * Sobe as fotos da peça de verdade para o balde, já em JPEG de até 2000 px.
 * Foto de celular passa de 1 MB, então vai direto do navegador; o servidor só
 * confere o caminho e registra.
 */
export async function subirFotosReais(produto: { trayId: string; nome: string }, lista: File[]): Promise<ArquivoSubido[]> {
  if (lista.length > FOTOS_POR_ENVIO) throw new Error(`Escolha no máximo ${FOTOS_POR_ENVIO} fotos por vez.`);
  const db = createClient();
  const subidos: ArquivoSubido[] = [];
  for (const [i, original] of lista.entries()) {
    const jpeg = await paraJpeg(original, 0.88);
    const caminho = `referencias/${produto.trayId}/${nomeDeArquivo(produto.nome)}-real-${Date.now()}-${i}.jpg`;
    const up = await db.storage
      .from("media")
      .upload(caminho, jpeg.arquivo, { contentType: "image/jpeg", cacheControl: "31536000", upsert: false });
    if (up.error) throw new Error(up.error.message);
    subidos.push({ caminho, largura: jpeg.largura, altura: jpeg.altura, bytes: jpeg.arquivo.size });
  }
  return subidos;
}

/**
 * O botão "Enviar" do aviso de referência ruim: abre a escolha de fotos (no
 * celular, a câmera ou a galeria) e manda na hora, sem abrir a gaveta.
 */
export function EnviarReferencia({
  produto,
  rotulo = "Enviar foto real",
  compacto = false,
  onFeito,
}: {
  produto: { id: string; trayId: string; nome: string };
  rotulo?: string;
  compacto?: boolean;
  onFeito?: (quantas: number) => void;
}) {
  const router = useRouter();
  const campo = useRef<HTMLInputElement>(null);
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [ok, setOk] = useState<number | null>(null);

  const enviar = async (arquivos: FileList | null) => {
    const lista = Array.from(arquivos ?? []);
    if (!lista.length) return;
    setErro(null);
    setOk(null);
    setEnviando(true);
    try {
      const subidos = await subirFotosReais(produto, lista);
      const r = await enviarReferencias({ productId: produto.id, arquivos: subidos });
      if (!r.ok) throw new Error(r.erro);
      setOk(r.registradas);
      onFeito?.(r.registradas);
      router.refresh();
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Não deu para enviar.");
    } finally {
      setEnviando(false);
      if (campo.current) campo.current.value = "";
    }
  };

  return (
    <span className="inline-flex min-w-0 flex-col items-start gap-1">
      <label
        className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-ink font-semibold text-white hover:bg-charcoal ${
          compacto ? "px-3 py-1.5 text-xs" : "px-4 py-2 text-sm"
        } ${enviando ? "opacity-70" : ""}`}
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          void enviar(e.dataTransfer.files);
        }}
      >
        {enviando ? <Loader2 size={13} className="animate-spin" /> : <Upload size={13} />}
        {enviando ? "Enviando…" : rotulo}
        <input
          ref={campo}
          type="file"
          multiple
          accept="image/jpeg,image/png,image/webp,image/heic"
          className="sr-only"
          disabled={enviando}
          onChange={(e) => void enviar(e.target.files)}
        />
      </label>
      {erro ? (
        <span role="alert" className="text-xs text-wine [overflow-wrap:anywhere]">
          {erro}
        </span>
      ) : ok ? (
        <span role="status" className="text-xs text-emerald-800">
          {ok === 1 ? "Foto enviada." : `${ok} fotos enviadas.`}
        </span>
      ) : null}
    </span>
  );
}
