"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Check, ChevronDown, Loader2, MessageCircle, PhoneOff, ShoppingBag, ThumbsDown, Undo2, UserX, X } from "lucide-react";
import { LinkRapido } from "@/components/ui/LinkRapido";
import {
  CHAMADO_NA_ABA_DIAS, NOME_DO_RESULTADO, OPCOES_DE_RESULTADO, PRAZO_DO_CHAMADO_DIAS, linkDoWhatsapp, situacaoDoChamado,
  type Chamado, type OpcaoDeResultado,
} from "@/lib/clientes/prospeccao";
import { avisarQueAsContagensMudaram } from "../ContagensDoMenu";
import type { Registrar } from "./ListaDoDia";

/**
 * A aba "Chamei" (cartão 139), pedido do Thiago: todo cliente em que a pessoa
 * tocou em "Chamar no WhatsApp" e ainda não disse como foi. Daqui ela marca o
 * resultado pela MESMA porta da lista (`prospeccao_registrar`), abre a
 * conversa de novo ou devolve o cliente ao time ("Não chamei").
 *
 * Os mais antigos primeiro: é o que está para soltar. O chamado segura o
 * cliente para o time por `PRAZO_DO_CHAMADO_DIAS`; depois disso ele continua
 * aqui, mas outro vendedor já pode chamar.
 */

export type Soltar = (chave: string) => Promise<{ ok: true } | { ok: false; erro: string }>;

const botao = "painel-toque inline-flex h-10 items-center justify-center gap-1.5 rounded-full px-4 text-xs font-semibold disabled:opacity-60";
const claro = `${botao} border border-ink/12 bg-white text-ink`;
const ICONE: Record<string, typeof Check> = { falei: Check, sem_interesse: ThumbsDown, sem_resposta: PhoneOff, vendeu: ShoppingBag, nao_quer: UserX, numero_errado: X };

const MAIS_OPCOES: OpcaoDeResultado[] = [
  { chave: "nao_quer", resultado: "nao_quer", nome: NOME_DO_RESULTADO.nao_quer },
  { chave: "numero_errado", resultado: "numero_errado", nome: NOME_DO_RESULTADO.numero_errado },
];

function quando(instante: string, agora: number): string {
  const d = new Date(instante);
  if (Number.isNaN(d.getTime())) return "";
  const fmt = (o: Intl.DateTimeFormatOptions) => d.toLocaleString("pt-BR", { ...o, timeZone: "America/Sao_Paulo" });
  const hora = fmt({ hour: "2-digit", minute: "2-digit" });
  const dia = (x: number) => new Date(x).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" });
  if (dia(d.getTime()) === dia(agora)) return `hoje às ${hora}`;
  if (dia(d.getTime()) === dia(agora - 86_400_000)) return `ontem às ${hora}`;
  return `${fmt({ day: "2-digit", month: "2-digit" })} às ${hora}`;
}

type Feito = { chave: string; cliente: string | null; texto: string };

export function Chamados({ chamados, registrar, soltar, agora = Date.now() }: { chamados: Chamado[] | null; registrar: Registrar; soltar: Soltar; agora?: number }) {
  const router = useRouter();
  const [feitos, setFeitos] = useState<Feito[]>([]);
  const [emCurso, setEmCurso] = useState<string | null>(null);
  const [erro, setErro] = useState<{ chave: string; texto: string } | null>(null);

  if (chamados === null) {
    return (
      <p className="glass mt-5 rounded-[18px] p-5 text-sm text-muted">
        <span className="font-semibold text-ink">Não deu para ler os seus chamados agora.</span> Recarregue a página em alguns segundos.
      </p>
    );
  }

  const abertos = chamados.filter((c) => !feitos.some((f) => f.chave === c.chave));

  const aoRegistrar = async (c: Chamado, o: OpcaoDeResultado) => {
    if (!c.item) return;
    setEmCurso(c.chave);
    setErro(null);
    const r = await registrar({
      ref: c.ref, fonte: c.item.fonte, tipo: c.item.tipo, ocorrencia: c.item.ocorrencia, resultado: o.resultado, cliente: c.item.cliente, motivo: c.item.motivo, nota: o.nota ?? null,
    }).catch(() => ({ ok: false as const, erro: "Não deu para registrar agora. Tente de novo em alguns segundos." }));
    setEmCurso(null);
    if (!r.ok) return setErro({ chave: c.chave, texto: r.erro });
    setFeitos((l) => [...l, { chave: c.chave, cliente: c.item?.cliente ?? null, texto: o.nome.toLowerCase() }]);
    avisarQueAsContagensMudaram();
    router.refresh();
  };

  const aoSoltar = async (c: Chamado) => {
    setEmCurso(c.chave);
    setErro(null);
    const r = await soltar(c.chave).catch(() => ({ ok: false as const, erro: "Não deu para devolver agora." }));
    setEmCurso(null);
    if (!r.ok) return setErro({ chave: c.chave, texto: r.erro });
    setFeitos((l) => [...l, { chave: c.chave, cliente: c.item?.cliente ?? null, texto: "voltou para a lista do time" }]);
    router.refresh();
  };

  return (
    <section className="mt-6" aria-label="Clientes que você chamou">
      <div className="glass rounded-[18px] p-4 sm:p-5">
        <h2 className="font-display text-xl text-ink sm:text-2xl">Chamei, falta dizer como foi</h2>
        <p className="mt-1.5 text-xs text-muted">
          Todo cliente em que você tocou em “Chamar no WhatsApp” fica aqui até você marcar como foi. Enquanto isso ele fica com você: sai da lista
          do time por até {PRAZO_DO_CHAMADO_DIAS} dias. Depois disso outro vendedor já pode chamar, mas ele continua aqui por{" "}
          {CHAMADO_NA_ABA_DIAS} dias.
        </p>
      </div>

      {feitos.length > 0 ? (
        <ul className="mt-3 space-y-2" aria-label="Marcados agora">
          {feitos.map((f) => (
            <li key={f.chave} className="glass rounded-[14px] px-4 py-2.5 text-xs text-muted">
              <Check size={13} className="mr-1 inline align-[-2px] text-ink" aria-hidden="true" />
              <span className="font-semibold text-ink">{f.cliente ?? "Cliente"}</span>: {f.texto}.
            </li>
          ))}
        </ul>
      ) : null}

      {abertos.length === 0 ? (
        <div className="glass mt-3 rounded-[16px] p-4 text-sm text-muted">
          <p>
            <span className="font-semibold text-ink">Nada esperando resultado.</span> Quando você chamar alguém pela lista do dia, o cliente aparece
            aqui.
          </p>
          <LinkRapido href="?aba=lista" scroll={false} className={`${claro} mt-3`}>
            Abrir a lista do dia
          </LinkRapido>
        </div>
      ) : (
        <ul className="mt-3 grid grid-cols-1 gap-3 lg:grid-cols-2">
          {abertos.map((c) => (
            <CartaoDoChamado key={c.chave} c={c} agora={agora} ocupado={emCurso !== null} carregando={emCurso === c.chave} erro={erro?.chave === c.chave ? erro.texto : null} aoRegistrar={aoRegistrar} aoSoltar={aoSoltar} />
          ))}
        </ul>
      )}
    </section>
  );
}

function CartaoDoChamado({
  c, agora, ocupado, carregando, erro, aoRegistrar, aoSoltar,
}: {
  c: Chamado;
  agora: number;
  ocupado: boolean;
  carregando: boolean;
  erro: string | null;
  aoRegistrar: (c: Chamado, o: OpcaoDeResultado) => void;
  aoSoltar: (c: Chamado) => void;
}) {
  const [maisOpcoes, setMaisOpcoes] = useState(false);
  const [confirmar, setConfirmar] = useState<string | null>(null);
  const i = c.item;
  const { seguraAte, segura } = situacaoDoChamado(c, agora);
  const telefone = i?.telefone ?? (/^55\d{10,11}$/.test(c.chave) ? c.chave : null);
  const link = linkDoWhatsapp(telefone, i?.frase ?? "");
  const abreFicha = /^[pvl]/.test(c.ref);
  const nome = i?.cliente ?? "Cliente sem nome";

  const doisToques = (o: OpcaoDeResultado) => {
    if (confirmar !== o.chave) return setConfirmar(o.chave);
    setConfirmar(null);
    aoRegistrar(c, o);
  };

  return (
    <li className="glass flex min-w-0 flex-col rounded-[16px] p-4">
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5">
        {i?.titulo ? <span className="painel-selo rounded-full px-2 py-0.5 text-[0.68rem] font-bold">{i.titulo}</span> : <span />}
        <span className={`text-[0.7rem] font-semibold ${segura ? "text-muted" : "text-[#8a5a00]"}`}>
          {segura ? `Com você até ${quando(seguraAte, agora)}` : "Já liberado para o time"}
        </span>
      </div>

      <p className="mt-2.5 min-w-0">
        {abreFicha ? (
          <LinkRapido href={`/admin/clientes/${c.ref}`} className="break-words text-base font-semibold text-ink underline decoration-ink/20 underline-offset-4 hover:decoration-[var(--setor)]">
            {nome}
          </LinkRapido>
        ) : (
          <span className="break-words text-base font-semibold text-ink">{nome}</span>
        )}
      </p>
      <p className="mt-1 text-xs text-muted">
        Você chamou {quando(c.primeiraEm, agora)}
        {c.em !== c.primeiraEm ? `, e abriu de novo ${quando(c.em, agora)}` : ""}.
      </p>
      {i?.motivo ? <p className="mt-2 text-sm leading-snug text-ink/80">{i.motivo}</p> : null}

      <div className="mt-auto pt-3.5">
        {link ? (
          <a href={link} target="_blank" rel="noreferrer" className={`${claro} w-full sm:w-auto`}>
            <MessageCircle size={15} aria-hidden="true" /> Abrir a conversa de novo
          </a>
        ) : null}

        {i ? (
          <>
            <p className="mt-3 text-[0.68rem] font-bold uppercase tracking-wide text-muted">Como foi</p>
            <div className="mt-1.5 grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
              {OPCOES_DE_RESULTADO.map((o) => {
                const Icone = ICONE[o.chave];
                return (
                  <button key={o.chave} type="button" disabled={ocupado} onClick={() => aoRegistrar(c, o)} className={claro}>
                    {carregando ? <Loader2 size={13} className="animate-spin" aria-hidden="true" /> : <Icone size={14} aria-hidden="true" />} {o.nome}
                  </button>
                );
              })}
            </div>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <button type="button" onClick={() => setMaisOpcoes((v) => !v)} aria-expanded={maisOpcoes} className={`${botao} px-3 text-muted hover:text-ink`}>
                Mais <ChevronDown size={13} className={maisOpcoes ? "rotate-180" : ""} aria-hidden="true" />
              </button>
              <button type="button" disabled={ocupado} onClick={() => aoSoltar(c)} className={`${botao} px-3 text-muted hover:text-ink`}>
                <Undo2 size={13} aria-hidden="true" /> Não chamei: devolver ao time
              </button>
            </div>
            {maisOpcoes ? (
              <div className="mt-2 flex flex-wrap gap-2">
                {MAIS_OPCOES.map((o) => {
                  const Icone = ICONE[o.chave];
                  return (
                    <button key={o.chave} type="button" disabled={ocupado} onClick={() => doisToques(o)} className={`${claro} flex-1 sm:flex-none ${confirmar === o.chave ? "border-[#b01919] text-[#b01919]" : ""}`}>
                      <Icone size={14} aria-hidden="true" /> {confirmar === o.chave ? `Confirmar: ${o.nome.toLowerCase()}` : o.nome}
                    </button>
                  );
                })}
                <p className="basis-full text-xs text-muted">O cliente sai de todas as listas, as de data também. Dá para desfazer hoje, na lista do dia.</p>
              </div>
            ) : null}
          </>
        ) : (
          // Chamado de antes do cartão 139: não guardou o motivo, então o resultado se marca na lista ou na ficha.
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <p className="basis-full text-xs text-muted">Chamado de antes desta aba existir, sem o motivo guardado. Devolva para a lista do dia e marque como foi por lá.</p>
            <button type="button" disabled={ocupado} onClick={() => aoSoltar(c)} className={claro}>
              <Undo2 size={13} aria-hidden="true" /> Devolver para a lista
            </button>
          </div>
        )}
        {erro ? <p className="mt-2 text-xs font-semibold text-[#b01919]">{erro}</p> : null}
      </div>
    </li>
  );
}
