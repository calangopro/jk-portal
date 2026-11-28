"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import type { LucideIcon } from "lucide-react";
import {
  Check, ChevronDown, Clapperboard, Factory, GalleryHorizontal, Gift, Hand, Heart, Image as IconeImagem, LayoutGrid, Laugh,
  ExternalLink, ListChecks, LoaderCircle, MapPin, MessageCircleQuestion, Mic, Plus, Sparkles, Store, Target, Trash2, Wand2, Zap,
} from "lucide-react";
import { COR_DO_TOM, type Tom } from "@/lib/painel/tons";
import {
  ANGULOS, ESTADOS, FORMATOS, NOME_DA_EXIGENCIA, NOME_DA_PERSONA, NOME_DO_LUGAR, NOME_DO_PAPEL, estruturaSugerida, exigenciasQueFaltam,
  medirDiversidade, montarPlano, pautaDeGravacao, proximoEstadoDaPeca, reais, referenciasParecidas,
  type Configuracao, type EstadoDaPeca, type FormatoId, type PapelDoProduto, type PecaParaMedir, type PecaSugerida, type ProdutoDoPlano,
} from "@/lib/trafego/plano";
import type { DadosDoPlano, PecaSalva, Referencia, Resultado } from "@/lib/trafego/plano-dados";
import { Mockup } from "./Mockup";
import { BotaoCopiar } from "../../bio/LinksParaDivulgar";

/**
 * O plano de criativos, só o desenho. Cinco abas: o que falta resolver
 * (pendências), como montar as campanhas (estrutura), as peças do mês com o
 * check de cada uma, a pauta de gravação e a biblioteca de formatos e ângulos.
 *
 * A montagem do plano roda no navegador (`montarPlano`, puro): a pessoa mexe
 * nos campos e vê o plano mudar na hora, e só o que ela salva vai ao banco.
 */

export type AcoesDoPlano = {
  salvar: (mes: string, pecas: PecaSugerida[]) => Promise<Resultado<{ gravadas: number; puladas: number }>>;
  mudarEstado: (id: string, estado: string) => Promise<Resultado>;
  editar: (id: string, dados: { gancho?: string; notas?: string }) => Promise<Resultado>;
  marcar: (id: string, feita: boolean) => Promise<Resultado>;
  criar: (grupo: string, titulo: string) => Promise<Resultado>;
  arquivar: (id: string) => Promise<Resultado>;
};

type Aba = "pendencias" | "estrutura" | "pecas" | "gravacao" | "referencias" | "biblioteca";

const ICONE_DO_FORMATO: Record<FormatoId, LucideIcon> = {
  pessoa_falando: Mic,
  caixinha_perguntas: MessageCircleQuestion,
  estatico_oferta: IconeImagem,
  motion: Sparkles,
  abrindo_caixinha: Gift,
  meme: Laugh,
  catalogo_abertura: LayoutGrid,
  gravacao_laser: Zap,
  carrossel_educativo: GalleryHorizontal,
  pov_pedido: Heart,
  maos_do_casal: Hand,
};

const TOM_DO_ESTADO: Record<EstadoDaPeca, Tom> = {
  a_fazer: "neutro",
  gravado: "atencao",
  editado: "atencao",
  no_ar: "bom",
  vencedor: "bom",
  pausado: "ruim",
  descartado: "ruim",
};

const PAPEL_CURTO: Record<PapelDoProduto, string> = { ancora: "Âncora", entrada: "Entrada", teste: "Teste" };
const NOME_DO_ESTADO = Object.fromEntries(ESTADOS.map((e) => [e.id, e.nome])) as Record<EstadoDaPeca, string>;
const formatoDe = (id: FormatoId) => FORMATOS.find((f) => f.id === id)!;
const anguloDe = (id: string) => ANGULOS.find((a) => a.id === id);
const campo = "h-10 w-full min-w-0 rounded-[10px] border border-border bg-white px-3 text-sm text-ink outline-none focus:border-[var(--setor)]";
const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
const nomeDoMes = (m: string) => `${MESES[Number(m.slice(5, 7)) - 1]} de ${m.slice(0, 4)}`;

function Selo({ tom, children }: { tom: Tom; children: React.ReactNode }) {
  const t = COR_DO_TOM[tom];
  return (
    <span
      className="inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 text-[0.68rem] font-bold"
      style={tom === "neutro" ? { color: "var(--color-muted)", background: "rgb(23 21 18 / 0.06)" } : { color: t.texto, background: t.fundo }}
    >
      {children}
    </span>
  );
}

function Barra({ feitas, total }: { feitas: number; total: number }) {
  const pct = total ? Math.round((feitas / total) * 100) : 0;
  return (
    <div className="flex items-center gap-2">
      <div className="h-2 flex-1 overflow-hidden rounded-full bg-black/[0.06]" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
        <div className="h-full rounded-full bg-[var(--setor)] transition-all" style={{ width: `${pct}%` }} />
      </div>
      <span className="shrink-0 text-xs font-semibold tabular-nums text-muted">
        {feitas} de {total}
      </span>
    </div>
  );
}

/** A nota de diversidade num anel, com a lista do que passou e do que falta. */
function NotaDeDiversidade({ pecas, titulo }: { pecas: PecaParaMedir[]; titulo: string }) {
  const d = medirDiversidade(pecas);
  const tom: Tom = d.nota >= 80 ? "bom" : d.nota >= 55 ? "atencao" : "ruim";
  const cor = COR_DO_TOM[tom].texto;
  const raio = 26;
  const volta = 2 * Math.PI * raio;
  return (
    <div className="glass min-w-0 rounded-[16px] p-4">
      <div className="flex items-center gap-4">
        <svg width="68" height="68" viewBox="0 0 68 68" aria-hidden className="shrink-0">
          <circle cx="34" cy="34" r={raio} fill="none" stroke="rgb(23 21 18 / 0.08)" strokeWidth="7" />
          <circle cx="34" cy="34" r={raio} fill="none" stroke={cor} strokeWidth="7" strokeLinecap="round" strokeDasharray={`${(d.nota / 100) * volta} ${volta}`} transform="rotate(-90 34 34)" />
          <text x="34" y="39" textAnchor="middle" fontSize="16" fontWeight="700" fill={cor}>{d.nota}</text>
        </svg>
        <div className="min-w-0">
          <p className="eyebrow text-[0.62rem]">{titulo}</p>
          <p className="mt-1 text-sm font-semibold text-ink">
            {tom === "bom" ? "Diverso o bastante para o Andromeda" : tom === "atencao" ? "Quase lá: falta variar" : "Parecido demais: o Meta junta tudo num anúncio só"}
          </p>
        </div>
      </div>
      <ul className="mt-3 grid grid-cols-1 gap-1.5">
        {d.itens.map((i) => (
          <li key={i.texto} className="flex items-start gap-2 text-xs leading-snug" style={{ color: i.ok ? COR_DO_TOM.bom.texto : COR_DO_TOM.atencao.texto }}>
            {i.ok ? <Check size={13} className="mt-0.5 shrink-0" aria-hidden /> : <span aria-hidden className="mt-0.5 shrink-0 font-bold">!</span>}
            <span className="min-w-0 text-ink/80">{i.texto}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Pendências
// ---------------------------------------------------------------------------

function Pendencias({ dados, acoes }: { dados: DadosDoPlano; acoes: AcoesDoPlano }) {
  const router = useRouter();
  const [rodando, iniciar] = useTransition();
  const [marcadas, setMarcadas] = useState<Record<string, boolean>>({});
  const [nova, setNova] = useState("");
  const grupos = [...new Set(dados.pendencias.map((p) => p.grupo))];
  const [grupoNovo, setGrupoNovo] = useState(grupos[0] ?? "Campanhas");
  const [erro, setErro] = useState<string | null>(null);
  const feita = (id: string, original: boolean) => marcadas[id] ?? original;
  const total = dados.pendencias.length;
  const feitas = dados.pendencias.filter((p) => feita(p.id, p.feita)).length;

  const alternar = (id: string, atual: boolean) => {
    setMarcadas((m) => ({ ...m, [id]: !atual }));
    iniciar(async () => {
      const r = await acoes.marcar(id, !atual);
      if (!r.ok) {
        setMarcadas((m) => ({ ...m, [id]: atual }));
        setErro(r.erro);
      } else router.refresh();
    });
  };

  return (
    <div className="grid min-w-0 grid-cols-1 gap-4">
      <div className="glass rounded-[16px] p-4">
        <p className="text-sm font-semibold text-ink">Antes de subir verba, isto precisa estar resolvido</p>
        <div className="mt-2"><Barra feitas={feitas} total={total} /></div>
        {erro ? <p className="mt-2 text-xs font-semibold" style={{ color: COR_DO_TOM.ruim.texto }}>{erro}</p> : null}
      </div>
      {total === 0 ? <p className="text-sm text-muted">Nenhuma pendência. Escreva uma embaixo.</p> : null}
      <div className="grid min-w-0 grid-cols-1 gap-4 lg:grid-cols-2">
        {grupos.map((g) => {
          const doGrupo = dados.pendencias.filter((p) => p.grupo === g);
          const ok = doGrupo.filter((p) => feita(p.id, p.feita)).length;
          return (
            <section key={g} className="glass min-w-0 rounded-[16px] p-4">
              <div className="flex items-center justify-between gap-3">
                <h3 className="text-sm font-bold text-ink">{g}</h3>
                <Selo tom={ok === doGrupo.length ? "bom" : "neutro"}>{ok}/{doGrupo.length}</Selo>
              </div>
              <ul className="mt-3 grid grid-cols-1 gap-1">
                {doGrupo.map((p) => {
                  const marcada = feita(p.id, p.feita);
                  return (
                    <li key={p.id} className="group flex min-w-0 items-start gap-2.5 rounded-[10px] px-1.5 py-1.5 hover:bg-black/[0.03]">
                      <button
                        type="button"
                        onClick={() => alternar(p.id, marcada)}
                        aria-pressed={marcada}
                        aria-label={marcada ? `Desmarcar: ${p.titulo}` : `Marcar como feita: ${p.titulo}`}
                        className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-[6px] border-2 transition-colors"
                        style={marcada ? { background: "var(--setor)", borderColor: "var(--setor)", color: "#fff" } : { borderColor: "rgb(23 21 18 / 0.25)" }}
                      >
                        {marcada ? <Check size={13} strokeWidth={3} aria-hidden /> : null}
                      </button>
                      <div className="min-w-0 flex-1">
                        <p className={`text-sm leading-snug [overflow-wrap:anywhere] ${marcada ? "text-muted line-through" : "text-ink"}`}>{p.titulo}</p>
                        {p.detalhe ? <p className="mt-0.5 text-xs leading-snug text-muted [overflow-wrap:anywhere]">{p.detalhe}</p> : null}
                        {marcada && p.feitaPor ? <p className="mt-0.5 text-[0.68rem] text-muted">Feita por {p.feitaPor}</p> : null}
                      </div>
                      <button
                        type="button"
                        onClick={() => iniciar(async () => { const r = await acoes.arquivar(p.id); if (r.ok) router.refresh(); else setErro(r.erro); })}
                        className="shrink-0 rounded-[8px] p-1 text-muted opacity-60 hover:bg-black/5 hover:opacity-100"
                        aria-label={`Tirar da lista: ${p.titulo}`}
                      >
                        <Trash2 size={14} aria-hidden />
                      </button>
                    </li>
                  );
                })}
              </ul>
            </section>
          );
        })}
      </div>
      <form
        className="glass grid min-w-0 grid-cols-1 gap-2 rounded-[16px] p-4 sm:grid-cols-[12rem_1fr_auto]"
        onSubmit={(e) => {
          e.preventDefault();
          iniciar(async () => {
            const r = await acoes.criar(grupoNovo, nova);
            if (!r.ok) return setErro(r.erro);
            setNova("");
            setErro(null);
            router.refresh();
          });
        }}
      >
        <select value={grupoNovo} onChange={(e) => setGrupoNovo(e.target.value)} className={campo} aria-label="Grupo">
          {[...new Set([...grupos, "Campanhas", "Criativos", "Loja", "Medição"])].map((g) => <option key={g}>{g}</option>)}
        </select>
        <input value={nova} onChange={(e) => setNova(e.target.value)} placeholder="Nova pendência" className={campo} maxLength={200} aria-label="Nova pendência" />
        <button type="submit" disabled={rodando || nova.trim().length < 3} className="inline-flex h-10 items-center justify-center gap-1.5 rounded-[10px] bg-[var(--setor)] px-4 text-sm font-semibold text-white disabled:opacity-50">
          {rodando ? <LoaderCircle size={15} className="animate-spin" aria-hidden /> : <Plus size={15} aria-hidden />} Adicionar
        </button>
      </form>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Estrutura
// ---------------------------------------------------------------------------

function Estrutura({ mes }: { mes: string }) {
  const [porDia, setPorDia] = useState(665);
  const campanhas = estruturaSugerida(porDia, mes);
  return (
    <div className="grid min-w-0 grid-cols-1 gap-4">
      <div className="glass grid min-w-0 grid-cols-1 gap-3 rounded-[16px] p-4 sm:grid-cols-[1fr_auto] sm:items-center">
        <div className="min-w-0">
          <p className="text-sm font-semibold text-ink">Poucas campanhas, público amplo, muito criativo diferente</p>
          <p className="mt-1 text-xs leading-snug text-muted">
            É o que o Andromeda do Meta premia: ele escolhe quem vê cada anúncio pelo criativo. Dividir em vários conjuntos por interesse só divide o aprendizado. O que abre público novo é peça nova e diferente.
          </p>
        </div>
        <label className="flex items-center gap-2 text-sm text-ink">
          <span className="whitespace-nowrap text-xs font-semibold text-muted">Verba por dia</span>
          <input type="number" min={50} step={10} value={porDia} onChange={(e) => setPorDia(Math.max(0, Number(e.target.value) || 0))} className={`${campo} w-28`} />
        </label>
      </div>
      <div className="grid min-w-0 grid-cols-1 gap-4 lg:grid-cols-2">
        {(["meta", "google"] as const).map((plat) => (
          <section key={plat} className="min-w-0">
            <h3 className="mb-2 text-sm font-bold text-ink">{plat === "meta" ? "Meta (Instagram e Facebook)" : "Google"}</h3>
            <ol className="grid grid-cols-1 gap-3">
              {campanhas.filter((c) => c.plataforma === plat).map((c) => (
                <li key={c.nome} className="glass min-w-0 rounded-[16px] p-4">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <p className="min-w-0 font-mono text-[0.78rem] font-bold text-ink [overflow-wrap:anywhere]">{c.nome}</p>
                    <span className="rounded-full bg-[var(--setor)] px-2.5 py-0.5 text-xs font-bold text-white">{reais(c.porDia)}/dia</span>
                  </div>
                  <p className="mt-2 text-xs text-muted">{c.objetivo}</p>
                  <dl className="mt-3 grid grid-cols-1 gap-2 border-l-2 border-[var(--setor)] pl-3 text-xs leading-snug">
                    <div><dt className="font-bold text-ink">Público</dt><dd className="text-ink/80">{c.publico}</dd></div>
                    <div><dt className="font-bold text-ink">Criativos</dt><dd className="text-ink/80">{c.criativos}</dd></div>
                    <div><dt className="font-bold text-ink">Regra</dt><dd className="text-ink/80">{c.regra}</dd></div>
                  </dl>
                  <div className="mt-2 flex justify-end"><BotaoCopiar valor={c.nome} /></div>
                </li>
              ))}
            </ol>
          </section>
        ))}
      </div>
      <section className="glass min-w-0 rounded-[16px] p-4">
        <h3 className="text-sm font-bold text-ink">Regras da semana</h3>
        <ul className="mt-2 grid grid-cols-1 gap-1.5 text-sm text-ink/85 sm:grid-cols-2">
          {[
            "Nome do anúncio começa com o código da peça (DEZ03-CXP-TAM). É assim que a tela acha o resultado.",
            "UTM do anúncio com {{ad.name}}: a loja liga a venda à peça certa.",
            "Não mexer em nada por 7 dias depois de ligar.",
            "Pausar o que gastou duas vezes o CPA alvo sem vender.",
            "Subir 20% por vez, no máximo a cada 3 dias, só no que está abaixo do alvo.",
            "3 a 5 peças novas por semana na campanha de vendas.",
            "Peça vencedora vai para a de vendas com o MESMO post, para levar curtidas e comentários.",
            "Leitura toda segunda: pedidos pagos, CPA misto e Origem dos pedidos.",
          ].map((r) => (
            <li key={r} className="flex gap-2"><Target size={14} className="mt-0.5 shrink-0 text-[var(--setor)]" aria-hidden /> <span className="min-w-0">{r}</span></li>
          ))}
        </ul>
      </section>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Peças
// ---------------------------------------------------------------------------

function Gerador({ dados, inicio, acoes, aberto }: { dados: DadosDoPlano; inicio: number; acoes: AcoesDoPlano; aberto: boolean }) {
  const router = useRouter();
  const [mostrar, setMostrar] = useState(aberto);
  const [quantidade, setQuantidade] = useState(20);
  const [rosto, setRosto] = useState("Raquel");
  const [dataDeCorte, setDataDeCorte] = useState("");
  const [parcelas, setParcelas] = useState(0);
  const [papeis, setPapeis] = useState<Record<string, PapelDoProduto | "fora">>(() => Object.fromEntries(dados.produtos.map((p) => [p.trayId, p.papel])));
  const [semFormatos, setSemFormatos] = useState<FormatoId[]>([]);
  const [resposta, setResposta] = useState<string | null>(null);
  const [rodando, iniciar] = useTransition();

  const produtos: ProdutoDoPlano[] = dados.produtos.filter((p) => papeis[p.trayId] !== "fora").map((p) => ({ ...p, papel: (papeis[p.trayId] as PapelDoProduto) ?? p.papel }));
  const config: Configuracao = { mes: dados.mes, quantidade, rosto, dataDeCorte, parcelas, freteGratis: 0, produtos, semFormatos, inicio };
  const plano = useMemo(() => montarPlano(config), [JSON.stringify(config)]); // eslint-disable-line react-hooks/exhaustive-deps
  const travados = ANGULOS.map((a) => ({ a, falta: exigenciasQueFaltam(a, config) })).filter((x) => x.falta.length);

  if (!mostrar) {
    return (
      <button type="button" onClick={() => setMostrar(true)} className="glass inline-flex w-full items-center justify-center gap-2 rounded-[16px] p-4 text-sm font-semibold text-[var(--setor)]">
        <Wand2 size={16} aria-hidden /> Gerar mais peças para {nomeDoMes(dados.mes)}
      </button>
    );
  }

  return (
    <section className="glass min-w-0 rounded-[18px] p-4 sm:p-5">
      <div className="flex items-center gap-2">
        <Wand2 size={18} className="text-[var(--setor)]" aria-hidden />
        <h3 className="text-base font-bold text-ink">Gerar o plano de {nomeDoMes(dados.mes)}</h3>
      </div>
      <div className="mt-4 grid min-w-0 grid-cols-2 gap-3 sm:grid-cols-4">
        <label className="grid gap-1 text-xs font-semibold text-muted">
          Quantas peças
          <select value={quantidade} onChange={(e) => setQuantidade(Number(e.target.value))} className={campo}>
            {[8, 12, 20, 30].map((n) => <option key={n} value={n}>{n}</option>)}
          </select>
        </label>
        <label className="grid gap-1 text-xs font-semibold text-muted">
          Quem aparece falando
          <input value={rosto} onChange={(e) => setRosto(e.target.value)} maxLength={40} className={campo} />
        </label>
        <label className="grid gap-1 text-xs font-semibold text-muted">
          Corte do Natal (ex.: 18/12)
          <input value={dataDeCorte} onChange={(e) => setDataDeCorte(e.target.value.replace(/[^0-9/]/g, "").slice(0, 5))} placeholder="a fábrica diz" className={campo} />
        </label>
        <label className="grid gap-1 text-xs font-semibold text-muted">
          Vezes sem juros
          <input type="number" min={0} max={12} value={parcelas || ""} onChange={(e) => setParcelas(Math.max(0, Math.min(12, Number(e.target.value) || 0)))} placeholder="confirmar" className={campo} />
        </label>
      </div>

      <p className="mt-4 text-xs font-bold text-ink">Alianças do plano <span className="font-normal text-muted">(as mais vendidas pagas em 60 dias, com o preço de {dados.precoDe.split("-").reverse().join("/")}. Âncora puxa gente nova, entrada vai no remarketing e no catálogo, teste roda pouco)</span></p>
      {dados.produtos.length === 0 ? <p className="mt-1 text-xs text-muted">Nenhuma venda paga com aliança nos últimos 60 dias.</p> : null}
      <ul className="mt-2 grid min-w-0 grid-cols-1 gap-2 sm:grid-cols-2">
        {dados.produtos.map((p) => (
          <li key={p.trayId} className="flex min-w-0 items-center gap-3 rounded-[12px] border border-border bg-white p-2">
            {p.imagem ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={p.imagem} alt="" width={44} height={44} className="h-11 w-11 shrink-0 rounded-[8px] object-cover" />
            ) : <span className="h-11 w-11 shrink-0 rounded-[8px] bg-black/5" />}
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold text-ink">{p.nome}</p>
              <p className="text-xs text-muted">{reais(p.preco)} · {p.vendidos} vendidos</p>
            </div>
            <select
              value={papeis[p.trayId]}
              onChange={(e) => setPapeis((m) => ({ ...m, [p.trayId]: e.target.value as PapelDoProduto | "fora" }))}
              className="h-9 w-[6.5rem] shrink-0 rounded-[8px] border border-border bg-white px-2 text-xs text-ink"
              aria-label={`Papel de ${p.nome}`}
            >
              {(Object.keys(NOME_DO_PAPEL) as PapelDoProduto[]).map((k) => <option key={k} value={k} title={NOME_DO_PAPEL[k]}>{PAPEL_CURTO[k]}</option>)}
              <option value="fora">Fora</option>
            </select>
          </li>
        ))}
      </ul>

      <p className="mt-4 text-xs font-bold text-ink">Formatos <span className="font-normal text-muted">(toque para tirar o que não dá para fazer agora)</span></p>
      <div className="mt-2 flex flex-wrap gap-1.5">
        {FORMATOS.map((f) => {
          const fora = semFormatos.includes(f.id);
          const Icone = ICONE_DO_FORMATO[f.id];
          return (
            <button
              key={f.id}
              type="button"
              aria-pressed={!fora}
              onClick={() => setSemFormatos((l) => (fora ? l.filter((x) => x !== f.id) : [...l, f.id]))}
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors ${fora ? "border-border bg-white text-muted line-through" : "border-transparent bg-[var(--setor)] text-white"}`}
            >
              <Icone size={13} aria-hidden /> {f.nome}
            </button>
          );
        })}
      </div>

      {travados.length ? (
        <div className="mt-4 rounded-[12px] p-3 text-xs leading-snug" style={{ background: COR_DO_TOM.atencao.fundo, color: COR_DO_TOM.atencao.texto }}>
          <p className="font-bold">Ângulos travados até preencher:</p>
          <ul className="mt-1 list-disc pl-4">
            {travados.map(({ a, falta }) => <li key={a.id}>{a.nome}: falta {falta.map((f) => NOME_DA_EXIGENCIA[f]).join(" e ")}</li>)}
          </ul>
        </div>
      ) : null}

      <div className="mt-5 grid min-w-0 grid-cols-1 gap-4 lg:grid-cols-[1fr_20rem]">
        <div className="min-w-0">
          <p className="text-xs font-bold text-ink">Prévia: {plano.length} peças <span className="font-normal text-muted">(o visual é só ideia: o cenário é de exemplo, o texto e o preço são os da peça)</span></p>
          <ol className="mt-2 grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
            {plano.map((p) => {
              const f = formatoDe(p.formato);
              return (
                <li key={p.codigo} className="min-w-0">
                  <Mockup formato={p.formato} gancho={p.gancho} produto={p.produtoNome} preco={produtos.find((x) => x.trayId === p.produtoTrayId)?.preco} largura={150} />
                  <p className="mt-1.5 font-mono text-[0.68rem] font-bold text-ink">{p.codigo}</p>
                  <p className="text-[0.68rem] leading-snug text-muted">{f.nome} · {anguloDe(p.angulo)?.nome} · semana {p.semana}</p>
                </li>
              );
            })}
          </ol>
        </div>
        <div className="grid min-w-0 content-start gap-3">
          <NotaDeDiversidade pecas={plano} titulo="Diversidade da prévia" />
          <button
            type="button"
            disabled={rodando || !plano.length}
            onClick={() =>
              iniciar(async () => {
                const r = await acoes.salvar(dados.mes, plano);
                if (!r.ok) return setResposta(r.erro);
                setResposta(`${r.gravadas} peças salvas${r.puladas ? `, ${r.puladas} já existiam` : ""}.`);
                setMostrar(false);
                router.refresh();
              })
            }
            className="inline-flex h-11 items-center justify-center gap-2 rounded-[12px] bg-[var(--setor)] px-4 text-sm font-bold text-white disabled:opacity-50"
          >
            {rodando ? <LoaderCircle size={16} className="animate-spin" aria-hidden /> : <ListChecks size={16} aria-hidden />} Salvar {plano.length} peças no plano
          </button>
          {resposta ? <p className="text-xs font-semibold text-ink">{resposta}</p> : null}
        </div>
      </div>
    </section>
  );
}

function CartaoDaPeca({ p, acoes, preco, referencias }: { p: PecaSalva; acoes: AcoesDoPlano; preco: number | null; referencias: Referencia[] }) {
  const router = useRouter();
  const [aberto, setAberto] = useState(false);
  const [grande, setGrande] = useState(false);
  const [estado, setEstado] = useState<EstadoDaPeca>(p.estado);
  const [notas, setNotas] = useState(p.notas);
  const [erro, setErro] = useState<string | null>(null);
  const [rodando, iniciar] = useTransition();
  const f = formatoDe(p.formato);
  const a = anguloDe(p.angulo);
  const Icone = ICONE_DO_FORMATO[p.formato];
  const proximo = proximoEstadoDaPeca(estado, p.formato);

  const mudar = (novo: EstadoDaPeca) => {
    const antes = estado;
    setEstado(novo);
    iniciar(async () => {
      const r = await acoes.mudarEstado(p.id, novo);
      if (!r.ok) {
        setEstado(antes);
        setErro(r.erro);
      } else router.refresh();
    });
  };

  const r = p.resultado;
  const cpa = r && r.compras > 0 ? r.gasto / r.compras : null;

  return (
    <li className="glass min-w-0 rounded-[16px] p-3.5">
      <div className="flex min-w-0 items-start gap-3">
        <button type="button" onClick={() => setGrande(true)} className="shrink-0 rounded-[14px] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--setor)]" aria-label={`Ver o exemplo de ${p.codigo} grande`}>
          <Mockup formato={p.formato} gancho={p.gancho} produto={p.produtoNome} preco={preco} largura={116} />
        </button>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <Icone size={14} className="text-[var(--setor)]" aria-hidden />
            <span className="font-mono text-[0.72rem] font-bold text-ink">{p.codigo}</span>
            <Selo tom={TOM_DO_ESTADO[estado]}>{NOME_DO_ESTADO[estado]}</Selo>
            <span className="text-[0.68rem] text-muted">semana {p.semana} · {p.ondeRoda === "remarketing" ? "remarketing" : p.ondeRoda === "teste" ? "teste" : "vendas"}</span>
          </div>
          <p className="mt-1 text-sm font-semibold leading-snug text-ink [overflow-wrap:anywhere]">“{p.gancho}”</p>
          <p className="mt-0.5 text-xs text-muted">{f.nome} · {a?.nome} · {p.produtoNome || "sem produto"}</p>
        </div>
      </div>

      {grande ? (
        <div className="fixed inset-0 z-[80] grid place-items-center bg-black/70 p-4" role="dialog" aria-modal="true" aria-label={`Exemplo de ${p.codigo}`} onClick={() => setGrande(false)} onKeyDown={(e) => e.key === "Escape" && setGrande(false)}>
          <div className="grid justify-items-center gap-3" onClick={(e) => e.stopPropagation()}>
            <Mockup formato={p.formato} gancho={p.gancho} produto={p.produtoNome} preco={preco} largura={typeof window === "undefined" ? 300 : Math.round(Math.min(320, window.innerWidth - 48, ((window.innerHeight - 150) * 9) / 16))} prioridade />
            <p className="max-w-xs text-center text-xs text-white/80">O cenário é de exemplo, gerado por IA, só para dar a ideia. O texto e o preço são os da peça.</p>
            <button type="button" autoFocus onClick={() => setGrande(false)} className="rounded-full bg-white px-4 py-2 text-sm font-semibold text-ink">Fechar</button>
          </div>
        </div>
      ) : null}
      {r ? (
        <div className="mt-3 grid grid-cols-3 gap-2 rounded-[12px] bg-black/[0.03] p-2 text-center">
          <div><p className="text-[0.62rem] font-bold uppercase text-muted">Gasto</p><p className="text-sm font-bold text-ink">{reais(r.gasto)}</p></div>
          <div><p className="text-[0.62rem] font-bold uppercase text-muted">Compras</p><p className="text-sm font-bold text-ink">{Math.round(r.compras)}</p></div>
          <div><p className="text-[0.62rem] font-bold uppercase text-muted">CPA</p><p className="text-sm font-bold text-ink">{cpa ? reais(cpa) : "sem venda"}</p></div>
        </div>
      ) : estado === "no_ar" ? (
        <p className="mt-2 text-[0.7rem] text-muted">Sem resultado ainda: o nome do anúncio no Gerenciador precisa começar com {p.codigo}.</p>
      ) : null}

      <div className="mt-3 flex flex-wrap items-center gap-2">
        {proximo ? (
          <button
            type="button"
            disabled={rodando}
            onClick={() => mudar(proximo)}
            className="inline-flex h-9 items-center gap-1.5 rounded-[10px] bg-[var(--setor)] px-3 text-xs font-bold text-white disabled:opacity-50"
          >
            <Check size={14} aria-hidden /> Marcar {NOME_DO_ESTADO[proximo].toLowerCase()}
          </button>
        ) : null}
        <select value={estado} onChange={(e) => mudar(e.target.value as EstadoDaPeca)} className="h-9 rounded-[10px] border border-border bg-white px-2 text-xs text-ink" aria-label={`Estado de ${p.codigo}`}>
          {ESTADOS.map((e) => <option key={e.id} value={e.id}>{e.nome}</option>)}
        </select>
        <button type="button" onClick={() => setAberto((v) => !v)} aria-expanded={aberto} className="ml-auto inline-flex h-9 items-center gap-1 rounded-[10px] px-2 text-xs font-semibold text-[var(--setor)] hover:bg-black/5">
          Roteiro <ChevronDown size={14} className={`transition-transform ${aberto ? "rotate-180" : ""}`} aria-hidden />
        </button>
      </div>
      {estado === "a_fazer" || estado === "gravado" ? null : p.estadoPor ? <p className="mt-1 text-[0.68rem] text-muted">Marcado por {p.estadoPor}</p> : null}
      {erro ? <p className="mt-1 text-xs font-semibold" style={{ color: COR_DO_TOM.ruim.texto }}>{erro}</p> : null}

      {aberto ? (
        <div className="mt-3 grid min-w-0 grid-cols-1 gap-3 border-t border-border pt-3">
          <div>
            <p className="text-xs font-bold text-ink">Como fazer ({f.proporcao}{f.duracao ? `, ${f.duracao}` : ""})</p>
            <ol className="mt-1 list-decimal space-y-1 pl-4 text-xs leading-snug text-ink/85">
              {p.roteiro.map((passo, i) => <li key={i} className="[overflow-wrap:anywhere]">{passo}</li>)}
            </ol>
          </div>
          <div>
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-bold text-ink">Texto do anúncio</p>
              <BotaoCopiar valor={p.texto} />
            </div>
            <p className="mt-1 rounded-[10px] bg-black/[0.03] p-2 text-xs leading-snug text-ink/85 [overflow-wrap:anywhere]">{p.texto}</p>
          </div>
          <div className="flex items-center justify-between gap-2">
            <p className="min-w-0 text-xs text-muted">Nome do anúncio: <span className="font-mono text-ink">{p.codigo} | {f.nome}</span></p>
            <BotaoCopiar valor={`${p.codigo} | ${f.nome}`} />
          </div>
          {referencias.length ? (
            <div>
              <p className="text-xs font-bold text-ink">Referências parecidas</p>
              <ul className="mt-1 grid grid-cols-1 gap-1">
                {referencias.map((r) => (
                  <li key={r.id}>
                    <a href={r.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-start gap-1 text-xs text-[var(--setor)] hover:underline">
                      <ExternalLink size={12} className="mt-0.5 shrink-0" aria-hidden />
                      <span className="[overflow-wrap:anywhere]">{r.autor ? `${r.autor}: ` : ""}{r.gancho || r.titulo}</span>
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
          <label className="grid gap-1 text-xs font-bold text-ink">
            Notas
            <textarea
              value={notas}
              onChange={(e) => setNotas(e.target.value)}
              onBlur={() => notas !== p.notas && iniciar(async () => { const r = await acoes.editar(p.id, { notas }); if (!r.ok) setErro(r.erro); })}
              rows={2}
              maxLength={2000}
              placeholder="Link do arquivo, ajuste do roteiro, o que aprendeu"
              className="w-full resize-y rounded-[10px] border border-border bg-white p-2 text-xs font-normal text-ink outline-none focus:border-[var(--setor)]"
            />
          </label>
        </div>
      ) : null}
    </li>
  );
}

function Pecas({ dados, inicio, acoes }: { dados: DadosDoPlano; inicio: number; acoes: AcoesDoPlano }) {
  const [filtro, setFiltro] = useState<EstadoDaPeca | "todas">("todas");
  const contagem = Object.fromEntries(ESTADOS.map((e) => [e.id, dados.pecas.filter((p) => p.estado === e.id).length])) as Record<EstadoDaPeca, number>;
  const vistas = filtro === "todas" ? dados.pecas : dados.pecas.filter((p) => p.estado === filtro);
  const prontas = dados.pecas.filter((p) => ["no_ar", "vencedor", "pausado"].includes(p.estado)).length;

  return (
    <div className="grid min-w-0 grid-cols-1 gap-4">
      {dados.pecas.length ? (
        <div className="grid min-w-0 grid-cols-1 gap-4 lg:grid-cols-[1fr_20rem]">
          <div className="glass min-w-0 rounded-[16px] p-4">
            <p className="text-sm font-semibold text-ink">{dados.pecas.length} peças em {nomeDoMes(dados.mes)}</p>
            <div className="mt-2"><Barra feitas={prontas} total={dados.pecas.length} /></div>
            <p className="mt-1 text-[0.7rem] text-muted">Quantas já foram ao ar.</p>
            <MatrizDoPlano pecas={dados.pecas} />
          </div>
          <NotaDeDiversidade pecas={dados.pecas} titulo="Diversidade do plano salvo" />
        </div>
      ) : null}

      <Gerador dados={dados} inicio={inicio} acoes={acoes} aberto={dados.pecas.length === 0} />

      {dados.pecas.length ? (
        <>
          <div className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1">
            {(["todas", ...ESTADOS.map((e) => e.id).filter((e) => e !== "descartado")] as const).map((e) => (
              <button
                key={e}
                type="button"
                aria-pressed={filtro === e}
                onClick={() => setFiltro(e)}
                className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-semibold ${filtro === e ? "bg-ink text-white" : "bg-white text-ink ring-1 ring-border"}`}
              >
                {e === "todas" ? `Todas (${dados.pecas.length})` : `${NOME_DO_ESTADO[e]} (${contagem[e]})`}
              </button>
            ))}
          </div>
          <ul className="grid min-w-0 grid-cols-1 gap-3 lg:grid-cols-2">
            {vistas.map((p) => <CartaoDaPeca key={p.id} p={p} acoes={acoes} preco={dados.produtos.find((x) => x.trayId === p.produtoTrayId)?.preco ?? null} referencias={referenciasParecidas(dados.referencias, p.formato, p.angulo)} />)}
          </ul>
        </>
      ) : null}
    </div>
  );
}

/** Formato x ângulo: cada ponto é uma peça, pintado pelo estado. Vazio é espaço para criativo novo. */
function MatrizDoPlano({ pecas }: { pecas: PecaSalva[] }) {
  const formatos = FORMATOS.filter((f) => pecas.some((p) => p.formato === f.id));
  const angulos = ANGULOS.filter((a) => pecas.some((p) => p.angulo === a.id));
  return (
    <div className="mt-4 overflow-x-auto">
      <table className="text-[0.66rem]">
        <caption className="sr-only">Peças por formato e ângulo</caption>
        <thead>
          <tr>
            <th className="sticky left-0 bg-white/0" />
            {angulos.map((a) => <th key={a.id} scope="col" className="px-1 pb-1 font-semibold text-muted" title={a.nome}>{a.sigla}</th>)}
          </tr>
        </thead>
        <tbody>
          {formatos.map((f) => {
            const Icone = ICONE_DO_FORMATO[f.id];
            return (
              <tr key={f.id}>
                <th scope="row" className="whitespace-nowrap pr-2 text-left font-semibold text-ink"><span className="inline-flex items-center gap-1"><Icone size={11} aria-hidden />{f.sigla}</span></th>
                {angulos.map((a) => {
                  const p = pecas.find((x) => x.formato === f.id && x.angulo === a.id);
                  const t = p ? COR_DO_TOM[TOM_DO_ESTADO[p.estado]] : null;
                  return (
                    <td key={a.id} className="p-0.5 text-center">
                      <span
                        className="mx-auto block h-4 w-4 rounded-[4px]"
                        title={p ? `${p.codigo}: ${NOME_DO_ESTADO[p.estado]}` : `${f.nome} x ${a.nome}: livre`}
                        style={p ? { background: p.estado === "a_fazer" ? "var(--setor)" : t!.texto, opacity: p.estado === "a_fazer" ? 0.35 : 1 } : { background: "rgb(23 21 18 / 0.05)" }}
                      />
                    </td>
                  );
                })}
              </tr>
            );
          })}
        </tbody>
      </table>
      <p className="mt-1 text-[0.66rem] text-muted">Linha é formato, coluna é ângulo. Quadrado claro: a fazer. Verde: no ar. Cinza: espaço livre para peça nova.</p>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Pauta de gravação
// ---------------------------------------------------------------------------

const ICONE_DO_LUGAR = { loja: Store, fabrica: Factory, estudio: IconeImagem, qualquer: MapPin, edicao: Sparkles } as const;

function Gravacao({ dados }: { dados: DadosDoPlano }) {
  const grupos = pautaDeGravacao(dados.pecas);
  if (!dados.pecas.length) return <p className="text-sm text-muted">Gere e salve o plano na aba Peças: a pauta de gravação sai dele.</p>;
  if (!grupos.length) return <p className="text-sm text-muted">Nenhum vídeo a gravar: tudo do plano já passou da gravação.</p>;
  return (
    <div className="grid min-w-0 grid-cols-1 gap-4">
      <p className="text-sm text-muted">Os vídeos que ainda faltam gravar, por lugar. Um dia de gravação por lugar resolve o mês. Grave cada gancho em duas versões: a segunda vira teste.</p>
      {grupos.map((g) => {
        const Icone = ICONE_DO_LUGAR[g.onde];
        return (
          <section key={g.onde} className="glass min-w-0 rounded-[16px] p-4">
            <h3 className="flex items-center gap-2 text-sm font-bold text-ink"><Icone size={16} className="text-[var(--setor)]" aria-hidden /> {NOME_DO_LUGAR[g.onde]} ({g.pecas.length})</h3>
            <ol className="mt-3 grid grid-cols-1 gap-3">
              {g.pecas.map((p) => {
                const f = formatoDe(p.formato);
                return (
                  <li key={p.id} className="flex min-w-0 items-start gap-3">
                    <Mockup formato={p.formato} gancho={p.gancho} produto={p.produtoNome} largura={72} />
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-ink [overflow-wrap:anywhere]">“{p.gancho}”</p>
                      <p className="text-xs text-muted"><span className="font-mono">{p.codigo}</span> · {f.nome} · {f.duracao} · {p.produtoNome || "sem produto"}</p>
                      <p className="mt-1 text-xs leading-snug text-ink/80">{p.roteiro[0]}</p>
                    </div>
                  </li>
                );
              })}
            </ol>
          </section>
        );
      })}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Referências
// ---------------------------------------------------------------------------

/** Há quanto tempo um anúncio está no ar, em palavras. Anúncio antigo ainda ativo costuma ser o que vende. */
function tempoNoAr(desde: string | null): string | null {
  if (!desde) return null;
  const dias = Math.floor((Date.now() - Date.parse(`${desde}T12:00:00-03:00`)) / 86_400_000);
  if (dias < 0) return null;
  if (dias < 31) return `${dias} dias no ar`;
  const meses = Math.floor(dias / 30.4);
  return meses < 24 ? `${meses} ${meses === 1 ? "mês" : "meses"} no ar` : `${Math.floor(meses / 12)} anos no ar`;
}

const milhar = (n: number) => (n >= 1_000_000 ? `${(n / 1_000_000).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} mi` : n >= 1000 ? `${Math.round(n / 1000)} mil` : String(n));

function Referencias({ refs }: { refs: Referencia[] }) {
  const anuncios = refs.filter((r) => r.tipo === "anuncio");
  // Primeiro o que gerou pergunta de compra, depois o mais visto: view alta sem pergunta é só alcance.
  const videos = refs.filter((r) => r.tipo === "video").sort((a, b) => (b.comentariosCompra ?? 0) - (a.comentariosCompra ?? 0) || (b.views ?? 0) - (a.views ?? 0));
  const Chips = ({ r }: { r: Referencia }) => (
    <div className="mt-2 flex flex-wrap gap-1">
      {r.formato && FORMATOS.some((f) => f.id === r.formato) ? <Selo tom="neutro">{formatoDe(r.formato as FormatoId).nome}</Selo> : null}
      {r.angulo && anguloDe(r.angulo) ? <Selo tom="neutro">{anguloDe(r.angulo)!.nome}</Selo> : null}
    </div>
  );
  return (
    <div className="grid min-w-0 grid-cols-1 gap-5">
      <p className="text-sm text-muted">
        O que o mercado de alianças está rodando e o que viraliza. É material de outras lojas: serve para tirar ideia de formato e de gancho, nunca para copiar arte ou texto.
      </p>
      <section className="min-w-0">
        <h3 className="mb-2 text-sm font-bold text-ink">Vídeos que viralizaram ({videos.length}) <span className="font-normal text-muted">primeiro os que geraram pergunta de compra nos comentários</span></h3>
        {videos.length === 0 ? <p className="text-xs text-muted">A pesquisa dos Shorts ainda não entrou.</p> : null}
        <ul className="grid min-w-0 grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
          {videos.map((r) => {
            const pct = r.comentariosLidos ? Math.round(((r.comentariosCompra ?? 0) / r.comentariosLidos) * 100) : null;
            return (
              <li key={r.id} className="glass min-w-0 rounded-[16px] p-4">
                <div className="flex flex-wrap items-center gap-1.5">
                  {r.views != null ? <span className="rounded-full bg-[var(--setor)] px-2 py-0.5 text-xs font-bold text-white">{milhar(r.views)} views</span> : null}
                  {pct != null ? <Selo tom={pct >= 15 ? "bom" : pct >= 5 ? "atencao" : "neutro"}>{pct}% querem comprar</Selo> : null}
                </div>
                <a href={r.url} target="_blank" rel="noopener noreferrer" className="mt-2 inline-flex items-start gap-1 text-sm font-semibold text-ink hover:underline">
                  <span className="[overflow-wrap:anywhere]">{r.titulo}</span> <ExternalLink size={13} className="mt-1 shrink-0" aria-hidden />
                </a>
                <p className="text-[0.7rem] text-muted">{r.autor}</p>
                {r.gancho ? <p className="mt-1 text-xs leading-snug text-ink/85">{r.gancho}</p> : null}
                {r.exemplos.length ? (
                  <ul className="mt-2 space-y-0.5 text-[0.72rem] italic leading-snug text-muted">
                    {r.exemplos.map((e) => <li key={e}>“{e}”</li>)}
                  </ul>
                ) : null}
                <Chips r={r} />
              </li>
            );
          })}
        </ul>
      </section>
      <section className="min-w-0">
        <h3 className="mb-2 text-sm font-bold text-ink">Anúncios no ar na Biblioteca do Meta ({anuncios.length})</h3>
        <ul className="grid min-w-0 grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
          {anuncios.map((r) => (
            <li key={r.id} className="glass min-w-0 rounded-[16px] p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm font-bold text-ink">{r.autor}</p>
                {tempoNoAr(r.noArDesde) ? <Selo tom={(Date.now() - Date.parse(r.noArDesde!)) / 86_400_000 > 90 ? "bom" : "neutro"}>{tempoNoAr(r.noArDesde)}</Selo> : null}
              </div>
              <p className="mt-1 text-xs leading-snug text-ink/85 [overflow-wrap:anywhere]">“{r.gancho}”</p>
              {r.notas ? <p className="mt-1 text-[0.7rem] leading-snug text-muted">{r.notas}</p> : null}
              <Chips r={r} />
              <a href={r.url} target="_blank" rel="noopener noreferrer" className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-[var(--setor)] hover:underline">
                Abrir na Biblioteca <ExternalLink size={12} aria-hidden />
              </a>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Biblioteca
// ---------------------------------------------------------------------------

function Biblioteca() {
  return (
    <div className="grid min-w-0 grid-cols-1 gap-5">
      <section>
        <h3 className="mb-2 text-sm font-bold text-ink">Formatos ({FORMATOS.length})</h3>
        <ul className="grid min-w-0 grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
          {FORMATOS.map((f) => {
            const Icone = ICONE_DO_FORMATO[f.id];
            return (
              <li key={f.id} className="glass flex min-w-0 gap-3 rounded-[16px] p-4">
                <Mockup formato={f.id} gancho={(ANGULOS.find((a) => a.formatos[0] === f.id) ?? ANGULOS.find((a) => a.formatos.includes(f.id)))?.ganchos[0].replace(/\{\w+\}/g, "...") ?? f.nome} largura={96} />
                <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2.5">
                  <span className="painel-selo grid h-9 w-9 shrink-0 place-items-center rounded-[10px]"><Icone size={17} aria-hidden /></span>
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-ink">{f.nome}</p>
                    <p className="text-[0.7rem] text-muted">{f.proporcao}{f.duracao ? ` · ${f.duracao}` : ""} · esforço {f.esforco} · {f.funil.join(" e ")}</p>
                  </div>
                </div>
                <p className="mt-2 text-xs leading-snug text-ink/85">{f.porQue}</p>
                {f.naConta ? <p className="mt-2 rounded-[10px] p-2 text-[0.7rem] leading-snug" style={{ background: COR_DO_TOM.bom.fundo, color: COR_DO_TOM.bom.texto }}>Na conta: {f.naConta}</p> : null}
                </div>
              </li>
            );
          })}
        </ul>
      </section>
      <section>
        <h3 className="mb-2 text-sm font-bold text-ink">Ângulos ({ANGULOS.length})</h3>
        <ul className="grid min-w-0 grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
          {ANGULOS.map((a) => (
            <li key={a.id} className="glass min-w-0 rounded-[16px] p-4">
              <div className="flex flex-wrap items-center gap-1.5">
                <p className="text-sm font-bold text-ink">{a.nome}</p>
                <Selo tom="neutro">{a.funil}</Selo>
              </div>
              <p className="mt-0.5 text-[0.7rem] text-muted">Fala com: {NOME_DA_PERSONA[a.persona]}</p>
              <ul className="mt-2 space-y-1 text-xs italic leading-snug text-ink/85">
                {a.ganchos.map((g) => <li key={g} className="[overflow-wrap:anywhere]">“{g}”</li>)}
              </ul>
              {a.exige.length ? <p className="mt-2 text-[0.7rem] font-semibold" style={{ color: COR_DO_TOM.atencao.texto }}>Precisa de {a.exige.map((e) => NOME_DA_EXIGENCIA[e]).join(" e ")}</p> : null}
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Tela
// ---------------------------------------------------------------------------

export function TelaDoPlano({ dados, inicio, acoes }: { dados: DadosDoPlano; inicio: number; acoes: AcoesDoPlano }) {
  const pendentes = dados.pendencias.filter((p) => !p.feita).length;
  const [aba, setAba] = useState<Aba>(pendentes > 0 ? "pendencias" : "pecas");
  const abas: { id: Aba; nome: string; Icone: LucideIcon; conta?: number }[] = [
    { id: "pendencias", nome: "Pendências", Icone: ListChecks, conta: pendentes },
    { id: "estrutura", nome: "Estrutura", Icone: Target },
    { id: "pecas", nome: "Peças", Icone: Clapperboard, conta: dados.pecas.filter((p) => p.estado === "a_fazer").length },
    { id: "gravacao", nome: "Gravação", Icone: Mic },
    { id: "referencias", nome: "Referências", Icone: ExternalLink, conta: dados.referencias.length },
    { id: "biblioteca", nome: "Formatos e ângulos", Icone: LayoutGrid },
  ];

  return (
    <div data-painel-largo className="grid min-w-0 grid-cols-1 gap-5">
      <header className="min-w-0">
        <p className="eyebrow">Tráfego</p>
        <h1 className="font-display mt-1 text-3xl text-ink sm:text-4xl">Plano de criativos</h1>
        <p className="mt-2 max-w-3xl text-sm text-muted">
          O que falta resolver, como montar as campanhas e as peças de {nomeDoMes(dados.mes)}, com o check de cada uma. O plano sugere; quem sobe o anúncio no Gerenciador é você.
        </p>
      </header>

      <nav aria-label="Partes do plano" className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1">
        {abas.map((a) => (
          <button
            key={a.id}
            type="button"
            aria-pressed={aba === a.id}
            onClick={() => setAba(a.id)}
            className={`inline-flex shrink-0 items-center gap-1.5 rounded-[12px] px-3.5 py-2 text-sm font-semibold transition-colors ${aba === a.id ? "bg-[var(--setor)] text-white" : "bg-white text-ink ring-1 ring-border hover:bg-black/[0.03]"}`}
          >
            <a.Icone size={15} aria-hidden /> {a.nome}
            {a.conta ? <span className={`rounded-full px-1.5 text-[0.68rem] font-bold ${aba === a.id ? "bg-white/25" : "bg-black/[0.06]"}`}>{a.conta}</span> : null}
          </button>
        ))}
      </nav>

      {aba === "pendencias" ? <Pendencias dados={dados} acoes={acoes} /> : null}
      {aba === "estrutura" ? <Estrutura mes={dados.mes} /> : null}
      {aba === "pecas" ? <Pecas dados={dados} inicio={inicio} acoes={acoes} /> : null}
      {aba === "gravacao" ? <Gravacao dados={dados} /> : null}
      {aba === "referencias" ? <Referencias refs={dados.referencias} /> : null}
      {aba === "biblioteca" ? <Biblioteca /> : null}
    </div>
  );
}
