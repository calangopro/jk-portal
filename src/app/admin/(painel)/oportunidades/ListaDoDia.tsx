"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Check, ChevronDown, Copy, Loader2, MessageCircle, PhoneOff, Plus, ShoppingBag, Undo2, UserCheck, UserX, X } from "lucide-react";
import { LinkRapido } from "@/components/ui/LinkRapido";
import { prazoEmPalavra, tomDoPrazo } from "@/lib/clientes/oportunidades";
import {
  MAIS, NOME_DO_RESULTADO, linkDoWhatsapp,
  type ContatoDeHoje, type FilaDoVendedor, type ItemDaLista, type Resultado,
} from "@/lib/clientes/prospeccao";
import type { DadosDaListaDoDia, RespostaDoContato } from "@/lib/clientes/prospeccao-dados";
import { textoDaSugestao, type PedidoDoSite } from "@/lib/pedidos/do-site";
import { avisarQueOPedidoMudou } from "@/app/admin/(painel)/pedido/abrir";
import { avisarQueAsContagensMudaram } from "../ContagensDoMenu";
import { SeloDeTom } from "../Pecas";

/**
 * A lista do dia de cada vendedor (cartão 106): quem chamar hoje, por quê, o
 * que dizer e o que oferecer, e o resultado de cada contato.
 *
 * Como nas oportunidades, QUEM MANDA NA TELA É O QUE FOI FEITO NESTA VISITA:
 * o painel reaproveita por 30 segundos a página que já buscou, e o contato
 * registrado agora sai da lista e entra em "Feitos hoje" sem esperar o
 * redesenho. O redesenho é pedido do mesmo jeito.
 *
 * O botão do WhatsApp só ABRE a conversa, com a frase escrita. Quem manda é o
 * vendedor, e ele ajusta o texto antes.
 *
 * As ações vêm de fora, como propriedade, para a tela poder ser vista sem sessão.
 */

export type Registrar = (a: {
  ref: string; fonte: string; tipo: string | null; ocorrencia: string | null; resultado: string; cliente: string | null; motivo: string | null;
}) => Promise<RespostaDoContato>;
export type Desfazer = (id: number) => Promise<{ ok: true } | { ok: false; erro: string }>;
export type MarcarPedido = (numero: number) => Promise<{ ok: true } | { ok: false; erro: string }>;

type FeitoAgora = { item: ItemDaLista; resultado: Resultado; id: number };

const botao = "painel-toque inline-flex h-10 items-center justify-center gap-1.5 rounded-full px-4 text-xs font-semibold disabled:opacity-60";
const claro = `${botao} border border-ink/12 bg-white text-ink`;

const ICONE: Record<Resultado, typeof Check> = { falei: Check, sem_resposta: PhoneOff, vendeu: ShoppingBag, nao_quer: UserX, numero_errado: X };

function hora(instante: string): string {
  const d = new Date(instante);
  return Number.isNaN(d.getTime()) ? "" : d.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo" });
}

export function ListaDoDia({
  dados, visto, mais, registrar, desfazer, compras = [], marcarPedido,
}: {
  dados: DadosDaListaDoDia;
  /** A lista aberta: o id de um vendedor ou "todos". */
  visto: string;
  mais: number;
  registrar: Registrar;
  desfazer: Desfazer;
  /** Cartão 107: pedidos pagos sem vendedor de clientes que a pessoa chamou nos 30 dias antes. Só na lista dela. */
  compras?: PedidoDoSite[];
  marcarPedido?: MarcarPedido;
}) {
  const router = useRouter();
  const [agora, setAgora] = useState<FeitoAgora[]>([]);
  const [desfeitos, setDesfeitos] = useState<number[]>([]);
  const [emCurso, setEmCurso] = useState<string | null>(null);
  const [erro, setErro] = useState<{ id: string; texto: string } | null>(null);

  const feitosAgora = new Set(agora.map((f) => f.item.id));
  const filas = visto === "todos" ? dados.lista.filas : dados.lista.filas.filter((f) => f.vendedor.id === visto);
  const nomeDe = (id: string) => dados.vendedores.find((v) => v.id === id)?.nome ?? "outra pessoa";

  const aoRegistrar = async (item: ItemDaLista, resultado: Resultado) => {
    setEmCurso(item.id);
    setErro(null);
    const r = await registrar({
      ref: item.ref, fonte: item.fonte, tipo: item.tipo, ocorrencia: item.ocorrencia, resultado, cliente: item.cliente, motivo: item.motivo,
    }).catch(() => ({ ok: false as const, erro: "Não deu para registrar agora. Tente de novo em alguns segundos." }));
    setEmCurso(null);
    if (!r.ok) {
      setErro({ id: item.id, texto: r.erro });
      return;
    }
    setAgora((l) => [...l, { item, resultado, id: r.id }]);
    avisarQueAsContagensMudaram();
    router.refresh();
  };

  const aoDesfazer = async (id: number) => {
    setEmCurso(`c${id}`);
    setErro(null);
    const r = await desfazer(id).catch(() => ({ ok: false as const, erro: "Não deu para desfazer agora." }));
    setEmCurso(null);
    if (!r.ok) {
      setErro({ id: `c${id}`, texto: r.erro });
      return;
    }
    setAgora((l) => l.filter((f) => f.id !== id));
    setDesfeitos((l) => [...l, id]);
    avisarQueAsContagensMudaram();
    router.refresh();
  };

  if (dados.vendedores.length === 0) {
    return (
      <p className="glass mt-5 rounded-[18px] p-5 text-sm text-muted">
        <span className="font-semibold text-ink">Nenhuma conta de vendedor ativa.</span> A lista do dia divide os nomes entre as
        contas do nível Vendas. Convide o time em Usuários com esse nível.
      </p>
    );
  }

  return (
    <div>
      {dados.verTodos ? (
        <nav aria-label="Lista de quem" className="painel-fila -mx-1 mt-5 flex gap-1.5 overflow-x-auto px-1 pb-1">
          {[{ id: "todos", nome: "Todos" }, ...dados.vendedores].map((v) => {
            const fila = dados.lista.filas.find((f) => f.vendedor.id === v.id);
            const feitos = v.id === "todos" ? dados.contatosDeHoje.length : fila?.feitos.length ?? 0;
            return (
              <LinkRapido
                key={v.id}
                href={`?aba=lista&de=${v.id}`}
                scroll={false}
                aria-current={visto === v.id ? "page" : undefined}
                className={`painel-toque inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-3.5 text-xs font-semibold ${visto === v.id ? "painel-aba-ativa" : "border border-ink/12 bg-white text-ink"}`}
              >
                {v.nome}
                <span className="numeros opacity-80">{v.id === "todos" ? feitos : `${feitos}/${fila?.meta ?? 0}`}</span>
              </LinkRapido>
            );
          })}
        </nav>
      ) : null}

      {compras.length > 0 && marcarPedido ? <ComprasDepois compras={compras} eu={dados.eu} marcarPedido={marcarPedido} /> : null}

      {filas.length === 0 ? (
        <p className="glass mt-5 rounded-[18px] p-5 text-sm text-muted">
          <span className="font-semibold text-ink">Sua conta não tem lista própria.</span> A lista do dia é das contas do nível Vendas.
        </p>
      ) : (
        filas.map((fila) => (
          <Fila
            key={fila.vendedor.id}
            fila={fila}
            dados={dados}
            sozinha={filas.length === 1}
            mais={mais}
            agora={agora.filter((f) => f.item.dono === fila.vendedor.id)}
            feitosAgora={feitosAgora}
            desfeitos={desfeitos}
            emCurso={emCurso}
            erro={erro}
            nomeDe={nomeDe}
            aoRegistrar={aoRegistrar}
            aoDesfazer={aoDesfazer}
          />
        ))
      )}
    </div>
  );
}

function Fila({
  fila, dados, sozinha, mais, agora, feitosAgora, desfeitos, emCurso, erro, nomeDe, aoRegistrar, aoDesfazer,
}: {
  fila: FilaDoVendedor;
  dados: DadosDaListaDoDia;
  sozinha: boolean;
  mais: number;
  agora: FeitoAgora[];
  feitosAgora: Set<string>;
  desfeitos: number[];
  emCurso: string | null;
  erro: { id: string; texto: string } | null;
  nomeDe: (id: string) => string;
  aoRegistrar: (item: ItemDaLista, resultado: Resultado) => void;
  aoDesfazer: (id: number) => void;
}) {
  const doServidor = fila.feitos.filter((f) => !desfeitos.includes(f.id) && !agora.some((a) => a.id === f.id));
  const feitos: (ContatoDeHoje | FeitoAgora)[] = [...doServidor, ...agora];
  const pendentes = fila.pendentes.filter((i) => !feitosAgora.has(i.id));
  const total = new Set([...doServidor.map((f) => f.chave), ...agora.map((a) => a.item.chave)]).size;
  const meta = Math.max(fila.meta, total);
  const minha = fila.vendedor.id === dados.eu;
  const sobra = dados.lista.sobra[fila.vendedor.id] ?? 0;
  const pct = meta > 0 ? Math.min(total / meta, 1) : 0;

  return (
    <section className="mt-6" aria-label={`Lista de hoje de ${fila.vendedor.nome}`}>
      <div className="glass rounded-[18px] p-4 sm:p-5">
        <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
          <h2 className="font-display text-xl text-ink sm:text-2xl">{minha ? "Sua lista de hoje" : `Lista de hoje de ${fila.vendedor.nome}`}</h2>
          <p className="text-sm text-muted">
            <span className="numeros font-semibold text-ink">{total}</span> de <span className="numeros">{meta}</span> feitos
          </p>
        </div>
        <div className="mt-3 h-2 overflow-hidden rounded-full bg-ink/8" role="progressbar" aria-valuemin={0} aria-valuemax={meta} aria-valuenow={total} aria-label="Contatos feitos hoje">
          <div className="h-full rounded-full bg-[var(--setor)]" style={{ width: `${pct * 100}%` }} />
        </div>
        {!minha && sozinha ? (
          <p className="mt-2.5 text-xs text-muted">Você está vendo a lista de {fila.vendedor.nome}. O contato que você registrar aqui fica no seu nome.</p>
        ) : null}
      </div>

      {pendentes.length === 0 ? (
        <div className="glass mt-3 flex flex-wrap items-center justify-between gap-3 rounded-[16px] p-4 text-sm text-muted">
          <p>
            <span className="font-semibold text-ink">{total > 0 ? "Lista de hoje concluída." : "Ninguém para chamar hoje."}</span>{" "}
            {sobra > 0 ? `Ainda há ${sobra} ${sobra === 1 ? "nome" : "nomes"} nas bases.` : "As bases não têm mais ninguém para hoje."}
          </p>
          {sobra > 0 && sozinha ? (
            <LinkRapido href={`?aba=lista&de=${fila.vendedor.id}&mais=${mais + MAIS}`} scroll={false} className={claro}>
              <Plus size={14} aria-hidden="true" /> Puxar mais {MAIS}
            </LinkRapido>
          ) : null}
        </div>
      ) : (
        <ul className="mt-3 grid grid-cols-1 gap-3 lg:grid-cols-2">
          {pendentes.map((i) => (
            <CartaoDaLista key={i.id} item={i} emCurso={emCurso} erro={erro} aoRegistrar={aoRegistrar} />
          ))}
        </ul>
      )}

      {feitos.length > 0 ? (
        <div className="mt-4">
          <h3 className="text-sm font-semibold text-ink">Feitos hoje</h3>
          <ul className="mt-2 space-y-2">
            {feitos.map((f) => {
              const c = "item" in f ? { id: f.id, chave: f.item.chave, cliente: f.item.cliente, resultado: f.resultado, vendedor: dados.eu ?? "", em: "" } : f;
              const Icone = ICONE[c.resultado];
              const pode = c.vendedor === dados.eu || dados.verTodos;
              return (
                <li key={c.id} className="glass flex flex-wrap items-center justify-between gap-x-3 gap-y-2 rounded-[14px] px-4 py-2.5">
                  <p className="min-w-0 text-xs text-muted">
                    <Icone size={13} className="mr-1 inline align-[-2px] text-ink" aria-hidden="true" />
                    <span className="font-semibold text-ink">{c.cliente ?? "Cliente"}</span>: {NOME_DO_RESULTADO[c.resultado].toLowerCase()}
                    {c.em ? `, às ${hora(c.em)}` : ", agora"}
                    {c.vendedor && c.vendedor !== fila.vendedor.id ? `, por ${c.vendedor === dados.eu ? "você" : nomeDe(c.vendedor)}` : ""}
                  </p>
                  {pode ? (
                    <button type="button" disabled={emCurso !== null} onClick={() => aoDesfazer(c.id)} className={`${botao} h-8 border border-ink/12 bg-white px-3 text-ink`}>
                      {emCurso === `c${c.id}` ? <Loader2 size={12} className="animate-spin" aria-hidden="true" /> : <Undo2 size={12} aria-hidden="true" />} Desfazer
                    </button>
                  ) : null}
                  {erro?.id === `c${c.id}` ? <p className="basis-full text-xs font-semibold text-[#b01919]">{erro.texto}</p> : null}
                </li>
              );
            })}
          </ul>
        </div>
      ) : null}
    </section>
  );
}

function CartaoDaLista({
  item, emCurso, erro, aoRegistrar,
}: {
  item: ItemDaLista;
  emCurso: string | null;
  erro: { id: string; texto: string } | null;
  aoRegistrar: (item: ItemDaLista, resultado: Resultado) => void;
}) {
  const [maisOpcoes, setMaisOpcoes] = useState(false);
  const [confirmar, setConfirmar] = useState<Resultado | null>(null);
  const [copiou, setCopiou] = useState(false);
  const ocupado = emCurso !== null;
  const link = linkDoWhatsapp(item.telefone, item.frase);
  const lugar = [item.cidade, item.uf].filter(Boolean).join(", ");

  const copiar = async () => {
    try {
      await navigator.clipboard.writeText(item.frase);
      setCopiou(true);
      setTimeout(() => setCopiou(false), 2000);
    } catch {
      setCopiou(false);
    }
  };

  const final = (r: Resultado) => {
    if (confirmar !== r) {
      setConfirmar(r);
      return;
    }
    setConfirmar(null);
    aoRegistrar(item, r);
  };

  return (
    <li className="glass flex min-w-0 flex-col rounded-[16px] p-4">
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5">
        <span className="painel-selo rounded-full px-2 py-0.5 text-[0.68rem] font-bold">{item.titulo}</span>
        {item.emDias !== null ? (
          <SeloDeTom tom={tomDoPrazo(item.emDias)}>{item.emDias < 0 ? `passou ${prazoEmPalavra(item.emDias)}` : prazoEmPalavra(item.emDias)}</SeloDeTom>
        ) : null}
      </div>

      <p className="mt-2.5 min-w-0">
        {item.abreFicha ? (
          <LinkRapido href={`/admin/clientes/${item.ref}`} className="break-words text-base font-semibold text-ink underline decoration-ink/20 underline-offset-4 hover:decoration-[var(--setor)]">
            {item.cliente ?? "Cliente sem nome"}
          </LinkRapido>
        ) : (
          <span className="break-words text-base font-semibold text-ink">{item.cliente ?? "Cliente sem nome"}</span>
        )}
        {lugar ? <span className="ml-2 text-xs text-muted">{lugar}</span> : null}
      </p>

      <p className="mt-2 text-sm font-semibold leading-snug text-ink">{item.motivo}</p>
      <p className="mt-1.5 text-sm leading-relaxed text-ink/80">
        <span className="font-semibold text-ink">O que oferecer: </span>
        {item.oferecer}
      </p>

      <figure className="mt-3 rounded-[12px] border border-ink/10 bg-white/70 p-3">
        <figcaption className="text-[0.68rem] font-bold uppercase tracking-wide text-muted">Para começar a conversa</figcaption>
        <blockquote className="mt-1 text-sm leading-relaxed text-ink [overflow-wrap:anywhere]">{item.frase}</blockquote>
        <button type="button" onClick={copiar} className="mt-2 inline-flex items-center gap-1.5 text-xs font-semibold text-ink underline decoration-ink/20 underline-offset-4">
          {copiou ? <Check size={12} aria-hidden="true" /> : <Copy size={12} aria-hidden="true" />} {copiou ? "Copiada" : "Copiar a frase"}
        </button>
      </figure>

      <div className="mt-auto pt-3.5">
        {link ? (
          <a href={link} target="_blank" rel="noreferrer" className={`${botao} painel-aba-ativa w-full sm:w-auto`}>
            <MessageCircle size={15} aria-hidden="true" /> Abrir no WhatsApp com a frase
          </a>
        ) : (
          <p className="text-xs text-muted">Sem WhatsApp válido. Confira o telefone na ficha.</p>
        )}
        <p className="mt-3 text-[0.68rem] font-bold uppercase tracking-wide text-muted">Como foi</p>
        <div className="mt-1.5 flex flex-wrap gap-2">
          {(["falei", "sem_resposta", "vendeu"] as const).map((r) => {
            const Icone = ICONE[r];
            return (
              <button key={r} type="button" disabled={ocupado} onClick={() => aoRegistrar(item, r)} className={`${claro} flex-1 sm:flex-none`}>
                {emCurso === item.id ? <Loader2 size={13} className="animate-spin" aria-hidden="true" /> : <Icone size={14} aria-hidden="true" />} {NOME_DO_RESULTADO[r]}
              </button>
            );
          })}
          <button type="button" onClick={() => setMaisOpcoes((v) => !v)} aria-expanded={maisOpcoes} className={`${botao} px-3 text-muted hover:text-ink`}>
            Mais <ChevronDown size={13} className={maisOpcoes ? "rotate-180" : ""} aria-hidden="true" />
          </button>
        </div>
        {maisOpcoes ? (
          <div className="mt-2 flex flex-wrap gap-2">
            {(["nao_quer", "numero_errado"] as const).map((r) => {
              const Icone = ICONE[r];
              return (
                <button key={r} type="button" disabled={ocupado} onClick={() => final(r)} className={`${claro} flex-1 sm:flex-none ${confirmar === r ? "border-[#b01919] text-[#b01919]" : ""}`}>
                  <Icone size={14} aria-hidden="true" /> {confirmar === r ? `Confirmar: ${NOME_DO_RESULTADO[r].toLowerCase()}` : NOME_DO_RESULTADO[r]}
                </button>
              );
            })}
            <p className="basis-full text-xs text-muted">O cliente sai de todas as listas, as de data também. Dá para desfazer hoje.</p>
          </div>
        ) : null}
        {erro?.id === item.id ? <p className="mt-2 text-xs font-semibold text-[#b01919]">{erro.texto}</p> : null}
      </div>
    </li>
  );
}

/**
 * Cartão 107: quem a pessoa chamou e comprou no site depois, sem vendedor
 * marcado. Um toque e o pedido entra no mês e no ranking dela. Nada é marcado
 * sozinho: o contato só sugere.
 */
function ComprasDepois({ compras, eu, marcarPedido }: { compras: PedidoDoSite[]; eu: string | null; marcarPedido: MarcarPedido }) {
  const [feitos, setFeitos] = useState<number[]>([]);
  const [emCurso, setEmCurso] = useState<number | null>(null);
  const [erro, setErro] = useState<{ numero: number; texto: string } | null>(null);
  const abertas = compras.filter((p) => !feitos.includes(p.numero));
  if (abertas.length === 0 && feitos.length === 0) return null;

  const marcar = async (numero: number) => {
    setEmCurso(numero);
    setErro(null);
    const r = await marcarPedido(numero).catch(() => ({ ok: false as const, erro: "Não deu para marcar agora." }));
    setEmCurso(null);
    if (!r.ok) return setErro({ numero, texto: r.erro });
    setFeitos((l) => [...l, numero]);
    avisarQueOPedidoMudou();
  };

  return (
    <section className="glass mt-5 rounded-[18px] p-4 sm:p-5" aria-label="Compraram depois do seu contato">
      <h2 className="font-display text-xl text-ink">Compraram depois do seu contato</h2>
      <p className="mt-1 text-xs text-muted">Pedidos pagos no site, sem vendedor, de clientes que você chamou pela lista. Se a venda foi sua, marque.</p>
      {feitos.length > 0 ? (
        <p className="mt-2 text-xs font-semibold text-ink">
          <Check size={13} className="mr-1 inline align-[-2px]" aria-hidden="true" />
          {feitos.length === 1 ? "Um pedido marcado" : `${feitos.length} pedidos marcados`} como seu. Já conta no mês e no ranking.
        </p>
      ) : null}
      <ul className="mt-3 space-y-2">
        {abertas.map((p) => (
          <li key={p.numero} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 rounded-[14px] border border-ink/10 bg-white/70 px-3.5 py-2.5">
            <div className="min-w-0 text-xs text-muted">
              <p className="text-sm font-semibold text-ink [overflow-wrap:anywhere]">
                Pedido <span className="numeros">{p.numero}</span>, {p.cliente ?? "cliente sem nome"}
              </p>
              {p.sugerido ? <p className="mt-0.5">{textoDaSugestao(p.sugerido, eu)}</p> : null}
            </div>
            <button type="button" disabled={emCurso !== null} onClick={() => void marcar(p.numero)} className={`${botao} painel-aba-ativa`}>
              {emCurso === p.numero ? <Loader2 size={13} className="animate-spin" aria-hidden="true" /> : <UserCheck size={14} aria-hidden="true" />} Fui eu que vendi
            </button>
            {erro?.numero === p.numero ? <p className="basis-full text-xs font-semibold text-[#b01919]">{erro.texto}</p> : null}
          </li>
        ))}
      </ul>
      <LinkRapido href="/admin/pedidos-do-site?filtro=meus_contatos" className="mt-3 inline-block text-xs font-semibold text-ink underline decoration-ink/20 underline-offset-4">
        Ver todos em Pedidos do site
      </LinkRapido>
    </section>
  );
}
