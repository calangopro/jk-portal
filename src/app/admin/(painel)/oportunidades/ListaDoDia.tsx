"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, Check, ChevronDown, Copy, Hourglass, Loader2, MessageCircle, PhoneOff, Plus, ShoppingBag, ThumbsDown, Undo2, UserCheck, UserX, X } from "lucide-react";
import { LinkRapido } from "@/components/ui/LinkRapido";
import { prazoEmPalavra, tomDoPrazo } from "@/lib/clientes/oportunidades";
import {
  MAIS, NOME_DO_RESULTADO, OPCOES_DE_RESULTADO, PRAZO_DO_CHAMADO_DIAS, fotoDoItem, linkDoWhatsapp, textoDeQuemCuida,
  type ContatoDeHoje, type FotoDoItem, type ItemDaLista, type OpcaoDeResultado, type Resultado,
} from "@/lib/clientes/prospeccao";
import type { DadosDaListaDoDia, RespostaDoContato } from "@/lib/clientes/prospeccao-dados";
import { textoDaSugestao, type PedidoDoSite } from "@/lib/pedidos/do-site";
import { avisarQueOPedidoMudou } from "@/app/admin/(painel)/pedido/abrir";
import { avisarQueAsContagensMudaram } from "../ContagensDoMenu";
import { SeloDeTom } from "../Pecas";

/**
 * A lista do dia do time (cartões 106 e 121): quem chamar hoje, por quê, o
 * que dizer e o que oferecer, e o resultado de cada contato. A lista é UMA SÓ
 * para todos os vendedores: qualquer um atende qualquer cliente, e quem toca
 * em "Chamar no WhatsApp" segura o cliente até dizer como foi (no máximo
 * `PRAZO_DO_CHAMADO_DIAS`), para outro não chamar junto. O cliente chamado
 * sai da lista e vai para a aba "Chamei" de quem chamou (cartão 139). A venda
 * é de quem vendeu (a última assistência), não de quem só chamou.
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
  /** Cartão 139: "Sem interesse" vai como "falei" com esta nota. */
  nota?: string | null;
}) => Promise<RespostaDoContato>;
export type Desfazer = (id: number) => Promise<{ ok: true } | { ok: false; erro: string }>;
export type MarcarPedido = (numero: number) => Promise<{ ok: true } | { ok: false; erro: string }>;
export type Reservar = (ref: string, item?: FotoDoItem | null) => Promise<{ ok: true } | { ok: false; erro: string; por?: string }>;

type FeitoAgora = { item: ItemDaLista; resultado: Resultado; id: number; nota?: string | null };

const botao = "painel-toque inline-flex h-10 items-center justify-center gap-1.5 rounded-full px-4 text-xs font-semibold disabled:opacity-60";
const claro = `${botao} border border-ink/12 bg-white text-ink`;

const ICONE: Record<Resultado, typeof Check> = { falei: Check, sem_resposta: PhoneOff, vendeu: ShoppingBag, nao_quer: UserX, numero_errado: X };
const ICONE_DA_OPCAO: Record<string, typeof Check> = { ...ICONE, sem_interesse: ThumbsDown };

function hora(instante: string): string {
  const d = new Date(instante);
  return Number.isNaN(d.getTime()) ? "" : d.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo" });
}

/** "hoje às 14:55" ou "em 28/11 às 14:55": o chamado dos outros agora segura o cliente por dias. */
function quandoFoi(instante: string): string {
  const d = new Date(instante);
  if (Number.isNaN(d.getTime())) return "";
  const dia = (x: Date) => x.toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" });
  return dia(d) === dia(new Date()) ? `hoje às ${hora(instante)}` : `em ${dia(d).slice(0, 5)} às ${hora(instante)}`;
}

export function ListaDoDia({
  dados, mais, registrar, desfazer, reservar, compras = [], marcarPedido,
}: {
  dados: DadosDaListaDoDia;
  mais: number;
  registrar: Registrar;
  desfazer: Desfazer;
  /** Segura o cliente para quem vai chamar. Sem ela (a tela de exemplo), o botão só abre o WhatsApp. */
  reservar?: Reservar;
  /** Cartão 107: pedidos pagos sem vendedor de clientes que a pessoa atendeu por último. */
  compras?: PedidoDoSite[];
  marcarPedido?: MarcarPedido;
}) {
  const router = useRouter();
  const [agora, setAgora] = useState<FeitoAgora[]>([]);
  const [desfeitos, setDesfeitos] = useState<number[]>([]);
  const [emCurso, setEmCurso] = useState<string | null>(null);
  const [erro, setErro] = useState<{ id: string; texto: string } | null>(null);
  const [chamando, setChamando] = useState<string[]>([]);
  // O cartão chamado nesta visita continua na tela, mesmo depois de o servidor tirá-lo da lista (ele foi para "Chamei").
  const [guardados, setGuardados] = useState<ItemDaLista[]>([]);

  const nomeDe = (id: string) => dados.vendedores.find((v) => v.id === id)?.nome ?? "outra pessoa";
  const primeiroDe = (id: string) => (id === dados.eu ? "Você" : nomeDe(id).split(" ")[0]);

  const aoRegistrar = async (item: ItemDaLista, resultado: Resultado, nota: string | null = null) => {
    setEmCurso(item.id);
    setErro(null);
    const r = await registrar({
      ref: item.ref, fonte: item.fonte, tipo: item.tipo, ocorrencia: item.ocorrencia, resultado, cliente: item.cliente, motivo: item.motivo, nota,
    }).catch(() => ({ ok: false as const, erro: "Não deu para registrar agora. Tente de novo em alguns segundos." }));
    setEmCurso(null);
    if (!r.ok) {
      setErro({ id: item.id, texto: r.erro });
      return;
    }
    setChamando((l) => l.filter((x) => x !== item.id));
    setAgora((l) => [...l, { item, resultado, id: r.id, nota }]);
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

  // O toque no WhatsApp abre a conversa na hora (o navegador não deixa abrir depois de esperar) e registra o
  // chamado em seguida (cartão 139). O cartão continua nesta visita, com "como foi" à mão; na próxima, ele
  // está na aba "Chamei".
  const aoChamar = async (item: ItemDaLista) => {
    setChamando((l) => (l.includes(item.id) ? l : [...l, item.id]));
    setGuardados((l) => (l.some((x) => x.id === item.id) ? l : [...l, item]));
    if (!reservar) return;
    const r = await reservar(item.ref, fotoDoItem(item)).catch(() => null);
    if (r && !r.ok) {
      setChamando((l) => l.filter((x) => x !== item.id));
      setErro({ id: item.id, texto: r.erro });
    }
  };

  if (dados.vendedores.length === 0) {
    return (
      <p className="glass mt-5 rounded-[18px] p-5 text-sm text-muted">
        <span className="font-semibold text-ink">Nenhuma conta de vendedor ativa.</span> A lista do dia é das contas do nível Vendas.
        Convide o time em Usuários com esse nível.
      </p>
    );
  }

  const l = dados.lista;
  const feitosAgora = new Set(agora.map((f) => f.item.id));
  const doServidor = dados.contatosDeHoje.filter((f) => !desfeitos.includes(f.id) && !agora.some((a) => a.id === f.id));
  const feitos: (ContatoDeHoje | FeitoAgora)[] = [...doServidor, ...agora];
  const doServidorIds = new Set(l.pendentes.map((i) => i.id));
  const pendentes = [...l.pendentes, ...guardados.filter((g) => !doServidorIds.has(g.id) && chamando.includes(g.id))].filter((i) => !feitosAgora.has(i.id));
  const total = new Set([...doServidor.map((f) => f.chave), ...agora.map((a) => a.item.chave)]).size;
  const meta = Math.max(l.tamanho, total);
  const pct = meta > 0 ? Math.min(total / meta, 1) : 0;
  // Pela lista já sem repetição (o que o servidor mandou mais o feito agora que ele ainda não mandou).
  const porVendedor = (id: string) => feitos.filter((f) => ("item" in f ? dados.eu : f.vendedor) === id).length;

  return (
    <div>
      {compras.length > 0 && marcarPedido ? <ComprasDepois compras={compras} eu={dados.eu} marcarPedido={marcarPedido} /> : null}

      <section className="mt-6" aria-label="Lista de hoje do time">
        <div className="glass rounded-[18px] p-4 sm:p-5">
          <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
            <h2 className="font-display text-xl text-ink sm:text-2xl">Lista de hoje do time</h2>
            <p className="text-sm text-muted">
              <span className="numeros font-semibold text-ink">{total}</span> de <span className="numeros">{meta}</span> feitos
            </p>
          </div>
          <div className="mt-3 h-2 overflow-hidden rounded-full bg-ink/8" role="progressbar" aria-valuemin={0} aria-valuemax={meta} aria-valuenow={total} aria-label="Contatos feitos hoje pelo time">
            <div className="h-full rounded-full bg-[var(--setor)]" style={{ width: `${pct * 100}%` }} />
          </div>
          <p className="mt-2.5 text-xs text-muted">
            A mesma lista para todo o time: qualquer vendedor atende qualquer cliente. Quem toca em “Chamar no WhatsApp” fica com o cliente até
            dizer como foi (no máximo {PRAZO_DO_CHAMADO_DIAS} dias), e ele vai para a aba Chamei. A venda é de quem vendeu, não de quem só chamou.
          </p>
          <ul className="mt-2.5 flex flex-wrap gap-1.5" aria-label="Contatos de hoje por vendedor">
            {dados.vendedores.map((v) => (
              <li key={v.id} className={`inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-xs font-semibold ${v.id === dados.eu ? "painel-aba-ativa" : "border border-ink/12 bg-white text-ink"}`}>
                {v.id === dados.eu ? "Você" : v.nome.split(" ")[0]}
                <span className="numeros opacity-80">
                  {porVendedor(v.id)}/{l.porVendedor}
                </span>
              </li>
            ))}
          </ul>
        </div>

        {pendentes.length === 0 ? (
          <div className="glass mt-3 flex flex-wrap items-center justify-between gap-3 rounded-[16px] p-4 text-sm text-muted">
            <p>
              <span className="font-semibold text-ink">{total > 0 ? "Lista de hoje concluída." : "Ninguém para chamar hoje."}</span>{" "}
              {l.sobra > 0 ? `Ainda há ${l.sobra} ${l.sobra === 1 ? "nome" : "nomes"} nas bases.` : "As bases não têm mais ninguém para hoje."}
            </p>
            {l.sobra > 0 ? (
              <LinkRapido href={`?aba=lista&mais=${mais + MAIS}`} scroll={false} className={claro}>
                <Plus size={14} aria-hidden="true" /> Puxar mais {MAIS}
              </LinkRapido>
            ) : null}
          </div>
        ) : (
          <ul className="mt-3 grid grid-cols-1 gap-3 lg:grid-cols-2">
            {pendentes.map((i) => (
              <CartaoDaLista
                key={i.id}
                item={i}
                emCurso={emCurso}
                erro={erro}
                aoRegistrar={aoRegistrar}
                aoChamar={aoChamar}
                chamando={chamando.includes(i.id)}
                cuida={i.cuida && i.cuida !== dados.eu ? textoDeQuemCuida(nomeDe(i.cuida).split(" ")[0], i.cuidaPor) : null}
              />
            ))}
          </ul>
        )}

        {l.emAtendimento.length > 0 ? (
          <div className="mt-4">
            <h3 className="text-sm font-semibold text-ink">Chamados por outros vendedores, esperando resposta</h3>
            <ul className="mt-2 space-y-2">
              {l.emAtendimento.map((a) => (
                <li key={a.item.id} className="glass flex items-start gap-2 rounded-[14px] px-4 py-2.5 text-xs text-muted">
                  <Hourglass size={13} className="mt-0.5 shrink-0 text-ink" aria-hidden="true" />
                  <p className="min-w-0">
                    <span className="font-semibold text-ink">{a.item.cliente ?? "Cliente"}</span>: {primeiroDe(a.vendedor)} chamou {quandoFoi(a.em)}.
                  </p>
                </li>
              ))}
            </ul>
          </div>
        ) : null}

        {feitos.length > 0 ? (
          <div className="mt-4">
            <h3 className="text-sm font-semibold text-ink">Feitos hoje</h3>
            <ul className="mt-2 space-y-2">
              {feitos.map((f) => {
                const c = "item" in f ? { id: f.id, chave: f.item.chave, cliente: f.item.cliente, resultado: f.resultado, vendedor: dados.eu ?? "", em: "", nota: f.nota ?? null } : { ...f, nota: null };
                const Icone = ICONE[c.resultado];
                const pode = c.vendedor === dados.eu || dados.verTodos;
                return (
                  <li key={c.id} className="glass flex flex-wrap items-center justify-between gap-x-3 gap-y-2 rounded-[14px] px-4 py-2.5">
                    <p className="min-w-0 text-xs text-muted">
                      <Icone size={13} className="mr-1 inline align-[-2px] text-ink" aria-hidden="true" />
                      <span className="font-semibold text-ink">{c.cliente ?? "Cliente"}</span>: {(c.nota ?? NOME_DO_RESULTADO[c.resultado]).toLowerCase()}
                      {c.em ? `, às ${hora(c.em)}` : ", agora"}
                      {c.vendedor ? `, por ${c.vendedor === dados.eu ? "você" : nomeDe(c.vendedor)}` : ""}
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
    </div>
  );
}

function CartaoDaLista({
  item, emCurso, erro, aoRegistrar, aoChamar, chamando, cuida,
}: {
  item: ItemDaLista;
  emCurso: string | null;
  erro: { id: string; texto: string } | null;
  aoRegistrar: (item: ItemDaLista, resultado: Resultado, nota?: string | null) => void;
  aoChamar: (item: ItemDaLista) => void;
  /** Esta pessoa já tocou em "Chamar no WhatsApp" nesta visita. */
  chamando: boolean;
  /** A frase de quem já cuida do cliente (informação), quando é outro vendedor. */
  cuida: string | null;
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
      {cuida ? <p className="mt-1 text-xs text-muted">{cuida}</p> : null}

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
          <a href={link} target="_blank" rel="noreferrer" onClick={() => aoChamar(item)} className={`${botao} painel-aba-ativa w-full sm:w-auto`}>
            <MessageCircle size={15} aria-hidden="true" /> {chamando ? "Abrir a conversa de novo" : "Chamar no WhatsApp com a frase"}
          </a>
        ) : (
          <p className="text-xs text-muted">Sem WhatsApp válido. Confira o telefone na ficha.</p>
        )}
        {chamando ? (
          <p className="mt-2.5 rounded-[10px] bg-[var(--setor)]/10 px-3 py-2 text-xs text-ink">
            <Check size={13} className="mr-1 inline align-[-2px]" aria-hidden="true" />
            Chamado. O cliente fica com você e está na aba{" "}
            <LinkRapido href="?aba=chamei" scroll={false} className="font-semibold underline decoration-ink/30 underline-offset-2">
              Chamei
              <ArrowRight size={11} className="ml-0.5 inline align-[-1px]" aria-hidden="true" />
            </LinkRapido>
            . Marque como foi agora ou depois, por lá.
          </p>
        ) : null}
        <p className="mt-3 text-[0.68rem] font-bold uppercase tracking-wide text-muted">Como foi</p>
        <div className="mt-1.5 grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
          {OPCOES_DE_RESULTADO.map((o: OpcaoDeResultado) => {
            const Icone = ICONE_DA_OPCAO[o.chave];
            return (
              <button key={o.chave} type="button" disabled={ocupado} onClick={() => aoRegistrar(item, o.resultado, o.nota ?? null)} className={claro}>
                {emCurso === item.id ? <Loader2 size={13} className="animate-spin" aria-hidden="true" /> : <Icone size={14} aria-hidden="true" />} {o.nome}
              </button>
            );
          })}
        </div>
        <div className="mt-2 flex flex-wrap gap-2">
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
 * Cartões 107 e 121: a quem a pessoa deu a última assistência e comprou no site depois, sem vendedor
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
    <section className="glass mt-5 rounded-[18px] p-4 sm:p-5" aria-label="Compraram depois do seu atendimento">
      <h2 className="font-display text-xl text-ink">Compraram depois do seu atendimento</h2>
      <p className="mt-1 text-xs text-muted">
        Pedidos pagos no site, sem vendedor, de clientes a quem você deu a última assistência antes da compra (pela lista do dia ou na Kommo). Se a
        venda foi sua, marque.
      </p>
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
