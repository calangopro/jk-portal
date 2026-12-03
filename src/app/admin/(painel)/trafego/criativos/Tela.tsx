"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import type { LucideIcon } from "lucide-react";
import {
  Archive, Check, CheckCircle2, ChevronDown, Clapperboard, Download, GalleryHorizontal, Image as IconeImagem, Inbox, LoaderCircle,
  Pencil, Plus, RotateCcw, Send, ThumbsDown, ThumbsUp, Upload, X,
} from "lucide-react";
import { COR_DO_TOM } from "@/lib/painel/tons";
import {
  ESTILOS, OBJETIVOS, PROPORCOES, TIPOS, conferirArquivo, conferirArquivosDaFicha, conferirFicha, contar, duracaoLegivel, nomeDaProporcao,
  nomeDoEstilo, nomeDoObjetivo, nomeDoTipo, tamanhoLegivel,
  type EstadoDoCriativo, type Estilo, type Objetivo, type Proporcao, type TipoDoCriativo,
} from "@/lib/trafego/criativos";
import type { ArquivoEnviado, ArquivoNaTela, Criativo, EnvioDeArquivo, Resultado } from "@/lib/trafego/criativos-dados";
import { SeloDeTom } from "../../Pecas";
import { BotaoCopiar } from "../../bio/LinksParaDivulgar";

/**
 * Criativos para aprovar, só o desenho. Três abas: o que espera a diretoria,
 * o que pode usar (a fila de materiais aprovados) e o que foi recusado, com o
 * porquê e o que melhorar. Cada peça mostra o arquivo (vídeo já legendado),
 * a ficha (motivo, objetivo, estilo, formato) e o texto do anúncio.
 *
 * O arquivo sobe do navegador direto para o balde privado, por endereço
 * assinado; a função da Vercel só assina e confere.
 */

export type AcoesDosCriativos = {
  preparar: (id: string, arquivos: { mime: string; tamanho: number; proporcao: string; ordem?: number }[]) => Promise<Resultado<{ envios: EnvioDeArquivo[] }>>;
  enviar: (id: string, ficha: Record<string, unknown>, arquivos: ArquivoEnviado[], substitui: string | null) => Promise<Resultado<{ id: string }>>;
  editar: (id: string, ficha: Record<string, unknown>) => Promise<Resultado>;
  decidir: (id: string, decisao: Record<string, unknown>) => Promise<Resultado>;
  noGerenciador: (id: string, sim: boolean) => Promise<Resultado>;
};

type Aba = "para_aprovar" | "aprovado" | "recusado";

const campo = "h-10 w-full min-w-0 rounded-[10px] border border-border bg-white px-3 text-sm text-ink outline-none focus:border-[var(--setor)]";
const area = "w-full min-w-0 rounded-[10px] border border-border bg-white px-3 py-2 text-sm text-ink outline-none focus:border-[var(--setor)]";
const filtro = "h-10 min-w-0 max-w-full rounded-[10px] border border-border bg-white px-3 text-sm text-ink outline-none focus:border-[var(--setor)]";
const botao = "inline-flex items-center justify-center gap-1.5 rounded-[10px] px-3.5 py-2 text-sm font-semibold transition-colors disabled:opacity-50";

const ICONE_DO_TIPO: Record<TipoDoCriativo, LucideIcon> = { video: Clapperboard, imagem: IconeImagem, carrossel: GalleryHorizontal };

const dataCurta = (iso: string | null) =>
  iso ? new Date(iso).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", timeZone: "America/Sao_Paulo" }) : "";

/** Proporção pelo tamanho do quadro: o vídeo diz a própria. */
function proporcaoDoQuadro(l: number, a: number): Proporcao {
  const r = l / a;
  const perto = PROPORCOES.map((p) => {
    const [x, y] = p.id.split("x").map(Number);
    return { id: p.id, d: Math.abs(r - x / y) };
  }).sort((p, q) => p.d - q.d);
  return perto[0].id;
}

export function TelaDosCriativos({
  criativos, erro, podeDecidir, acoes,
}: { criativos: Criativo[]; erro: string | null; podeDecidir: boolean; acoes: AcoesDosCriativos }) {
  const conta = contar(criativos);
  const [aba, setAba] = useState<Aba>(conta.para_aprovar > 0 || conta.aprovado === 0 ? "para_aprovar" : "aprovado");
  const [objetivo, setObjetivo] = useState<Objetivo | "">("");
  const [estilo, setEstilo] = useState<Estilo | "">("");
  const [formulario, setFormulario] = useState<{ base: Criativo | null; modo: "novo" | "versao" | "editar" } | null>(null);
  const topo = useRef<HTMLDivElement>(null);

  const abas: { id: Aba; nome: string; Icone: LucideIcon; conta: number }[] = [
    { id: "para_aprovar", nome: "Para aprovar", Icone: Inbox, conta: conta.para_aprovar },
    { id: "aprovado", nome: "Pode usar", Icone: CheckCircle2, conta: conta.aprovado },
    { id: "recusado", nome: "Recusados", Icone: ThumbsDown, conta: conta.recusado },
  ];
  const lista = criativos.filter((c) => c.estado === aba && (!objetivo || c.objetivo === objetivo) && (!estilo || c.estilo === estilo));

  const abrir = (base: Criativo | null, modo: "novo" | "versao" | "editar") => {
    setFormulario({ base, modo });
    window.setTimeout(() => topo.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 50);
  };

  return (
    <div data-painel-largo className="grid min-w-0 grid-cols-1 gap-5" ref={topo}>
      <header className="flex min-w-0 flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <p className="eyebrow">Tráfego</p>
          <h1 className="font-display mt-1 text-3xl text-ink sm:text-4xl">Criativos para aprovar</h1>
          <p className="mt-2 max-w-3xl text-sm text-muted">
            Cada peça chega pronta, com a legenda no vídeo e a ficha: o motivo, o objetivo e o estilo. Aprovada, vai para a fila do que o tráfego pode usar. Recusada, volta com o porquê e o que melhorar.
            {podeDecidir ? null : " Quem aprova é a diretoria."}
          </p>
        </div>
        {formulario ? null : (
          <button type="button" onClick={() => abrir(null, "novo")} className={`${botao} bg-[var(--setor)] text-white hover:opacity-90`}>
            <Plus size={16} aria-hidden /> Enviar criativo
          </button>
        )}
      </header>

      {erro ? <p className="rounded-[12px] bg-red-50 px-4 py-3 text-sm text-red-800">{erro}</p> : null}

      {formulario ? (
        <Formulario
          key={`${formulario.modo}-${formulario.base?.id ?? "novo"}`}
          base={formulario.base}
          modo={formulario.modo}
          acoes={acoes}
          aoFechar={(enviado) => {
            setFormulario(null);
            if (enviado) setAba("para_aprovar");
          }}
        />
      ) : null}

      <nav aria-label="Estado dos criativos" className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1">
        {abas.map((a) => (
          <button
            key={a.id}
            type="button"
            aria-pressed={aba === a.id}
            onClick={() => setAba(a.id)}
            className={`inline-flex shrink-0 items-center gap-1.5 rounded-[12px] px-3.5 py-2 text-sm font-semibold transition-colors ${aba === a.id ? "bg-[var(--setor)] text-white" : "bg-white text-ink ring-1 ring-border hover:bg-black/[0.03]"}`}
          >
            <a.Icone size={15} aria-hidden /> {a.nome}
            <span className={`rounded-full px-1.5 text-[0.68rem] font-bold ${aba === a.id ? "bg-white/25" : "bg-black/[0.06]"}`}>{a.conta}</span>
          </button>
        ))}
      </nav>

      <div className="flex min-w-0 flex-wrap gap-2">
        <select aria-label="Filtrar por objetivo" value={objetivo} onChange={(e) => setObjetivo(e.target.value as Objetivo | "")} className={filtro}>
          <option value="">Todo objetivo</option>
          {OBJETIVOS.map((o) => <option key={o.id} value={o.id}>{o.nome}</option>)}
        </select>
        <select aria-label="Filtrar por estilo" value={estilo} onChange={(e) => setEstilo(e.target.value as Estilo | "")} className={filtro}>
          <option value="">Produzido e orgânico</option>
          {ESTILOS.map((s) => <option key={s.id} value={s.id}>{s.nome}</option>)}
        </select>
      </div>

      {lista.length === 0 ? (
        <p className="glass rounded-[18px] p-6 text-sm text-muted">
          {aba === "para_aprovar" ? "Nenhuma peça esperando aprovação." : aba === "aprovado" ? "Nenhuma peça aprovada ainda." : "Nenhuma peça recusada."}
          {objetivo || estilo ? " Tire os filtros para ver as outras." : ""}
        </p>
      ) : (
        <div className="grid min-w-0 grid-cols-1 gap-4 lg:grid-cols-2 2xl:grid-cols-3">
          {lista.map((c) => (
            <CartaoDoCriativo key={c.id} c={c} podeDecidir={podeDecidir} acoes={acoes} aoVersao={() => abrir(c, "versao")} aoEditar={() => abrir(c, "editar")} />
          ))}
        </div>
      )}
    </div>
  );
}

function Midia({ c }: { c: Criativo }) {
  const [vez, setVez] = useState(0);
  if (!c.arquivos.length) return <div className="grid h-48 place-items-center rounded-[14px] bg-black/[0.04] text-sm text-muted">Sem arquivo</div>;

  if (c.tipo === "carrossel") {
    return (
      <div className="-mx-1 flex snap-x gap-2 overflow-x-auto px-1 pb-1">
        {c.arquivos.map((a) => (
          <img key={a.caminho} src={a.url ?? ""} alt={`${c.titulo}, imagem ${a.ordem}`} className="h-72 w-auto shrink-0 snap-start rounded-[12px] bg-black/[0.04] object-contain" />
        ))}
      </div>
    );
  }

  const a = c.arquivos[Math.min(vez, c.arquivos.length - 1)];
  const [x, y] = a.proporcao.split("x").map(Number);
  return (
    <div className="grid gap-2">
      <div className="flex justify-center rounded-[14px] bg-[#17151a] p-2">
        {c.tipo === "video" ? (
          <video
            key={a.caminho}
            // Sem capa, o quadro de 0,1 s faz de capa (o Safari do iPhone mostra preto sem isso).
            src={a.url ? (a.capaUrl ? a.url : `${a.url}#t=0.1`) : undefined}
            poster={a.capaUrl ?? undefined}
            controls
            playsInline
            preload="metadata"
            className="max-h-[32rem] w-auto max-w-full rounded-[8px]"
            style={{ aspectRatio: `${x} / ${y}` }}
          />
        ) : (
          <img src={a.url ?? ""} alt={c.titulo} className="max-h-[32rem] w-auto max-w-full rounded-[8px] object-contain" style={{ aspectRatio: `${x} / ${y}` }} />
        )}
      </div>
      {c.arquivos.length > 1 ? (
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Formato do arquivo">
          {c.arquivos.map((b, i) => (
            <button
              key={b.caminho}
              type="button"
              aria-pressed={i === vez}
              onClick={() => setVez(i)}
              className={`rounded-full px-2.5 py-1 text-xs font-semibold ${i === vez ? "bg-ink text-white" : "bg-black/[0.05] text-ink hover:bg-black/[0.09]"}`}
            >
              {nomeDaProporcao(b.proporcao)} · {PROPORCOES.find((p) => p.id === b.proporcao)?.onde}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}

function Baixar({ c }: { c: Criativo }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {c.arquivos.map((a: ArquivoNaTela) =>
        a.baixar ? (
          <a key={a.caminho} href={a.baixar} className="inline-flex items-center gap-1 rounded-full border border-ink/15 px-2.5 py-1 text-xs font-semibold text-ink hover:border-[var(--setor)]">
            <Download size={12} aria-hidden /> {c.tipo === "carrossel" ? `Imagem ${a.ordem}` : nomeDaProporcao(a.proporcao)}
            <span className="font-normal text-muted">{tamanhoLegivel(a.tamanho)}</span>
          </a>
        ) : null,
      )}
    </div>
  );
}

function Linha({ rotulo, valor, copiar = false }: { rotulo: string; valor: string; copiar?: boolean }) {
  if (!valor) return null;
  return (
    <div className="grid min-w-0 gap-1">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[0.7rem] font-bold uppercase tracking-wide text-muted">{rotulo}</span>
        {copiar ? <BotaoCopiar valor={valor} /> : null}
      </div>
      <p className="whitespace-pre-line text-sm text-ink [overflow-wrap:anywhere]">{valor}</p>
    </div>
  );
}

function CartaoDoCriativo({
  c, podeDecidir, acoes, aoVersao, aoEditar,
}: { c: Criativo; podeDecidir: boolean; acoes: AcoesDosCriativos; aoVersao: () => void; aoEditar: () => void }) {
  const router = useRouter();
  const [pendente, comecar] = useTransition();
  const [problema, setProblema] = useState("");
  const [recusando, setRecusando] = useState(false);
  const [motivo, setMotivo] = useState("");
  const [melhorar, setMelhorar] = useState("");
  const [nota, setNota] = useState("");
  const [texto, setTexto] = useState(false);
  const Icone = ICONE_DO_TIPO[c.tipo];
  const duracao = c.arquivos.find((a) => a.duracao)?.duracao ?? null;

  const rodar = (fn: () => Promise<Resultado>) =>
    comecar(async () => {
      setProblema("");
      const r = await fn();
      if (!r.ok) setProblema(r.erro);
      else router.refresh();
    });

  return (
    <article className="glass grid min-w-0 content-start gap-4 rounded-[18px] p-4 sm:p-5">
      <Midia c={c} />

      <div className="grid min-w-0 gap-2">
        <div className="flex flex-wrap gap-1.5">
          <SeloDeTom tom="neutro"><Icone size={11} aria-hidden /> {nomeDoTipo(c.tipo)}{duracao ? `, ${duracaoLegivel(duracao)}` : ""}</SeloDeTom>
          <SeloDeTom tom="neutro">{c.arquivos.map((a) => nomeDaProporcao(a.proporcao)).filter((v, i, l) => l.indexOf(v) === i).join(" e ")}</SeloDeTom>
          <span className="inline-flex items-center rounded-full px-2 py-0.5 text-[0.68rem] font-bold text-white" style={{ background: "var(--setor)" }}>
            {nomeDoObjetivo(c.objetivo)}
          </span>
          <SeloDeTom tom="neutro">{nomeDoEstilo(c.estilo)}</SeloDeTom>
        </div>
        <h2 className="font-display text-xl text-ink [overflow-wrap:anywhere]">{c.titulo}</h2>
        {c.produto ? <p className="text-sm text-muted [overflow-wrap:anywhere]">{c.produto}</p> : null}
        {c.substituiTitulo ? <p className="text-xs text-muted">Versão nova de uma peça recusada.</p> : null}
      </div>

      <div className="grid gap-1 rounded-[12px] bg-black/[0.035] p-3">
        <span className="text-[0.7rem] font-bold uppercase tracking-wide text-muted">Motivo da peça</span>
        <p className="whitespace-pre-line text-sm text-ink [overflow-wrap:anywhere]">{c.motivo}</p>
      </div>

      {c.textoPrincipal || c.tituloAnuncio || c.link || c.fala ? (
        <div className="grid gap-3">
          <button type="button" aria-expanded={texto} onClick={() => setTexto(!texto)} className="flex items-center justify-between text-sm font-semibold text-ink">
            Texto do anúncio e narração
            <ChevronDown size={16} aria-hidden className={`transition-transform ${texto ? "rotate-180" : ""}`} />
          </button>
          {texto ? (
            <div className="grid gap-3">
              <Linha rotulo="Texto principal" valor={c.textoPrincipal} copiar />
              <Linha rotulo="Título" valor={c.tituloAnuncio} copiar />
              <Linha rotulo="Link" valor={c.link} copiar />
              <Linha rotulo="Narração ou legenda" valor={c.fala} />
            </div>
          ) : null}
        </div>
      ) : null}

      <Baixar c={c} />

      <p className="text-xs text-muted">
        Enviado por {c.criadoPor ?? (c.origem === "claude" ? "Claude" : "alguém")} em {dataCurta(c.criadoEm)}
        {c.origem === "claude" ? ", feito pelo Claude" : ""}.
      </p>

      {c.estado === "aprovado" ? (
        <div className="grid gap-2 rounded-[12px] p-3" style={{ background: COR_DO_TOM.bom.fundo }}>
          <p className="flex items-center gap-1.5 text-sm font-semibold" style={{ color: COR_DO_TOM.bom.texto }}>
            <CheckCircle2 size={15} aria-hidden /> Aprovado por {c.decididoPor} em {dataCurta(c.decididoEm)}
          </p>
          {c.nota ? <p className="text-sm text-ink [overflow-wrap:anywhere]">{c.nota}</p> : null}
          <label className="flex items-center gap-2 text-sm text-ink">
            <input type="checkbox" checked={Boolean(c.noGerenciadorEm)} disabled={pendente} onChange={(e) => rodar(() => acoes.noGerenciador(c.id, e.target.checked))} className="size-4 accent-[var(--setor)]" />
            {c.noGerenciadorEm ? `No Gerenciador desde ${dataCurta(c.noGerenciadorEm)} (${c.noGerenciadorPor})` : "Já subi no Gerenciador"}
          </label>
        </div>
      ) : null}

      {c.estado === "recusado" ? (
        <div className="grid gap-2 rounded-[12px] p-3" style={{ background: COR_DO_TOM.ruim.fundo }}>
          <p className="flex items-center gap-1.5 text-sm font-semibold" style={{ color: COR_DO_TOM.ruim.texto }}>
            <ThumbsDown size={15} aria-hidden /> Recusado por {c.decididoPor} em {dataCurta(c.decididoEm)}
          </p>
          <Linha rotulo="Por que recusou" valor={c.recusaMotivo} />
          <Linha rotulo="O que melhorar ou mudar" valor={c.recusaMelhorar} />
          {c.substituidaPor ? (
            <p className="text-xs text-muted">Já tem versão nova esperando aprovação.</p>
          ) : (
            <button type="button" onClick={aoVersao} className={`${botao} justify-self-start bg-white text-ink ring-1 ring-border hover:bg-black/[0.03]`}>
              <Upload size={15} aria-hidden /> Enviar nova versão
            </button>
          )}
        </div>
      ) : null}

      {c.estado === "para_aprovar" ? (
        podeDecidir ? (
          recusando ? (
            <div className="grid gap-2 rounded-[12px] p-3 ring-1 ring-border">
              <label className="grid gap-1 text-sm font-semibold text-ink">
                Por que recusou
                <textarea value={motivo} onChange={(e) => setMotivo(e.target.value)} rows={2} maxLength={1000} className={area} placeholder="Ex.: a legenda cobre a aliança na cena da mão" />
              </label>
              <label className="grid gap-1 text-sm font-semibold text-ink">
                O que melhorar ou mudar
                <textarea value={melhorar} onChange={(e) => setMelhorar(e.target.value)} rows={2} maxLength={1000} className={area} placeholder="Ex.: subir a legenda e abrir com o preço" />
              </label>
              <div className="flex flex-wrap gap-2">
                <button type="button" disabled={pendente} onClick={() => rodar(() => acoes.decidir(c.id, { estado: "recusado", motivo, melhorar }))} className={`${botao} text-white`} style={{ background: COR_DO_TOM.ruim.texto }}>
                  {pendente ? <LoaderCircle size={15} className="animate-spin" aria-hidden /> : <ThumbsDown size={15} aria-hidden />} Recusar
                </button>
                <button type="button" onClick={() => setRecusando(false)} className={`${botao} bg-white text-ink ring-1 ring-border`}>Voltar</button>
              </div>
            </div>
          ) : (
            <div className="grid gap-2">
              <input value={nota} onChange={(e) => setNota(e.target.value)} maxLength={1000} className={campo} placeholder="Nota para quem vai usar (opcional)" aria-label="Nota da aprovação" />
              <div className="flex flex-wrap gap-2">
                <button type="button" disabled={pendente} onClick={() => rodar(() => acoes.decidir(c.id, { estado: "aprovado", nota }))} className={`${botao} text-white`} style={{ background: COR_DO_TOM.bom.texto }}>
                  {pendente ? <LoaderCircle size={15} className="animate-spin" aria-hidden /> : <ThumbsUp size={15} aria-hidden />} Aprovar
                </button>
                <button type="button" onClick={() => setRecusando(true)} className={`${botao} bg-white ring-1 ring-border`} style={{ color: COR_DO_TOM.ruim.texto }}>
                  <ThumbsDown size={15} aria-hidden /> Recusar
                </button>
                <button type="button" onClick={aoEditar} className={`${botao} bg-white text-ink ring-1 ring-border`}>
                  <Pencil size={14} aria-hidden /> Editar ficha
                </button>
              </div>
            </div>
          )
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-2">
            <SeloDeTom tom="atencao">Esperando a diretoria aprovar</SeloDeTom>
            <button type="button" onClick={aoEditar} className={`${botao} bg-white text-ink ring-1 ring-border`}>
              <Pencil size={14} aria-hidden /> Editar ficha
            </button>
          </div>
        )
      ) : null}

      {podeDecidir && c.estado !== "para_aprovar" ? (
        <div className="flex flex-wrap gap-3 text-xs">
          <button type="button" disabled={pendente} onClick={() => rodar(() => acoes.decidir(c.id, { estado: "para_aprovar" }))} className="inline-flex items-center gap-1 font-semibold text-muted hover:text-ink">
            <RotateCcw size={12} aria-hidden /> Voltar para aprovação
          </button>
          <button type="button" disabled={pendente} onClick={() => rodar(() => acoes.decidir(c.id, { estado: "arquivado" }))} className="inline-flex items-center gap-1 font-semibold text-muted hover:text-ink">
            <Archive size={12} aria-hidden /> Arquivar
          </button>
        </div>
      ) : null}

      {problema ? <p className="text-sm font-semibold" style={{ color: COR_DO_TOM.ruim.texto }}>{problema}</p> : null}
    </article>
  );
}

type ArquivoEscolhido = { arquivo: File; proporcao: Proporcao; duracao: number | null; url: string };

/** Lê o tamanho do quadro e a duração de um arquivo, sem subir nada. */
function medir(arquivo: File): Promise<{ proporcao: Proporcao; duracao: number | null; url: string }> {
  const url = URL.createObjectURL(arquivo);
  return new Promise((resolver) => {
    if (arquivo.type.startsWith("video/")) {
      const v = document.createElement("video");
      v.preload = "metadata";
      v.onloadedmetadata = () => resolver({ proporcao: proporcaoDoQuadro(v.videoWidth || 9, v.videoHeight || 16), duracao: Number.isFinite(v.duration) ? v.duration : null, url });
      v.onerror = () => resolver({ proporcao: "9x16", duracao: null, url });
      v.src = url;
    } else {
      const i = new window.Image();
      i.onload = () => resolver({ proporcao: proporcaoDoQuadro(i.naturalWidth, i.naturalHeight), duracao: null, url });
      i.onerror = () => resolver({ proporcao: "4x5", duracao: null, url });
      i.src = url;
    }
  });
}

/** Sobe um arquivo pelo endereço assinado, com o andamento (fetch não diz quanto já foi). */
function subir(envio: EnvioDeArquivo, arquivo: File, aoAndar: (fracao: number) => void): Promise<boolean> {
  return new Promise((resolver) => {
    const x = new XMLHttpRequest();
    x.open("PUT", envio.urlDeEnvio);
    for (const [k, v] of Object.entries(envio.cabecalhos)) x.setRequestHeader(k, v);
    x.upload.onprogress = (e) => e.lengthComputable && aoAndar(e.loaded / e.total);
    x.onload = () => resolver(x.status >= 200 && x.status < 300);
    x.onerror = () => resolver(false);
    x.send(arquivo);
  });
}

function Formulario({
  base, modo, acoes, aoFechar,
}: { base: Criativo | null; modo: "novo" | "versao" | "editar"; acoes: AcoesDosCriativos; aoFechar: (enviado: boolean) => void }) {
  const router = useRouter();
  const editando = modo === "editar";
  const [ficha, setFicha] = useState({
    titulo: base ? (modo === "versao" ? `${base.titulo} (v2)`.slice(0, 120) : base.titulo) : "",
    tipo: (base?.tipo ?? "video") as TipoDoCriativo,
    objetivo: (base?.objetivo ?? "vendas") as Objetivo,
    estilo: (base?.estilo ?? "produzido") as Estilo,
    motivo: base?.motivo ?? "",
    produto: base?.produto ?? "",
    link: base?.link ?? "",
    textoPrincipal: base?.textoPrincipal ?? "",
    tituloAnuncio: base?.tituloAnuncio ?? "",
    fala: base?.fala ?? "",
  });
  const [arquivos, setArquivos] = useState<ArquivoEscolhido[]>([]);
  const [andamento, setAndamento] = useState("");
  const [problema, setProblema] = useState("");
  const [enviando, setEnviando] = useState(false);
  const id = useMemo(() => crypto.randomUUID(), []);

  useEffect(() => () => arquivos.forEach((a) => URL.revokeObjectURL(a.url)), [arquivos]);

  const muda = <K extends keyof typeof ficha>(k: K, v: (typeof ficha)[K]) => setFicha((f) => ({ ...f, [k]: v }));

  const escolher = async (lista: FileList | null) => {
    if (!lista?.length) return;
    const novos: ArquivoEscolhido[] = [];
    for (const arquivo of Array.from(lista)) novos.push({ arquivo, ...(await medir(arquivo)) });
    setArquivos((a) => [...a, ...novos]);
    // O tipo da peça segue o que foi anexado, para a pessoa não precisar lembrar: vídeo é vídeo; imagens
    // em proporções diferentes são a mesma imagem em vários formatos; imagens na mesma proporção, carrossel.
    const todos = [...arquivos, ...novos];
    if (todos.every((a) => a.arquivo.type.startsWith("video/"))) muda("tipo", "video");
    else if (todos.every((a) => a.arquivo.type.startsWith("image/"))) {
      const props = todos.map((a) => a.proporcao);
      muda("tipo", new Set(props).size === props.length ? "imagem" : "carrossel");
    }
  };

  const mandar = async () => {
    setProblema("");
    const conferida = conferirFicha(ficha);
    if (!conferida.ok) return setProblema(conferida.erro);
    if (editando && base) {
      setEnviando(true);
      const r = await acoes.editar(base.id, ficha);
      setEnviando(false);
      if (!r.ok) return setProblema(r.erro);
      router.refresh();
      return aoFechar(false);
    }
    const metas = arquivos.map((a, i) => ({ mime: a.arquivo.type, tamanho: a.arquivo.size, proporcao: a.proporcao, ordem: ficha.tipo === "carrossel" ? i + 1 : 1 }));
    for (const m of metas) {
      const p = conferirArquivo(m);
      if (p) return setProblema(p);
    }
    const daLista = conferirArquivosDaFicha(ficha.tipo, metas);
    if (daLista) return setProblema(daLista);

    setEnviando(true);
    setAndamento("Preparando o envio");
    const prep = await acoes.preparar(id, metas);
    if (!prep.ok) {
      setEnviando(false);
      return setProblema(prep.erro);
    }
    for (let i = 0; i < arquivos.length; i++) {
      const ok = await subir(prep.envios[i], arquivos[i].arquivo, (f) => setAndamento(`Enviando ${i + 1} de ${arquivos.length}: ${Math.round(f * 100)}%`));
      if (!ok) {
        setEnviando(false);
        setAndamento("");
        return setProblema("A conexão caiu no meio do envio. Tente de novo.");
      }
    }
    setAndamento("Conferindo");
    const r = await acoes.enviar(
      id,
      ficha,
      arquivos.map((a, i) => ({ caminho: prep.envios[i].caminho, proporcao: a.proporcao, mime: a.arquivo.type, duracao: a.duracao, ordem: metas[i].ordem })),
      modo === "versao" ? base?.id ?? null : null,
    );
    setEnviando(false);
    setAndamento("");
    if (!r.ok) return setProblema(r.erro);
    router.refresh();
    aoFechar(true);
  };

  return (
    <section className="glass grid min-w-0 gap-4 rounded-[18px] p-4 sm:p-5" aria-label="Enviar criativo">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="font-display text-2xl text-ink">{editando ? "Editar a ficha" : modo === "versao" ? "Nova versão" : "Enviar criativo"}</h2>
          {modo === "versao" && base ? (
            <p className="mt-1 text-sm text-muted [overflow-wrap:anywhere]">
              Recusado porque: {base.recusaMotivo} O que mudar: {base.recusaMelhorar}
            </p>
          ) : null}
        </div>
        <button type="button" onClick={() => aoFechar(false)} aria-label="Fechar" className="rounded-full p-1.5 text-muted hover:bg-black/[0.05] hover:text-ink">
          <X size={18} aria-hidden />
        </button>
      </div>

      {editando ? null : (
        <div className="grid gap-2">
          <span className="text-sm font-semibold text-ink">Arquivos</span>
          <label className="flex cursor-pointer flex-col items-center gap-1 rounded-[14px] border-2 border-dashed border-border p-5 text-center text-sm text-muted hover:border-[var(--setor)]">
            <Upload size={20} aria-hidden />
            Escolha o vídeo ou as imagens já prontos, com a legenda. Um arquivo por formato (9:16, 4:5...). Até 50 MB cada.
            <input type="file" multiple accept="video/mp4,video/quicktime,image/jpeg,image/png,image/webp" className="sr-only" onChange={(e) => { void escolher(e.target.files); e.target.value = ""; }} />
          </label>
          {arquivos.map((a, i) => (
            <div key={a.url} className="flex min-w-0 flex-wrap items-center gap-2 rounded-[12px] bg-black/[0.035] p-2">
              <span className="min-w-0 flex-1 truncate text-sm text-ink">{a.arquivo.name}</span>
              <span className="text-xs text-muted">{tamanhoLegivel(a.arquivo.size)}{a.duracao ? `, ${duracaoLegivel(a.duracao)}` : ""}</span>
              <select
                aria-label={`Proporção de ${a.arquivo.name}`}
                value={a.proporcao}
                onChange={(e) => setArquivos((l) => l.map((b, j) => (j === i ? { ...b, proporcao: e.target.value as Proporcao } : b)))}
                className="h-8 rounded-[8px] border border-border bg-white px-2 text-xs"
              >
                {PROPORCOES.map((p) => <option key={p.id} value={p.id}>{p.nome} ({p.onde})</option>)}
              </select>
              <button type="button" aria-label={`Tirar ${a.arquivo.name}`} onClick={() => setArquivos((l) => l.filter((_, j) => j !== i))} className="rounded-full p-1 text-muted hover:text-ink">
                <X size={14} aria-hidden />
              </button>
            </div>
          ))}
        </div>
      )}

      <div className="grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-2">
        <label className="grid gap-1 text-sm font-semibold text-ink sm:col-span-2">
          Nome da peça
          <input value={ficha.titulo} onChange={(e) => muda("titulo", e.target.value)} maxLength={120} className={campo} placeholder="Ex.: Loja física como prova, narrado" />
        </label>

        {editando ? null : (
          <fieldset className="grid gap-1">
            <legend className="mb-1 text-sm font-semibold text-ink">Formato</legend>
            <div className="flex flex-wrap gap-1.5">
              {TIPOS.map((t) => (
                <button key={t.id} type="button" aria-pressed={ficha.tipo === t.id} onClick={() => muda("tipo", t.id)} className={`rounded-full px-3 py-1.5 text-sm font-semibold ${ficha.tipo === t.id ? "bg-ink text-white" : "bg-black/[0.05] text-ink"}`}>
                  {t.nome}
                </button>
              ))}
            </div>
          </fieldset>
        )}

        <label className="grid gap-1 text-sm font-semibold text-ink">
          Objetivo
          <select value={ficha.objetivo} onChange={(e) => muda("objetivo", e.target.value as Objetivo)} className={campo}>
            {OBJETIVOS.map((o) => <option key={o.id} value={o.id}>{o.nome}: {o.frase}</option>)}
          </select>
        </label>

        <fieldset className="grid gap-1 sm:col-span-2">
          <legend className="mb-1 text-sm font-semibold text-ink">Estilo</legend>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {ESTILOS.map((s) => (
              <button key={s.id} type="button" aria-pressed={ficha.estilo === s.id} onClick={() => muda("estilo", s.id)} className={`rounded-[12px] p-3 text-left ring-1 ${ficha.estilo === s.id ? "bg-[var(--setor)] text-white ring-transparent" : "bg-white text-ink ring-border"}`}>
                <span className="flex items-center gap-1.5 text-sm font-semibold">{ficha.estilo === s.id ? <Check size={14} aria-hidden /> : null}{s.nome}</span>
                <span className={`text-xs ${ficha.estilo === s.id ? "text-white/85" : "text-muted"}`}>{s.frase}</span>
              </button>
            ))}
          </div>
        </fieldset>

        <label className="grid gap-1 text-sm font-semibold text-ink sm:col-span-2">
          Motivo da peça
          <textarea value={ficha.motivo} onChange={(e) => muda("motivo", e.target.value)} rows={3} maxLength={1000} className={area} placeholder="A ideia, a dúvida ou o receio que ela responde, e para quem. Ex.: quem tem medo de comprar aliança pela internet vê que a JK tem loja física." />
        </label>
        <label className="grid gap-1 text-sm font-semibold text-ink">
          Produto (se houver)
          <input value={ficha.produto} onChange={(e) => muda("produto", e.target.value)} maxLength={160} className={campo} placeholder="Ex.: Par Eternal Love com solitário Diamond" />
        </label>
        <label className="grid gap-1 text-sm font-semibold text-ink">
          Link de destino
          <input value={ficha.link} onChange={(e) => muda("link", e.target.value)} maxLength={500} inputMode="url" className={campo} placeholder="https://www.jkaliancas.com.br/..." />
        </label>
        <label className="grid gap-1 text-sm font-semibold text-ink sm:col-span-2">
          Texto principal do anúncio
          <textarea value={ficha.textoPrincipal} onChange={(e) => muda("textoPrincipal", e.target.value)} rows={3} maxLength={2000} className={area} />
        </label>
        <label className="grid gap-1 text-sm font-semibold text-ink">
          Título do anúncio
          <input value={ficha.tituloAnuncio} onChange={(e) => muda("tituloAnuncio", e.target.value)} maxLength={120} className={campo} />
        </label>
        <label className="grid gap-1 text-sm font-semibold text-ink sm:col-span-2">
          Narração ou legenda
          <textarea value={ficha.fala} onChange={(e) => muda("fala", e.target.value)} rows={3} maxLength={3000} className={area} placeholder="O que a voz fala ou o texto que aparece no vídeo" />
        </label>
      </div>

      {problema ? <p className="text-sm font-semibold" style={{ color: COR_DO_TOM.ruim.texto }}>{problema}</p> : null}
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" disabled={enviando} onClick={() => void mandar()} className={`${botao} bg-[var(--setor)] text-white hover:opacity-90`}>
          {enviando ? <LoaderCircle size={15} className="animate-spin" aria-hidden /> : <Send size={15} aria-hidden />}
          {editando ? "Salvar a ficha" : "Mandar para aprovação"}
        </button>
        {andamento ? <span className="text-sm text-muted" aria-live="polite">{andamento}</span> : null}
      </div>
    </section>
  );
}
