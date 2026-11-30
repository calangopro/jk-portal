"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, Check, Plus, Search, Sparkles, Trash2, X } from "lucide-react";
import { Contador } from "./Contador";
import { PECA_VAZIA, type LocalDeGravacao, type OndeVaiAPedra, type PecaDoFormulario, type PedraDaPeca, type TipoDeGravacao } from "@/lib/vendas/producao";
import {
  LARGURAS, LOCAIS_DE_GRAVACAO, MATERIAIS_DA_LOJA, NOME_DO_ONDE_DA_PEDRA, NUMERACOES, PEDRAS, QUANTIDADES_DE_PEDRA, TAMANHOS_DE_PEDRA, TIPOS_DE_PECA,
  buscarProdutos, faltaNaPeca, nomeMontado, oQueONomeDiz, resumoDaPeca, tipoDaPeca, type ProdutoDaBusca,
} from "@/lib/balcao/pecas";
import { dinheiro } from "@/lib/balcao/regras";

/**
 * A janela que monta UMA peça do pedido do balcão (cartão 131). Pensada para
 * quem tem dificuldade com o celular: um assunto por tela, opções prontas em
 * botões grandes, e digitar só o que não tem como escolher (o texto da
 * gravação, o nome quando a peça não está no catálogo).
 *
 * Os passos aparecem conforme a peça: sem pedra, não pergunta de pedra; anel
 * solitário não pergunta aro 02. Tudo pode ser pulado e conferido no fim.
 */

type Passo = "peca" | "material" | "forma" | "pedras" | "numeracao" | "gravacao" | "conferir";
const NOME_DO_PASSO: Record<Passo, string> = {
  peca: "Peça",
  material: "Material",
  forma: "Formato",
  pedras: "Pedras",
  numeracao: "Numeração",
  gravacao: "Gravação",
  conferir: "Conferir",
};

const tile = (ativo: boolean) =>
  `painel-toque flex min-h-16 w-full items-center gap-3 rounded-[16px] border-2 px-4 py-3 text-left text-base font-semibold ${ativo ? "border-[var(--setor)] bg-[color-mix(in_srgb,var(--setor)_10%,white)] text-ink" : "border-ink/10 bg-white text-ink"}`;
const chipGrande = (ativo: boolean) =>
  `painel-toque numeros inline-flex min-h-12 min-w-14 items-center justify-center gap-1.5 rounded-full border-2 px-4 text-base font-semibold ${ativo ? "border-transparent painel-aba-ativa" : "border-ink/10 bg-white text-ink"}`;
const campo = "w-full rounded-[12px] border border-border bg-white px-3 text-base text-ink min-h-12";
const rotulo = "block pb-1.5 text-sm font-semibold text-ink";

function passosDa(p: PecaDoFormulario): Passo[] {
  const t = tipoDaPeca(p.tipo);
  const pedras = p.acabamento === "com_pedra" || p.tipo === "solitario" || p.tipo === "meia" || p.tipo === "par_solitario" || (p.pedras?.length ?? 0) > 0;
  const numeros = !t || t.aros > 0 || t.anel;
  return ["peca", "material", "forma", ...(pedras ? (["pedras"] as Passo[]) : []), ...(numeros ? (["numeracao"] as Passo[]) : []), "gravacao", "conferir"];
}

export function EditorDePeca({
  inicial, produtos, aoSalvar, aoFechar,
}: {
  inicial: PecaDoFormulario | null;
  produtos: ProdutoDaBusca[];
  aoSalvar: (p: PecaDoFormulario) => void;
  aoFechar: () => void;
}) {
  const janela = useRef<HTMLDialogElement>(null);
  const corpo = useRef<HTMLDivElement>(null);
  const [p, setP] = useState<PecaDoFormulario>(() => ({ ...PECA_VAZIA, pedras: [], locais: [], ...(inicial ?? {}) }));
  const passos = passosDa(p);
  const [passo, setPasso] = useState<Passo>(inicial?.nome ? "conferir" : "peca");
  const i = Math.max(0, passos.indexOf(passo));
  const mudar = (m: Partial<PecaDoFormulario>) => setP((x) => ({ ...x, ...m }));

  useEffect(() => {
    const d = janela.current;
    if (d && !d.open) d.showModal();
    return () => d?.close();
  }, []);
  useEffect(() => {
    corpo.current?.scrollTo({ top: 0 });
  }, [passo]);

  const ir = (alvo: Passo) => setPasso(alvo);
  const proximo = () => setPasso(passos[Math.min(passos.length - 1, i + 1)]);
  const voltar = () => setPasso(passos[Math.max(0, i - 1)]);
  const pronto = () => {
    const nome = p.nome.trim() || nomeMontado(p) || "Peça";
    aoSalvar({ ...p, nome: nome.slice(0, 200), locais: p.gravacao === "sem" ? [] : p.locais, gravar1: p.gravacao === "sem" ? "" : p.gravar1, gravar2: p.gravacao === "sem" ? "" : p.gravar2 });
  };
  const falta = faltaNaPeca({ ...p, nome: p.nome.trim() || nomeMontado(p) });

  return (
    <dialog
      ref={janela}
      onCancel={(e) => {
        e.preventDefault();
        aoFechar();
      }}
      aria-labelledby="editor-peca-titulo"
      className="m-0 h-dvh max-h-none w-full max-w-none bg-[#faf7f2] p-0 text-ink backdrop:bg-[rgba(26,24,21,0.45)] sm:m-auto sm:h-[min(94dvh,56rem)] sm:max-w-2xl sm:rounded-[22px] sm:shadow-2xl"
    >
      <div className="flex h-full flex-col">
        <header className="shrink-0 border-b border-ink/10 bg-white px-4 pb-2 pt-[max(0.75rem,env(safe-area-inset-top))]">
          <div className="flex items-center justify-between gap-3">
            <h2 id="editor-peca-titulo" className="text-lg font-semibold">{inicial ? "Mudar a peça" : "Adicionar peça"}</h2>
            <button type="button" onClick={aoFechar} className="painel-toque inline-flex min-h-11 items-center gap-1.5 rounded-full border border-ink/12 bg-white px-4 text-sm font-semibold">
              <X size={16} aria-hidden="true" /> Fechar
            </button>
          </div>
          {/* Os passos: tocar num deles leva direto para lá. */}
          <ol className="-mx-1 mt-2 flex gap-1 overflow-x-auto pb-1" aria-label="Passos da peça">
            {passos.map((ps, k) => (
              <li key={ps} className="shrink-0">
                <button
                  type="button"
                  onClick={() => ir(ps)}
                  aria-current={ps === passo ? "step" : undefined}
                  className={`inline-flex min-h-9 items-center gap-1 rounded-full px-3 text-xs font-semibold ${ps === passo ? "painel-aba-ativa" : k < i ? "bg-ink/[0.07] text-ink" : "text-muted"}`}
                >
                  {k < i ? <Check size={12} aria-hidden="true" /> : <span className="numeros">{k + 1}</span>} {NOME_DO_PASSO[ps]}
                </button>
              </li>
            ))}
          </ol>
        </header>

        <div ref={corpo} className="min-h-0 flex-1 overflow-y-auto px-4 py-4">
          {passo === "peca" ? (
            <PassoPeca p={p} produtos={produtos} mudar={mudar} seguir={proximo} />
          ) : passo === "material" ? (
            <PassoMaterial p={p} mudar={mudar} seguir={proximo} />
          ) : passo === "forma" ? (
            <PassoForma p={p} mudar={mudar} />
          ) : passo === "pedras" ? (
            <PassoPedras p={p} mudar={mudar} />
          ) : passo === "numeracao" ? (
            <PassoNumeracao p={p} mudar={mudar} />
          ) : passo === "gravacao" ? (
            <PassoGravacao p={p} mudar={mudar} />
          ) : (
            <PassoConferir p={p} mudar={mudar} ir={ir} falta={falta} />
          )}
        </div>

        <footer className="shrink-0 border-t border-ink/10 bg-white px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3">
          <div className="flex gap-2">
            {i > 0 ? (
              <button type="button" onClick={voltar} className="painel-toque inline-flex min-h-14 shrink-0 items-center gap-1.5 rounded-full border border-ink/15 bg-white px-5 text-base font-semibold">
                <ArrowLeft size={18} aria-hidden="true" /> Voltar
              </button>
            ) : null}
            {passo === "conferir" ? (
              <button type="button" disabled={falta.length > 0} onClick={pronto} className="painel-toque painel-aba-ativa inline-flex min-h-14 flex-1 items-center justify-center gap-2 rounded-full px-5 text-base font-semibold disabled:opacity-50">
                <Check size={18} aria-hidden="true" /> {inicial ? "Guardar a peça" : "Pôr no pedido"}
              </button>
            ) : (
              <button type="button" onClick={proximo} className="painel-toque painel-aba-ativa inline-flex min-h-14 flex-1 items-center justify-center gap-2 rounded-full px-5 text-base font-semibold">
                Próximo <ArrowRight size={18} aria-hidden="true" />
              </button>
            )}
          </div>
          {passo === "conferir" && falta.length ? <p className="mt-2 text-center text-sm font-semibold text-[#9a4a07]">Falta {falta.join(" e ")}.</p> : null}
        </footer>
      </div>
    </dialog>
  );
}

function Titulo({ children, frase }: { children: React.ReactNode; frase?: string }) {
  return (
    <div className="mb-3">
      <h3 className="text-xl font-semibold text-ink">{children}</h3>
      {frase ? <p className="mt-0.5 text-sm leading-relaxed text-muted">{frase}</p> : null}
    </div>
  );
}

/** O desenho do tipo de peça: argolas simples, para reconhecer sem ler. */
function DesenhoDoTipo({ tipo }: { tipo: string }) {
  const argola = (cx: number, cy: number, r: number) => <circle cx={cx} cy={cy} r={r} fill="none" stroke="currentColor" strokeWidth={3} />;
  const pedra = (cx: number, cy: number) => <path d={`M${cx - 5} ${cy}l5-6 5 6-5 6z`} fill="currentColor" />;
  return (
    <svg viewBox="0 0 48 40" width={48} height={40} aria-hidden="true" className="shrink-0 text-[var(--setor)]">
      {tipo === "par" ? <>{argola(18, 22, 11)}{argola(30, 22, 11)}</>
        : tipo === "alianca" ? argola(24, 22, 12)
        : tipo === "solitario" ? <>{argola(24, 24, 11)}{pedra(24, 9)}</>
        : tipo === "par_solitario" ? <>{argola(14, 24, 9)}{argola(26, 24, 9)}{argola(38, 24, 7)}{pedra(38, 13)}</>
        : tipo === "meia" ? <>{argola(24, 22, 12)}<path d="M13 16a12 12 0 0 1 22 0" fill="none" stroke="currentColor" strokeWidth={5} strokeDasharray="2 2" /></>
        : tipo === "anel" ? <>{argola(24, 24, 11)}<rect x={19} y={9} width={10} height={6} rx={2} fill="currentColor" /></>
        : <path d="M10 10q14 20 28 0M24 24v8" fill="none" stroke="currentColor" strokeWidth={3} strokeLinecap="round" />}
    </svg>
  );
}

function PassoPeca({ p, produtos, mudar, seguir }: { p: PecaDoFormulario; produtos: ProdutoDaBusca[]; mudar: (m: Partial<PecaDoFormulario>) => void; seguir: () => void }) {
  const [busca, setBusca] = useState("");
  const achados = useMemo(() => buscarProdutos(produtos, busca, 12), [produtos, busca]);
  const escolhido = p.codigo ? produtos.find((x) => x.codigo === p.codigo) ?? null : null;

  const escolher = (x: ProdutoDaBusca) => {
    const diz = oQueONomeDiz(x.nome);
    // O nome do catálogo preenche o que ainda está vazio; o que a loja já escolheu fica.
    mudar({
      nome: x.nome, codigo: x.codigo,
      tipo: p.tipo || diz.tipo || "", material: p.material || diz.material || "", largura: p.largura || diz.largura || "",
      conforto: p.conforto || diz.conforto || "", acabamento: p.acabamento || diz.acabamento || "", modelo: p.modelo || x.modelo || "",
    });
    setBusca("");
    seguir();
  };

  return (
    <div className="space-y-5">
      <section>
        <Titulo frase="Digite o código, o modelo (JK...) ou o nome. A foto ajuda a conferir.">Qual é a peça?</Titulo>
        <div className="relative">
          <Search size={18} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" aria-hidden="true" />
          <input
            value={busca}
            onChange={(e) => setBusca(e.target.value.slice(0, 80))}
            placeholder="Ex.: JK3501, 1234, Eternal Love"
            aria-label="Procurar no catálogo"
            autoComplete="off"
            enterKeyHint="search"
            className={`${campo} min-h-14 pl-10 text-lg`}
          />
        </div>
        {busca.trim() ? (
          achados.length ? (
            <ul className="mt-2 space-y-2">
              {achados.map((x) => (
                <li key={x.codigo}>
                  <button type="button" onClick={() => escolher(x)} className="painel-toque flex w-full items-center gap-3 rounded-[14px] border border-ink/10 bg-white p-2.5 text-left">
                    {x.miniatura ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={x.miniatura} alt="" width={64} height={64} loading="lazy" className="h-16 w-16 shrink-0 rounded-[10px] border border-ink/10 bg-white object-contain" />
                    ) : (
                      <span className="h-16 w-16 shrink-0 rounded-[10px] bg-ink/[0.05]" aria-hidden="true" />
                    )}
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-semibold leading-snug text-ink">{x.nome}</span>
                      <span className="numeros mt-0.5 block text-xs text-muted">
                        Cód. {x.codigo}{x.modelo ? ` · ${x.modelo}` : ""}{x.preco ? ` · ${dinheiro(x.preco)} no site` : ""}
                      </span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-2 rounded-[12px] bg-ink/[0.04] p-3 text-sm text-ink">Não achei no catálogo. Escolha o tipo abaixo e descreva a peça.</p>
          )
        ) : null}
        {escolhido ? (
          <div className="mt-3 flex items-center gap-3 rounded-[14px] border-2 border-[var(--setor)] bg-white p-2.5">
            {escolhido.miniatura ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={escolhido.miniatura} alt="" width={56} height={56} className="h-14 w-14 shrink-0 rounded-[10px] object-contain" />
            ) : null}
            <span className="min-w-0 flex-1 text-sm font-semibold">{escolhido.nome}</span>
            <button type="button" onClick={() => mudar({ codigo: null, nome: "" })} className="painel-toque min-h-11 shrink-0 rounded-full border border-ink/12 px-3 text-sm font-semibold">Trocar</button>
          </div>
        ) : null}
      </section>

      <section>
        <Titulo frase={escolhido ? "Confira o tipo." : "Ou toque no tipo da peça."}>Que tipo de peça?</Titulo>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {TIPOS_DE_PECA.map((t) => (
            <button key={t.chave} type="button" aria-pressed={p.tipo === t.chave} onClick={() => { mudar({ tipo: t.chave }); if (!p.codigo) seguir(); }} className={tile(p.tipo === t.chave)}>
              <DesenhoDoTipo tipo={t.chave} />
              <span className="min-w-0">
                <span className="block">{t.nome}</span>
                <span className="block text-xs font-normal text-muted">{t.frase}</span>
              </span>
            </button>
          ))}
        </div>
      </section>

      <button type="button" aria-pressed={Boolean(p.personalizado)} onClick={() => mudar({ personalizado: !p.personalizado })} className={tile(Boolean(p.personalizado))}>
        <Sparkles size={22} className="shrink-0 text-[var(--setor)]" aria-hidden="true" />
        <span className="min-w-0 flex-1">
          <span className="block">Peça personalizada</span>
          <span className="block text-xs font-normal text-muted">Feita do jeito do cliente: você descreve no fim.</span>
        </span>
        {p.personalizado ? <Check size={20} aria-hidden="true" /> : null}
      </button>
    </div>
  );
}

function PassoMaterial({ p, mudar, seguir }: { p: PecaDoFormulario; mudar: (m: Partial<PecaDoFormulario>) => void; seguir: () => void }) {
  const conhecido = MATERIAIS_DA_LOJA.some((m) => m.nome === p.material);
  const [outro, setOutro] = useState(!conhecido && Boolean(p.material));
  return (
    <div>
      <Titulo frase="Toque no metal da peça.">Qual material?</Titulo>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        {MATERIAIS_DA_LOJA.map((m) => (
          <button key={m.nome} type="button" aria-pressed={p.material === m.nome} onClick={() => { mudar({ material: m.nome }); setOutro(false); seguir(); }} className={tile(p.material === m.nome)}>
            <span className="h-9 w-9 shrink-0 rounded-full border border-ink/15" style={{ background: m.cor }} aria-hidden="true" />
            {m.nome}
          </button>
        ))}
        <button type="button" aria-pressed={outro} onClick={() => { setOutro(true); mudar({ material: conhecido ? "" : p.material }); }} className={tile(outro)}>
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-dashed border-ink/30 text-lg" aria-hidden="true">?</span>
          Outro material
        </button>
      </div>
      {outro ? (
        <div className="mt-3">
          <label className={rotulo} htmlFor="editor-material">Qual?</label>
          <input id="editor-material" value={p.material ?? ""} onChange={(e) => mudar({ material: e.target.value.slice(0, 60) })} autoFocus className={campo} placeholder="Ex.: Aço, titânio, ouro 14k" />
        </div>
      ) : null}
    </div>
  );
}

function PassoForma({ p, mudar }: { p: PecaDoFormulario; mudar: (m: Partial<PecaDoFormulario>) => void }) {
  const larguraConhecida = !p.largura || LARGURAS.includes(p.largura);
  const [outra, setOutra] = useState(!larguraConhecida);
  const ehAnelSo = p.tipo === "solitario" || p.tipo === "anel" || p.tipo === "outro";
  return (
    <div className="space-y-6">
      <section>
        <Titulo frase={ehAnelSo ? "Se não souber, pode pular." : "Quanto a aliança tem de largura."}>Largura</Titulo>
        <div className="flex flex-wrap gap-2">
          {LARGURAS.map((l) => (
            <button key={l} type="button" aria-pressed={p.largura === l} onClick={() => { mudar({ largura: p.largura === l ? "" : l }); setOutra(false); }} className={chipGrande(p.largura === l)}>
              {l} mm
            </button>
          ))}
          <button type="button" aria-pressed={outra} onClick={() => setOutra(true)} className={chipGrande(outra)}>Outra</button>
        </div>
        {outra ? (
          <input value={p.largura ?? ""} onChange={(e) => mudar({ largura: e.target.value.replace(/[^\d.,]/g, "").slice(0, 5) })} inputMode="decimal" aria-label="Largura em milímetros" placeholder="Ex.: 4,5" autoFocus className={`${campo} numeros mt-2 max-w-40`} />
        ) : null}
      </section>

      <section>
        <Titulo>Lisa ou com pedra?</Titulo>
        <div className="grid grid-cols-2 gap-2">
          <button type="button" aria-pressed={p.acabamento === "lisa"} onClick={() => mudar({ acabamento: p.acabamento === "lisa" ? "" : "lisa" })} className={tile(p.acabamento === "lisa")}>Lisa</button>
          <button type="button" aria-pressed={p.acabamento === "com_pedra"} onClick={() => mudar({ acabamento: p.acabamento === "com_pedra" ? "" : "com_pedra" })} className={tile(p.acabamento === "com_pedra")}>Com pedra</button>
        </div>
      </section>

      {!ehAnelSo ? (
        <section>
          <Titulo frase="Como a aliança é por dentro, encostando no dedo.">Reta ou anatômica?</Titulo>
          <div className="grid grid-cols-2 gap-2">
            <button type="button" aria-pressed={p.conforto === "reta"} onClick={() => mudar({ conforto: p.conforto === "reta" ? "" : "reta" })} className={tile(p.conforto === "reta")}>
              <span><span className="block">Reta</span><span className="block text-xs font-normal text-muted">Reta por dentro</span></span>
            </button>
            <button type="button" aria-pressed={p.conforto === "anatomica"} onClick={() => mudar({ conforto: p.conforto === "anatomica" ? "" : "anatomica" })} className={tile(p.conforto === "anatomica")}>
              <span><span className="block">Anatômica</span><span className="block text-xs font-normal text-muted">Arredondada por dentro</span></span>
            </button>
          </div>
        </section>
      ) : null}

      <section>
        <label className={rotulo} htmlFor="editor-modelo">Código do modelo (se tiver)</label>
        <input id="editor-modelo" value={p.modelo ?? ""} onChange={(e) => mudar({ modelo: e.target.value.toUpperCase().slice(0, 40) })} placeholder="Ex.: JK3501" autoComplete="off" className={`${campo} numeros max-w-64`} />
      </section>
    </div>
  );
}

const ondeQueServe = (p: PecaDoFormulario): OndeVaiAPedra[] => {
  const t = tipoDaPeca(p.tipo);
  const lista: OndeVaiAPedra[] = ["todas"];
  if (!t || t.aros === 2) lista.push("aro1", "aro2");
  if (t?.anel && t.aros > 0) lista.push("anel");
  return lista;
};

function PassoPedras({ p, mudar }: { p: PecaDoFormulario; mudar: (m: Partial<PecaDoFormulario>) => void }) {
  const vazia = (): PedraDaPeca => ({
    pedra: "Zircônia", tamanho: "", quantidade: p.tipo === "meia" ? 16 : 1,
    onde: p.tipo === "par_solitario" || p.tipo === "solitario" ? (p.tipo === "solitario" ? "todas" : "anel") : "todas", cor: "",
  });
  const lista = p.pedras ?? [];
  // Cada escolha já vale: não existe "confirmar a pedra" para esquecer de tocar antes do Próximo.
  const [aberta, setAberta] = useState<number | null>(lista.length ? null : 0);
  useEffect(() => {
    if (!lista.length) mudar({ pedras: [vazia()] });
    // Só ao entrar no passo.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const ondes = ondeQueServe(p);
  const por = (k: number, m: Partial<PedraDaPeca>) => mudar({ pedras: lista.map((x, j) => (j === k ? { ...x, ...m } : x)) });
  return (
    <div className="space-y-3">
      <Titulo frase="Toque nas opções: a pedra já entra na peça. Pode pôr mais de um tipo.">Pedras</Titulo>
      {lista.map((pd, k) =>
        aberta === k ? (
          <div key={k} className="space-y-4 rounded-[16px] border-2 border-[var(--setor)] bg-white p-3">
            <div>
              <p className={rotulo}>Qual pedra?</p>
              <div className="flex flex-wrap gap-2">
                {PEDRAS.map((x) => (
                  <button key={x} type="button" aria-pressed={pd.pedra === x} onClick={() => por(k, { pedra: x })} className={chipGrande(pd.pedra === x)}>{x}</button>
                ))}
              </div>
            </div>
            <div>
              <p className={rotulo}>Tamanho (mm)</p>
              <div className="flex flex-wrap gap-2">
                {TAMANHOS_DE_PEDRA.map((x) => (
                  <button key={x} type="button" aria-pressed={pd.tamanho === x} onClick={() => por(k, { tamanho: pd.tamanho === x ? "" : x })} className={chipGrande(pd.tamanho === x)}>{x}</button>
                ))}
              </div>
            </div>
            <div>
              <p className={rotulo}>Quantas?</p>
              <div className="flex flex-wrap items-center gap-2">
                {QUANTIDADES_DE_PEDRA.map((q) => (
                  <button key={q.n} type="button" aria-pressed={pd.quantidade === q.n} onClick={() => por(k, { quantidade: q.n })} className={chipGrande(pd.quantidade === q.n)}>{q.nome}</button>
                ))}
              </div>
              <div className="mt-2">
                <Contador valor={pd.quantidade} min={1} max={200} aoMudar={(n) => por(k, { quantidade: n })} rotulo="Quantidade de pedras" />
              </div>
            </div>
            {ondes.length > 1 ? (
              <div>
                <p className={rotulo}>Onde?</p>
                <div className="flex flex-wrap gap-2">
                  {ondes.map((o) => (
                    <button key={o} type="button" aria-pressed={pd.onde === o} onClick={() => por(k, { onde: o })} className={chipGrande(pd.onde === o)}>{NOME_DO_ONDE_DA_PEDRA[o]}</button>
                  ))}
                </div>
              </div>
            ) : null}
            <div>
              <label className={rotulo} htmlFor={`editor-pedra-cor-${k}`}>Cor (se não for branca)</label>
              <input id={`editor-pedra-cor-${k}`} value={pd.cor ?? ""} onChange={(e) => por(k, { cor: e.target.value.slice(0, 30) })} placeholder="Ex.: azul, verde, rosa" className={campo} />
            </div>
            <div className="flex gap-2">
              <button type="button" onClick={() => setAberta(null)} className="painel-toque painel-aba-ativa inline-flex min-h-12 flex-1 items-center justify-center gap-1.5 rounded-full px-4 text-base font-semibold">
                <Check size={17} aria-hidden="true" /> Pronto
              </button>
              <button type="button" onClick={() => { mudar({ pedras: lista.filter((_, j) => j !== k) }); setAberta(null); }} className="painel-toque inline-flex min-h-12 items-center gap-1 rounded-full border border-ink/12 bg-white px-4 text-base font-semibold">
                <Trash2 size={16} aria-hidden="true" /> Tirar
              </button>
            </div>
          </div>
        ) : (
          <div key={k} className="flex items-center gap-3 rounded-[14px] border border-ink/10 bg-white p-3">
            <span className="min-w-0 flex-1 text-base font-semibold">
              {pd.quantidade}x {pd.pedra}{pd.tamanho ? ` ${pd.tamanho} mm` : ""}{pd.cor ? ` ${pd.cor}` : ""}
              <span className="block text-xs font-normal text-muted">{NOME_DO_ONDE_DA_PEDRA[pd.onde]}</span>
            </span>
            <button type="button" onClick={() => setAberta(k)} className="painel-toque min-h-11 rounded-full border border-ink/12 px-3 text-sm font-semibold">Mudar</button>
            <button type="button" onClick={() => mudar({ pedras: lista.filter((_, j) => j !== k) })} className="painel-toque inline-flex min-h-11 items-center gap-1 rounded-full border border-ink/12 px-3 text-sm font-semibold" aria-label={`Tirar ${pd.pedra}`}>
              <Trash2 size={15} aria-hidden="true" />
            </button>
          </div>
        ),
      )}
      {lista.length < 6 ? (
        <button type="button" onClick={() => { mudar({ pedras: [...lista, vazia()] }); setAberta(lista.length); }} className="painel-toque inline-flex min-h-14 w-full items-center justify-center gap-2 rounded-[16px] border-2 border-dashed border-ink/20 bg-white text-base font-semibold">
          <Plus size={18} aria-hidden="true" /> {lista.length ? "Adicionar outra pedra" : "Adicionar pedra"}
        </button>
      ) : null}
    </div>
  );
}

type CampoDeNumero = "aro1" | "aro2" | "anel";

function PassoNumeracao({ p, mudar }: { p: PecaDoFormulario; mudar: (m: Partial<PecaDoFormulario>) => void }) {
  const t = tipoDaPeca(p.tipo);
  const campos: { chave: CampoDeNumero; nome: string }[] = [];
  if (!t || t.aros >= 1) campos.push({ chave: "aro1", nome: t?.aros === 1 ? "Aro" : "Aro 01" });
  if (!t || t.aros === 2) campos.push({ chave: "aro2", nome: "Aro 02" });
  if (t?.anel) campos.push({ chave: "anel", nome: "Anel" });
  const [atual, setAtual] = useState<CampoDeNumero>(campos.find((c) => !p[c.chave])?.chave ?? campos[0]?.chave ?? "aro1");
  const escolher = (n: string) => {
    mudar({ [atual]: n } as Partial<PecaDoFormulario>);
    const k = campos.findIndex((c) => c.chave === atual);
    const prox = campos.slice(k + 1).find((c) => !p[c.chave]);
    if (prox) setAtual(prox.chave);
  };
  return (
    <div className="space-y-4">
      <Titulo frase="Toque no aro e depois no número.">Numeração</Titulo>
      <div className="grid gap-2" style={{ gridTemplateColumns: `repeat(${campos.length}, minmax(0, 1fr))` }}>
        {campos.map((c) => (
          <button key={c.chave} type="button" aria-pressed={atual === c.chave} onClick={() => setAtual(c.chave)} className={`${tile(atual === c.chave)} flex-col items-start gap-0`}>
            <span className="text-xs font-semibold uppercase tracking-wider text-muted">{c.nome}</span>
            <span className="numeros text-2xl">{p[c.chave] || "?"}</span>
          </button>
        ))}
      </div>
      <div className="grid grid-cols-5 gap-2 sm:grid-cols-7" role="group" aria-label={`Número do ${campos.find((c) => c.chave === atual)?.nome ?? "aro"}`}>
        {NUMERACOES.map((n) => (
          <button key={n} type="button" onClick={() => escolher(n)} aria-pressed={p[atual] === n} className={`painel-toque numeros min-h-12 rounded-[12px] border-2 text-lg font-semibold ${p[atual] === n ? "border-transparent painel-aba-ativa" : "border-ink/10 bg-white text-ink"}`}>
            {n}
          </button>
        ))}
      </div>
      <div className="flex flex-wrap items-end gap-2">
        <div>
          <label className={rotulo} htmlFor="editor-numero">Outro número</label>
          <input id="editor-numero" value={p[atual]} onChange={(e) => mudar({ [atual]: e.target.value.replace(/[^\d.,]/g, "").slice(0, 6) } as Partial<PecaDoFormulario>)} inputMode="decimal" placeholder="Ex.: 16,5" className={`${campo} numeros w-36`} />
        </div>
        {p[atual] ? (
          <button type="button" onClick={() => mudar({ [atual]: "" } as Partial<PecaDoFormulario>)} className="painel-toque min-h-12 rounded-full border border-ink/12 bg-white px-4 text-sm font-semibold">Apagar este</button>
        ) : null}
      </div>
    </div>
  );
}

const SIMBOLOS = ["♥", "∞", "&", "✝"];

function PassoGravacao({ p, mudar }: { p: PecaDoFormulario; mudar: (m: Partial<PecaDoFormulario>) => void }) {
  const t = tipoDaPeca(p.tipo);
  const doisAros = !t || t.aros === 2;
  const locais = p.locais ?? [];
  const ultimo = useRef<{ local: LocalDeGravacao; aro: "aro1" | "aro2" } | null>(null);

  const tipo = (g: TipoDeGravacao) => {
    if (g === "sem") return mudar({ gravacao: "sem", locais: [], gravar1: "", gravar2: "" });
    // O texto que já existia (pedido antigo, foto lida pela IA) vai para "dentro".
    const base = locais.length ? locais : [{ local: "interna" as LocalDeGravacao, aro1: p.gravar1, aro2: p.gravar2 }];
    mudar({ gravacao: g, locais: base, gravar1: "", gravar2: "" });
  };
  const alternar = (l: LocalDeGravacao) => {
    const tem = locais.some((x) => x.local === l);
    const lista = tem ? locais.filter((x) => x.local !== l) : [...locais, { local: l, aro1: "", aro2: "" }];
    // Ordem fixa: dentro, lateral, em cima.
    const ordem = LOCAIS_DE_GRAVACAO.map((x) => x.chave);
    mudar({ locais: lista.sort((a, b) => ordem.indexOf(a.local) - ordem.indexOf(b.local)) });
  };
  const texto = (l: LocalDeGravacao, aro: "aro1" | "aro2", v: string) => mudar({ locais: locais.map((x) => (x.local === l ? { ...x, [aro]: v.slice(0, 120) } : x)) });
  const simbolo = (s: string) => {
    const alvo = ultimo.current ?? (locais[0] ? { local: locais[0].local, aro: "aro1" as const } : null);
    if (!alvo) return;
    const atual = locais.find((x) => x.local === alvo.local)?.[alvo.aro] ?? "";
    texto(alvo.local, alvo.aro, `${atual}${atual && !atual.endsWith(" ") ? " " : ""}${s}`);
  };

  return (
    <div className="space-y-5">
      <Titulo>Vai gravar alguma coisa?</Titulo>
      <div className="grid grid-cols-3 gap-2">
        {([["sem", "Não"], ["laser", "Laser"], ["manual", "Manual"]] as const).map(([g, nome]) => (
          <button key={g} type="button" aria-pressed={p.gravacao === g} onClick={() => tipo(g)} className={`${tile(p.gravacao === g)} justify-center`}>{nome}</button>
        ))}
      </div>
      {p.gravacao === "a_confirmar" ? <p className="text-sm text-[#9a4a07]">A foto do papel não diz se é laser ou manual: escolha um dos dois.</p> : null}

      {p.gravacao !== "sem" ? (
        <>
          <section>
            <Titulo frase="Pode escolher mais de um lugar.">Onde vai a gravação?</Titulo>
            <div className="grid grid-cols-3 gap-2">
              {LOCAIS_DE_GRAVACAO.map((l) => {
                const ativo = locais.some((x) => x.local === l.chave);
                return (
                  <button key={l.chave} type="button" aria-pressed={ativo} onClick={() => alternar(l.chave)} className={`${tile(ativo)} flex-col items-start gap-0.5`}>
                    <span className="flex w-full items-center justify-between gap-1">{l.nome}{ativo ? <Check size={18} aria-hidden="true" /> : null}</span>
                    <span className="text-xs font-normal text-muted">{l.frase}</span>
                  </button>
                );
              })}
            </div>
          </section>

          {locais.map((l) => {
            const nome = LOCAIS_DE_GRAVACAO.find((x) => x.chave === l.local)?.nome ?? "";
            return (
              <section key={l.local} className="rounded-[16px] border border-ink/10 bg-white p-3">
                <h4 className="mb-2 text-base font-semibold">Texto {nome.toLowerCase() === "dentro" ? "de dentro" : nome.toLowerCase() === "lateral" ? "da lateral" : "de cima"}</h4>
                <div className={`grid gap-2 ${doisAros ? "sm:grid-cols-2" : ""}`}>
                  <div>
                    <label className={rotulo} htmlFor={`grav-${l.local}-1`}>{doisAros ? "Aro 01" : "Texto"}</label>
                    <input id={`grav-${l.local}-1`} value={l.aro1} onFocus={() => (ultimo.current = { local: l.local, aro: "aro1" })} onChange={(e) => texto(l.local, "aro1", e.target.value)} placeholder="Como o cliente escreveu" autoComplete="off" className={campo} />
                  </div>
                  {doisAros ? (
                    <div>
                      <label className={rotulo} htmlFor={`grav-${l.local}-2`}>Aro 02</label>
                      <input id={`grav-${l.local}-2`} value={l.aro2} onFocus={() => (ultimo.current = { local: l.local, aro: "aro2" })} onChange={(e) => texto(l.local, "aro2", e.target.value)} placeholder="Como o cliente escreveu" autoComplete="off" className={campo} />
                    </div>
                  ) : null}
                </div>
              </section>
            );
          })}

          {locais.length ? (
            <div>
              <p className={rotulo}>Pôr símbolo no último campo tocado</p>
              <div className="flex flex-wrap gap-2">
                {SIMBOLOS.map((s) => (
                  <button key={s} type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => simbolo(s)} className={chipGrande(false)} aria-label={`Pôr ${s}`}>{s}</button>
                ))}
              </div>
              <p className="mt-2 text-sm leading-relaxed text-muted">O texto vai para a fábrica exatamente como está, com maiúsculas, espaços e pontos. Leia letra por letra com o cliente.</p>
            </div>
          ) : (
            <p className="text-sm font-semibold text-[#9a4a07]">Escolha onde vai a gravação.</p>
          )}
        </>
      ) : null}
    </div>
  );
}

function PassoConferir({ p, mudar, ir, falta }: { p: PecaDoFormulario; mudar: (m: Partial<PecaDoFormulario>) => void; ir: (passo: Passo) => void; falta: string[] }) {
  const linhas = resumoDaPeca(p);
  const sugerido = nomeMontado(p);
  return (
    <div className="space-y-5">
      <Titulo frase="Confira com o cliente antes de pôr no pedido.">Está certo?</Titulo>
      <div>
        <label className={rotulo} htmlFor="editor-nome">Nome da peça</label>
        <input id="editor-nome" value={p.nome} onChange={(e) => mudar({ nome: e.target.value.slice(0, 200) })} placeholder={sugerido || "Ex.: Par de alianças prata 3 mm"} className={campo} />
        {!p.nome && sugerido ? <p className="mt-1 text-xs text-muted">Se deixar em branco, vai como &ldquo;{sugerido}&rdquo;.</p> : null}
      </div>
      <div>
        <p className={rotulo}>Quantidade</p>
        <Contador valor={p.quantidade} min={1} max={20} aoMudar={(n) => mudar({ quantidade: n })} rotulo="Quantidade desta peça" />
      </div>

      {linhas.length ? (
        <ul className="space-y-1.5 rounded-[16px] border border-ink/10 bg-white p-3 text-base">
          {linhas.map((l) => (
            <li key={l} className="flex items-start gap-2"><Check size={16} className="mt-1 shrink-0 text-[#046c4e]" aria-hidden="true" /> {l}</li>
          ))}
        </ul>
      ) : null}
      <div className="flex flex-wrap gap-2">
        {(["material", "forma", "numeracao", "gravacao"] as Passo[]).map((ps) => (
          <button key={ps} type="button" onClick={() => ir(ps)} className="painel-toque min-h-11 rounded-full border border-ink/12 bg-white px-4 text-sm font-semibold">Mudar {NOME_DO_PASSO[ps].toLowerCase()}</button>
        ))}
      </div>

      <div>
        <label className={rotulo} htmlFor="editor-detalhes">{p.personalizado ? "Como é a personalização? *" : "Mais algum detalhe? (opcional)"}</label>
        <textarea id="editor-detalhes" value={p.detalhes} onChange={(e) => mudar({ detalhes: e.target.value.slice(0, 300) })} rows={3} placeholder={p.personalizado ? "Ex.: friso no meio, fosco nas bordas, a foto que o cliente mostrou" : "Ex.: caixinha de coração, banho de ouro"} className={`${campo} py-2.5`} />
        {p.personalizado ? <p className="mt-1 text-xs text-muted">Foto de referência do cliente: ponha em Anexos, no fim do pedido.</p> : null}
      </div>
      {falta.length ? <p className="text-sm font-semibold text-[#9a4a07]">Falta {falta.join(" e ")}.</p> : null}
    </div>
  );
}
