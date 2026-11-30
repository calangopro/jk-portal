"use client";

import { useRef, useState } from "react";
import { Check, Download, LoaderCircle, Share2 } from "lucide-react";
import { comBasePath } from "@/lib/seo/base-path";
import { BYTES_POR_PARTE, POR_PARTE, emPartes, rotuloDoSalvar, tamanhoEmPalavra, type ArquivoParaBaixar, type PacoteParaBaixar } from "@/lib/redes/baixar";

/**
 * "Baixar post": põe todas as mídias de um post do painel no aparelho, sem zip.
 *
 * No celular usa a folha de compartilhar do sistema com os ARQUIVOS
 * (`navigator.share({ files })`): no iPhone ela mostra "Salvar N imagens" ou
 * "Salvar vídeo" e tudo vai para o app Fotos; no Android, para a galeria ou
 * direto para o TikTok. O Safari só aceita `share` saindo do toque, então o
 * trabalho é em dois toques: o primeiro prepara (baixa tudo para a memória do
 * aparelho, com o andamento na tela) e o segundo salva. Pacote grande demais
 * para uma folha só vai em partes, uma folha por toque.
 *
 * No computador (sem compartilhar arquivo) baixa cada arquivo separado, um
 * depois do outro, com nome legível e na ordem do carrossel.
 *
 * Cada arquivo é buscado direto no armazenamento; se o navegador recusar (a
 * regra de CORS do R2 só abre para o domínio da JK), a rota do painel entrega
 * o mesmo arquivo pelo próprio domínio.
 */

type Pronto = { arquivo: ArquivoParaBaixar; file: File };
type Estado =
  | { fase: "parado" }
  | { fase: "preparando"; feito: number; total: number; parcial: number | null }
  | { fase: "salvar"; partes: Pronto[][]; parte: number }
  | { fase: "feito"; texto: string }
  | { fase: "erro"; texto: string };

function compartilhaArquivos(): boolean {
  if (typeof navigator === "undefined" || typeof navigator.canShare !== "function" || typeof navigator.share !== "function") return false;
  // Só no aparelho de toque: no computador, baixar arquivo por arquivo é o que a pessoa espera.
  if (!window.matchMedia?.("(pointer: coarse)").matches) return false;
  try {
    return navigator.canShare({ files: [new File([new Uint8Array(1)], "teste.jpg", { type: "image/jpeg" })] });
  } catch {
    return false;
  }
}

async function lerComAndamento(r: Response, aoAndar: (fracao: number | null) => void): Promise<Blob> {
  const total = Number(r.headers.get("content-length")) || 0;
  if (!r.body) return r.blob();
  const leitor = r.body.getReader();
  const pedacos: BlobPart[] = [];
  let lido = 0;
  for (;;) {
    const { done, value } = await leitor.read();
    if (done) break;
    pedacos.push(value);
    lido += value.byteLength;
    aoAndar(total ? Math.min(1, lido / total) : null);
  }
  return new Blob(pedacos);
}

/** Busca direto no armazenamento; se o navegador recusar, pela rota do painel. */
async function buscarArquivo(postId: string, a: ArquivoParaBaixar, aoAndar: (fracao: number | null) => void): Promise<File> {
  let resposta: Response | null = null;
  try {
    const r = await fetch(a.url, { mode: "cors", credentials: "omit", cache: "no-store" });
    if (r.ok) resposta = r;
  } catch {
    // CORS ou rede: a rota do painel tenta pelo mesmo domínio.
  }
  if (!resposta) {
    const r = await fetch(comBasePath(`/api/redes/midia/${postId}/${a.n}`), { credentials: "same-origin", cache: "no-store" });
    if (r.status === 401) throw new Error("Sua sessão acabou. Entre de novo no painel e toque de novo.");
    if (!r.ok) throw new Error(`O arquivo ${a.n} não veio (erro ${r.status}). Tente de novo em instantes.`);
    resposta = r;
  }
  const blob = await lerComAndamento(resposta, aoAndar);
  return new File([blob], a.nome, { type: a.mime });
}

function baixarNoComputador(arquivos: Pronto[]): Promise<void> {
  return arquivos.reduce(
    (antes, { file }) =>
      antes.then(
        () =>
          new Promise<void>((pronto) => {
            const url = URL.createObjectURL(file);
            const a = document.createElement("a");
            a.href = url;
            a.download = file.name;
            a.rel = "noopener";
            document.body.appendChild(a);
            a.click();
            a.remove();
            // Um respiro entre um e outro: o navegador junta cliques seguidos e perde arquivos.
            setTimeout(() => {
              URL.revokeObjectURL(url);
              pronto();
            }, 450);
          }),
      ),
    Promise.resolve(),
  );
}

export function BaixarPost({ postId, quantas, compacto = false }: { postId: string; /** Quantas mídias o post tem, para o rótulo. */ quantas?: number; compacto?: boolean }) {
  const [estado, setEstado] = useState<Estado>({ fase: "parado" });
  const [aviso, alertar] = useState<string | null>(null);
  const rodando = useRef(false);

  async function preparar() {
    if (rodando.current) return;
    rodando.current = true;
    alertar(null);
    try {
      const r = await fetch(comBasePath(`/api/redes/midia/${postId}`), { credentials: "same-origin", cache: "no-store" });
      const corpo = (await r.json().catch(() => null)) as (PacoteParaBaixar & { erro?: string }) | null;
      if (!r.ok || !corpo?.arquivos) throw new Error(corpo?.erro ?? "Não deu para ler as mídias do post. Tente de novo.");
      if (!corpo.arquivos.length) throw new Error("Este post não tem foto nem vídeo guardado no painel para baixar.");

      const prontos: Pronto[] = [];
      for (const a of corpo.arquivos) {
        setEstado({ fase: "preparando", feito: prontos.length + 1, total: corpo.arquivos.length, parcial: null });
        const file = await buscarArquivo(postId, a, (f) => setEstado({ fase: "preparando", feito: prontos.length + 1, total: corpo.arquivos.length, parcial: f }));
        prontos.push({ arquivo: { ...a, tamanho: file.size }, file });
      }

      if (compartilhaArquivos()) {
        const partes = emPartes(prontos.map((p) => ({ ...p, tamanho: p.file.size })), POR_PARTE, BYTES_POR_PARTE);
        setEstado({ fase: "salvar", partes, parte: 0 });
      } else {
        await baixarNoComputador(prontos);
        setEstado({ fase: "feito", texto: prontos.length === 1 ? "Arquivo baixado. Confira na pasta de downloads." : `${prontos.length} arquivos baixados, na ordem. Confira na pasta de downloads.` });
      }
    } catch (e) {
      setEstado({ fase: "erro", texto: e instanceof Error ? e.message : "Não deu para baixar agora. Tente de novo." });
    } finally {
      rodando.current = false;
    }
  }

  async function salvar() {
    if (estado.fase !== "salvar") return;
    const parte = estado.partes[estado.parte];
    const files = parte.map((p) => p.file);
    // Pacote que esta folha não aceita (tamanho, quantidade): baixa esses arquivos em vez de falhar.
    if (!navigator.canShare({ files })) {
      await baixarNoComputador(parte);
    } else {
      try {
        await navigator.share({ files });
      } catch (e) {
        const nome = e instanceof DOMException ? e.name : "";
        if (nome === "AbortError") return; // Fechou a folha sem salvar: o botão continua ali.
        alertar(nome === "NotAllowedError" ? "O celular pediu um toque novo. Toque de novo em Salvar." : "O celular não abriu a folha de salvar. Toque de novo; se continuar, use Baixar os arquivos.");
        return;
      }
    }
    alertar(null);
    const proxima = estado.parte + 1;
    if (proxima < estado.partes.length) setEstado({ fase: "salvar", partes: estado.partes, parte: proxima });
    else setEstado({ fase: "feito", texto: "Pronto. Confira no app Fotos ou na galeria." });
  }

  const tamanhoDoBotao = compacto ? "px-3 py-1.5 text-[0.7rem]" : "px-3.5 py-2 text-xs";
  const botaoClaro = `painel-toque inline-flex items-center gap-1.5 rounded-full border border-ink/15 bg-white font-semibold text-ink ${tamanhoDoBotao}`;
  const botaoEscuro = `painel-toque inline-flex items-center gap-1.5 rounded-full bg-ink font-semibold text-white ${tamanhoDoBotao}`;

  if (estado.fase === "parado" || estado.fase === "erro" || estado.fase === "feito") {
    return (
      <div className="min-w-0">
        <button type="button" onClick={preparar} className={botaoClaro} aria-label={estado.fase !== "feito" && quantas && quantas > 1 ? `Baixar post, ${quantas} arquivos` : undefined}>
          {estado.fase === "feito" ? <Check size={13} aria-hidden="true" /> : <Download size={13} aria-hidden="true" />}
          {estado.fase === "feito" ? "Baixar de novo" : "Baixar post"}
        </button>
        {estado.fase !== "parado" ? (
          <p role={estado.fase === "erro" ? "alert" : "status"} className="mt-1.5 break-words text-xs leading-relaxed" style={{ color: estado.fase === "erro" ? "#b01919" : "#046c4e" }}>
            {estado.texto}
          </p>
        ) : null}
      </div>
    );
  }

  if (estado.fase === "preparando") {
    return (
      <div className="min-w-0" role="status" aria-live="polite">
        <button type="button" disabled className={`${botaoClaro} opacity-80`}>
          <LoaderCircle size={13} className="animate-spin" aria-hidden="true" />
          Preparando {estado.feito} de {estado.total}
          {estado.parcial !== null && estado.parcial < 1 ? ` (${Math.round(estado.parcial * 100)}%)` : ""}...
        </button>
      </div>
    );
  }

  const parte = estado.partes[estado.parte];
  const varias = estado.partes.length > 1;
  const bytes = parte.reduce((s, p) => s + p.file.size, 0);
  return (
    <div className="min-w-0">
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" onClick={salvar} className={botaoEscuro}>
          <Share2 size={13} aria-hidden="true" />
          {estado.parte > 0 ? "Próxima parte: " : ""}
          {rotuloDoSalvar(parte.map((p) => p.arquivo))}
        </button>
        <button type="button" onClick={() => baixarNoComputador(parte)} className="rounded-full px-2 py-1.5 text-[0.7rem] font-semibold text-muted underline underline-offset-2 hover:text-ink">
          Baixar os arquivos
        </button>
      </div>
      <p role="status" className="mt-1.5 text-xs leading-relaxed text-muted">
        {varias ? `Parte ${estado.parte + 1} de ${estado.partes.length}, ${tamanhoEmPalavra(bytes)}. ` : `Tudo pronto, ${tamanhoEmPalavra(bytes)}. `}
        Toque para abrir a folha do celular e escolha Salvar.
      </p>
      {aviso ? (
        <p role="alert" className="mt-1 text-xs leading-relaxed" style={{ color: "#9a4a07" }}>
          {aviso}
        </p>
      ) : null}
    </div>
  );
}
