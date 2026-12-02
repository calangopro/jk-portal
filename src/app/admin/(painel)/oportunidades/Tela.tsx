import Link from "next/link";
import { CalendarClock, CalendarDays, TriangleAlert } from "lucide-react";
import type { ListaDeOportunidades as Dados } from "@/lib/clientes/dados";
import { CARENCIA_DA_GRAVACAO, DIAS_DEPOIS, JANELAS, MESES_DO_NAMORO } from "@/lib/clientes/oportunidades";
import { ESPERA, JANELAS as JANELAS_DA_LISTA, POR_DIA, PRAZO_DO_CHAMADO_DIAS, TETO_POR_FONTE, type Chamado } from "@/lib/clientes/prospeccao";
import type { DadosDaListaDoDia } from "@/lib/clientes/prospeccao-dados";
import { Cartao } from "../Pecas";
import type { Marcar } from "../clientes/CartaoDaOportunidade";
import { ListaDeOportunidades } from "./ListaDeOportunidades";
import type { PedidoDoSite } from "@/lib/pedidos/do-site";
import { ListaDoDia, type Desfazer, type MarcarPedido, type Registrar, type Reservar } from "./ListaDoDia";
import { Chamados, type Soltar } from "./Chamados";

/**
 * As oportunidades de venda, só o desenho. A leitura fica em `page.tsx`, para
 * a tela poder ser vista sem sessão durante o desenvolvimento.
 *
 * Três abas: a LISTA DO DIA do time (cartões 106 e 121), CHAMEI, com quem
 * a pessoa chamou e ainda não disse como foi (cartão 139), e a lista POR
 * DATA, a de antes. Embaixo de cada uma, por extenso, de onde a lista sai e quais
 * prazos são premissa nossa e não regra da JK.
 */
type Props = (
  | { aba: "datas"; dados: Dados | null; dias: number; marcar: Marcar }
  | { aba: "chamei"; chamados: Chamado[] | null; registrar: Registrar; soltar: Soltar }
  | {
      aba: "lista";
      lista: DadosDaListaDoDia | null;
      mais: number;
      registrar: Registrar;
      desfazer: Desfazer;
      reservar?: Reservar;
      compras?: PedidoDoSite[];
      marcarPedido?: MarcarPedido;
    }
) & {
  /** Quantos chamados da pessoa esperam o resultado (o número da aba Chamei). */
  chamei?: number;
};

export function TelaDeOportunidades(props: Props) {
  return (
    <div data-painel-largo>
      <header>
        <p className="eyebrow">Vendas</p>
        <h1 className="font-display mt-2 text-3xl text-ink sm:text-4xl">Oportunidades</h1>
        <p className="mt-2 max-w-3xl text-sm text-muted sm:text-base">
          Quem vale chamar hoje, e por quê. A lista do dia junta as datas dos clientes com quem já comprou ou deixou o contato e
          ninguém chamou. O painel só abre a conversa no WhatsApp. Quem escreve é você.
        </p>
      </header>

      <nav aria-label="Abas das oportunidades" className="mt-5 flex w-fit gap-1 rounded-full border border-border bg-surface/60 p-1">
        {[
          { aba: "lista", nome: "Lista do dia", href: "?aba=lista" },
          { aba: "chamei", nome: "Chamei", href: "?aba=chamei", conta: props.chamei },
          { aba: "datas", nome: "Por data", href: "?aba=datas" },
        ].map((a) => (
          <Link
            key={a.aba}
            href={a.href}
            scroll={false}
            aria-current={props.aba === a.aba ? "page" : undefined}
            className={"whitespace-nowrap rounded-full px-4 py-2 text-xs font-semibold " + (props.aba === a.aba ? "painel-aba-ativa" : "text-muted hover:text-ink")}
          >
            {a.nome}
            {a.conta ? (
              <span className="numeros ml-1.5 inline-flex min-w-5 items-center justify-center rounded-full bg-[var(--setor)] px-1.5 py-0.5 text-[0.65rem] font-bold text-white">
                {a.conta}
                <span className="sr-only"> esperando dizer como foi</span>
              </span>
            ) : null}
          </Link>
        ))}
      </nav>

      {props.aba === "lista" ? (
        <AbaDaLista {...props} />
      ) : props.aba === "chamei" ? (
        <Chamados chamados={props.chamados} registrar={props.registrar} soltar={props.soltar} />
      ) : (
        <AbaPorData {...props} />
      )}
    </div>
  );
}

function AbaDaLista({ lista, mais, registrar, desfazer, reservar, compras, marcarPedido }: Extract<Props, { aba: "lista" }>) {
  return (
    <>
      {lista === null ? (
        <p className="glass mt-5 rounded-[18px] p-5 text-sm text-muted">
          <span className="font-semibold text-ink">Não deu para montar a lista agora.</span> Recarregue a página em alguns segundos.
        </p>
      ) : (
        <ListaDoDia dados={lista} mais={mais} registrar={registrar} desfazer={desfazer} reservar={reservar} compras={compras} marcarPedido={marcarPedido} />
      )}

      <section className="mt-9 max-w-3xl text-[0.72rem] leading-relaxed text-muted" aria-label="Como a lista do dia é feita">
        <p>
          <span className="font-semibold text-ink">Como a lista do dia é feita.</span> É conta, refeita a cada visita. Entram, nesta
          ordem: as datas dos clientes da semana (aniversário, casamento chegando, um ano da compra); quem deixou o contato no
          pop-up, na bio ou no grupo nos últimos {JANELAS_DA_LISTA.contato_ate} dias e não comprou, em três toques (no dia{" "}
          {JANELAS_DA_LISTA.contato_de}, no dia {JANELAS_DA_LISTA.toque_2} e no dia {JANELAS_DA_LISTA.toque_3}, cada um com o seu texto, e
          com o que a pessoa olhou na loja quando o painel sabe);
          quem comprou aliança de namoro há {Math.round(JANELAS_DA_LISTA.escada_de / 30)} a {Math.round(JANELAS_DA_LISTA.escada_ate / 30)} meses e não
          comprou de noivado nem de casamento; as conversas do e-commerce na Kommo que fecharam sem retorno; e quem comprou em prata
          há {Math.round(JANELAS_DA_LISTA.prata_de / 30)} a {Math.round(JANELAS_DA_LISTA.prata_ate / 30)} meses e nunca em ouro. Cada cliente entra uma vez
          só, e a lista é a MESMA para todos os vendedores: qualquer um atende qualquer cliente. Quem toca em “Chamar no WhatsApp”
          fica com o cliente até dizer como foi, no máximo {PRAZO_DO_CHAMADO_DIAS} dias, e ele sai da lista dos outros enquanto isso.
          O cliente chamado vai para a aba Chamei de quem chamou, para marcar o resultado depois. A venda é de quem vendeu (a
          última assistência antes da compra), nunca de quem só chamou.
        </p>
        <p className="mt-2">
          São {POR_DIA} nomes por dia para cada vendedor ativo, somados numa lista só, no máximo {TETO_POR_FONTE} da mesma base por
          vendedor, e o que o time fez hoje conta. Depois
          de “Falei” o cliente volta em {ESPERA.falei} dias; depois de “Vendeu”, em {ESPERA.vendeu}; sem resposta, em{" "}
          {ESPERA.sem_resposta} dias, e depois de {ESPERA.sem_resposta_seguidas} sem resposta seguidas, em {ESPERA.sem_resposta_longa}.
          “Sem interesse” conta como “Falei”, anotado. “Não quer contato” e “Número errado” tiram o cliente de todas as listas, as de data também. Esses números são ponto de
          partida nosso, não regra da JK: dá para trocar.
        </p>
      </section>
    </>
  );
}

function AbaPorData({ dados, dias, marcar }: Extract<Props, { aba: "datas" }>) {
  const lista = dados?.lista ?? [];
  const atrasadas = lista.filter((o) => o.emDias < 0).length;
  const daSemana = lista.filter((o) => o.emDias >= 0 && o.emDias <= 7).length;
  const sugeridas = lista.filter((o) => o.origem === "gravacao").length;

  return (
    <>
      <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-muted">O que vence nos próximos {dias} dias.</p>
        <nav aria-label="Janela de dias" className="flex gap-1 rounded-full border border-border bg-surface/60 p-1">
          {JANELAS.map((d) => (
            <Link
              key={d}
              href={`?aba=datas&dias=${d}`}
              scroll={false}
              aria-current={d === dias ? "page" : undefined}
              className={"whitespace-nowrap rounded-full px-3.5 py-1.5 text-xs font-semibold " + (d === dias ? "painel-aba-ativa" : "text-muted hover:text-ink")}
            >
              {d} dias
            </Link>
          ))}
        </nav>
      </div>

      {dados === null ? (
        <p className="glass mt-5 rounded-[18px] p-5 text-sm text-muted">
          <span className="font-semibold text-ink">Não deu para ler as oportunidades agora.</span> Recarregue a página em alguns segundos.
        </p>
      ) : (
        <>
          <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
            <Cartao Icone={CalendarClock} rotulo="Nesta semana" apoio="vencem de hoje a sete dias">
              <span className="numeros">{daSemana}</span>
            </Cartao>
            <Cartao Icone={CalendarDays} rotulo={`Em ${dias} dias`} apoio={sugeridas > 0 ? `${sugeridas} com data sugerida pela gravação` : "todas com data da ficha ou da compra"}>
              <span className="numeros">{lista.length - atrasadas}</span>
            </Cartao>
            {/* No celular os cartões andam de dois em dois: o terceiro ocupa a linha inteira, para não sobrar um buraco. */}
            <div className="col-span-2 grid sm:col-span-1">
              <Cartao
                Icone={TriangleAlert}
                rotulo="Passaram da data"
                tom={atrasadas > 0 ? "atencao" : "neutro"}
                aviso="Ninguém marcou ainda"
                apoio="continuam na lista por alguns dias"
              >
                <span className="numeros">{atrasadas}</span>
              </Cartao>
            </div>
          </div>

          {/* A lista fica montada mesmo vazia: é ela que guarda o "Desfazer" do que foi marcado agora. */}
          <ListaDeOportunidades lista={lista} eu={dados.eu} dias={dias} marcar={marcar} />
        </>
      )}

      <section className="mt-9 max-w-3xl text-[0.72rem] leading-relaxed text-muted" aria-label="Como a lista é feita">
        <p>
          <span className="font-semibold text-ink">Como a lista é feita.</span> É conta, refeita a cada visita, em cima da ficha
          de cada cliente e das compras pagas. Aniversário e data do casal saem da ficha. Data com o selo “Sugerida pela
          gravação” foi lida do texto gravado na aliança e ninguém confirmou: ela só vale a partir de {CARENCIA_DA_GRAVACAO} dias
          depois da compra, e vira dado quando alguém confirma na ficha. “Namoro sem noivado” aparece {MESES_DO_NAMORO} meses
          depois da compra da aliança de namoro, para quem não comprou de noivado nem de casamento.
        </p>
        <p className="mt-2">
          Marcada como “Já falei” ou “Não vale”, a oportunidade some; a do ano seguinte volta. Sem marca, o aniversário fica
          mais {DIAS_DEPOIS.aniversario_cliente} dias depois da data e os marcos de compra, mais {DIAS_DEPOIS.um_ano_da_compra}. Esses
          prazos são ponto de partida nosso, não regra da JK: dá para trocar.
        </p>
      </section>
    </>
  );
}
