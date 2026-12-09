import { CircleDollarSign, Eye, Rocket, UserPlus } from "lucide-react";
import { SeloDaRede } from "@/components/redes/Selo";
import { COR_DO_TOM, type Tom } from "@/lib/painel/tons";
import { CUSTO_ACIMA, DIAS_PARA_JULGAR, dinheiro, type ResumoDosTurbinados, type Turbinado } from "@/lib/redes/turbinados";
import { compacto } from "@/lib/redes/resumo";
import { Capa } from "../conteudos/Capa";
import { Cartao, Linhazinha, SeloDeTom } from "../../Pecas";

/**
 * Turbinados, só o desenho (cartão 144). A conta mora em
 * `lib/redes/turbinados.ts`; a leitura, em `turbinados-dados.ts`.
 *
 * O painel não cria, não edita e não pausa turbinado: isso é no Business
 * Suite. A tela diz o quanto do teto do mês já foi, quanto cada visita ao
 * perfil custa e qual turbinado está caro, com o porquê.
 */

const dataCurta = (dia: string) => {
  const [, m, d] = dia.split("-");
  return `${d}/${m}`;
};

function tomDoTeto(gasto: number, projecao: number | null, teto: number): { tom: Tom; aviso: string } {
  if (gasto > teto) return { tom: "ruim", aviso: "Passou do teto" };
  if (projecao !== null && projecao > teto) return { tom: "atencao", aviso: "No ritmo, passa do teto" };
  return { tom: "bom", aviso: "Dentro do teto" };
}

function Situacao({ t }: { t: Turbinado }) {
  if (t.ativo === false) return <SeloDeTom tom="neutro">Parado</SeloDeTom>;
  if (t.sugestao === "pausar") return <SeloDeTom tom="ruim">Pausar?</SeloDeTom>;
  if (t.dias < DIAS_PARA_JULGAR) return <SeloDeTom tom="neutro">Aprendendo ({t.dias} de {DIAS_PARA_JULGAR} dias)</SeloDeTom>;
  return <SeloDeTom tom="bom">No ar</SeloDeTom>;
}

function CartaoDoTurbinado({ t, media }: { t: Turbinado; media: number | null }) {
  const legenda = (t.post?.legenda ?? t.texto).trim();
  const tomDoCusto: Tom = t.custoPorVisita === null || media === null || t.dias < DIAS_PARA_JULGAR ? "neutro" : t.custoPorVisita > media * CUSTO_ACIMA ? "ruim" : t.custoPorVisita < media * 0.8 ? "bom" : "neutro";
  return (
    <li className="glass flex min-w-0 gap-3 rounded-[18px] p-3.5 sm:p-4">
      <div className="relative aspect-[4/5] w-16 shrink-0 self-start overflow-hidden rounded-[12px] bg-ink/[0.06] sm:w-28">
        <Capa src={t.post?.miniatura_url ?? null} rede={t.rede} />
        <span className="absolute right-1.5 top-1.5 rounded-full bg-white/95 p-0.5 shadow-sm">
          <SeloDaRede id={t.rede} tamanho={16} />
        </span>
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <Situacao t={t} />
          <span className="text-[0.7rem] text-muted">
            desde {dataCurta(t.inicio)} · {t.dias} {t.dias === 1 ? "dia" : "dias"}
          </span>
        </div>
        <p className="mt-1.5 line-clamp-2 break-words text-sm font-semibold leading-snug text-ink [overflow-wrap:anywhere]">{legenda}</p>
        {t.post?.link ? (
          <a href={t.post.link} target="_blank" rel="noopener noreferrer" className="mt-0.5 inline-block text-xs font-semibold text-ink underline underline-offset-2">
            Abrir o post
          </a>
        ) : (
          <p className="mt-0.5 text-[0.7rem] text-muted">O post não foi achado entre as publicações lidas.</p>
        )}

        <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2 sm:grid-cols-4">
          <div className="min-w-0">
            <dt className="text-[0.65rem] text-muted">Gasto, com imposto</dt>
            <dd className="numeros font-display text-lg text-ink">{dinheiro(t.gastoComImposto)}</dd>
          </div>
          <div className="min-w-0">
            <dt className="text-[0.65rem] text-muted">Visitas ao perfil</dt>
            <dd className="numeros font-display text-lg text-ink">{t.visitas.toLocaleString("pt-BR")}</dd>
          </div>
          <div className="min-w-0">
            <dt className="text-[0.65rem] text-muted">Custo por visita</dt>
            <dd className="numeros font-display text-lg" style={{ color: tomDoCusto === "neutro" ? undefined : COR_DO_TOM[tomDoCusto].texto }}>
              {t.custoPorVisita === null ? "sem visita" : dinheiro(t.custoPorVisita)}
            </dd>
          </div>
          <div className="min-w-0">
            <dt className="text-[0.65rem] text-muted">Vezes que apareceu</dt>
            <dd className="numeros font-display text-lg text-ink">{compacto(t.impressoes)}</dd>
          </div>
        </dl>
        {t.motivo ? (
          <p className="mt-2 text-xs font-semibold leading-snug" style={{ color: COR_DO_TOM.ruim.texto }}>
            {t.motivo} Se concordar, pause no Business Suite, em Anúncios.
          </p>
        ) : null}
        {t.porDia.length > 1 ? <Linhazinha valores={t.porDia} /> : null}
      </div>
    </li>
  );
}

export function TelaTurbinados({ dados }: { dados: ResumoDosTurbinados | null }) {
  return (
    <div data-painel-largo>
      <header className="min-w-0">
        <p className="eyebrow">Social Media</p>
        <h1 className="font-display mt-2 text-3xl text-ink sm:text-4xl">Turbinados</h1>
        <p className="mt-2 max-w-2xl text-sm text-muted sm:text-base">
          Os posts turbinados pelo Business Suite para trazer seguidor: quanto cada um gastou, quantas visitas ao perfil trouxe e quanto custou cada visita. Criar, mudar e pausar continua sendo no Business Suite.
        </p>
      </header>

      {dados === null ? (
        <p className="glass mt-6 rounded-[18px] p-5 text-sm text-muted">
          <span className="font-semibold text-ink">Não deu para ler os turbinados agora.</span> Recarregue a página em alguns segundos.
        </p>
      ) : dados.turbinados.length === 0 ? (
        <div className="glass mt-6 rounded-[20px] px-5 py-10 text-center sm:py-14">
          <p className="font-display text-xl text-ink">Nenhum post turbinado nos últimos dois meses.</p>
          <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-muted">Turbine um post pelo Business Suite. Ele aparece aqui na próxima leitura dos anúncios, que roda de hora em hora.</p>
        </div>
      ) : (
        <Conteudo dados={dados} />
      )}
    </div>
  );
}

function Conteudo({ dados }: { dados: ResumoDosTurbinados }) {
  const { mes, seguidores, turbinados, custoMedioPorVisita } = dados;
  const teto = tomDoTeto(mes.gastoComImposto, mes.projecao, mes.teto);
  const visitas = turbinados.reduce((s, t) => s + t.visitas, 0);
  const ativos = turbinados.filter((t) => t.ativo !== false).length;
  const tomSeguidores: Tom =
    seguidores.antesPorDia === null || seguidores.desdePorDia === null ? "neutro" : seguidores.desdePorDia > seguidores.antesPorDia ? "bom" : seguidores.desdePorDia < seguidores.antesPorDia ? "atencao" : "neutro";
  const nomeDoMes = new Date(`${mes.mes}-15T12:00:00Z`).toLocaleDateString("pt-BR", { month: "long", timeZone: "UTC" });
  return (
    <>
      <div className="mt-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Cartao
          Icone={CircleDollarSign}
          rotulo={`Gasto em ${nomeDoMes}`}
          tom={teto.tom}
          aviso={teto.aviso}
          apoio={
            <>
              de {dinheiro(mes.teto)} no mês
              {mes.projecao !== null ? `. No ritmo, fecha em ${dinheiro(mes.projecao)}` : ""}
            </>
          }
        >
          {dinheiro(mes.gastoComImposto)}
        </Cartao>
        <Cartao Icone={Rocket} rotulo="Turbinados no ar" apoio={`${turbinados.length} no total, nos últimos dois meses`}>
          {ativos.toLocaleString("pt-BR")}
        </Cartao>
        <Cartao Icone={Eye} rotulo="Visitas ao perfil" apoio={custoMedioPorVisita !== null ? `${dinheiro(custoMedioPorVisita)} cada uma, em média` : "ainda sem visita"}>
          {visitas.toLocaleString("pt-BR")}
        </Cartao>
        <Cartao
          Icone={UserPlus}
          rotulo="Seguidores por dia"
          tom={tomSeguidores}
          aviso={tomSeguidores === "bom" ? "Mais que antes" : tomSeguidores === "atencao" ? "Menos que antes" : undefined}
          apoio={
            seguidores.antesPorDia !== null
              ? `${seguidores.antesPorDia.toLocaleString("pt-BR")} por dia na semana antes${seguidores.ganhoDesde !== null ? `; ${seguidores.ganhoDesde.toLocaleString("pt-BR")} novos desde ${dataCurta(seguidores.desde ?? "")}` : ""}`
              : "sem a semana antes para comparar"
          }
        >
          {seguidores.desdePorDia !== null ? seguidores.desdePorDia.toLocaleString("pt-BR") : seguidores.ganhoDesde !== null ? "ainda cedo" : "sem leitura"}
        </Cartao>
      </div>

      <ol className="mt-6 grid grid-cols-1 gap-3 xl:grid-cols-2">
        {turbinados.map((t) => (
          <CartaoDoTurbinado key={t.id} t={t} media={custoMedioPorVisita} />
        ))}
      </ol>

      <div className="mt-6 max-w-3xl space-y-1.5 text-[0.7rem] leading-relaxed text-muted">
        <p>
          O gasto já leva o imposto da fatura do Meta (ISS e PIS/COFINS). O teto de {dinheiro(mes.teto)} por mês com imposto é a decisão de 09/12/2026, e o ritmo do mês é a média dos últimos três dias fechados. Os números vêm da leitura dos anúncios, de hora em hora.
        </p>
        <p>
          Premissas para o "Pausar?": o turbinado precisa de {DIAS_PARA_JULGAR} dias no ar, e fica caro quando cada visita custa {CUSTO_ACIMA.toLocaleString("pt-BR")} vez a média dos outros, ou mais. É só sugestão: o painel não pausa nada.
        </p>
        <p>
          Seguidores por dia compara o ganho desde o primeiro turbinado com a semana antes. Mostra se a conta cresceu mais, não prova que foi o turbinado: post novo, campanha e época do ano também contam.
        </p>
      </div>
    </>
  );
}
