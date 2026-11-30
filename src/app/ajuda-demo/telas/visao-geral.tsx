import { andamentoDaMeta } from "@/lib/painel/meta";
import { contaDoMes } from "@/lib/custos/conta";
import type { Sinal } from "@/lib/painel/sinais";
import type { ResumoDeVendas } from "@/lib/vendas/dados";
import type { Area } from "@/lib/auth/acessos";
import { MetaDoMes } from "@/app/admin/(painel)/MetaDoMes";
import { Salas, type NumerosDasSalas } from "@/app/admin/(painel)/Salas";
import { ResultadoDoMes, type Resultado } from "@/app/admin/(painel)/ResultadoDoMes";
import { PainelGeral, type DadosDeVendas } from "@/app/admin/(painel)/PainelGeral";
import { ChatParaMim } from "@/app/admin/(painel)/ChatParaMim";
import { ContaPendente } from "@/app/admin/(painel)/ContaPendente";
import { ResumoDaManha } from "@/app/admin/(painel)/ResumoDaManha";
import type { ResumoDaManha as Resumo } from "@/lib/painel/resumo-da-manha";
import { contaPendente } from "@/lib/painel/conta-pendente";
import type { Demo } from "../tipos";

const HOJE = "2026-11-19";
const AGORA = Date.parse("2026-11-19T15:00:00Z");

/** Trinta dias de vendas inventadas, valores redondos. */
const dia = (i: number) => new Date(Date.UTC(2026, 9, 21 + i, 12)).toISOString().slice(0, 10);
const VALORES = [2000, 3000, 2500, 4000, 1500, 3000, 2000, 3500, 2500, 3000, 2000, 4500, 3000, 2500, 2000, 3000, 3500, 2500, 4000, 3000, 2000, 2500, 3000, 3500, 2000, 3000, 4000, 2500, 3000, 3500];
const resumo = (fator: number): ResumoDeVendas => {
  const total = VALORES.reduce((s, v) => s + v, 0) * fator;
  return {
    totais: { pagos: Math.round(total / 1500), valor_pago: total, aguardando: 12, valor_aguardando: 18000, cancelados: 20, valor_cancelado: 30000, frete: 0, desconto: 0, clientes: 40, com_itens: 40 },
    por_dia: VALORES.map((v, i) => ({ dia: dia(i), pagos: Math.round((v * fator) / 1500), valor_pago: v * fator, aguardando: 0, valor_aguardando: 0, cancelados: 0, valor_cancelado: 0 })),
    por_hora: [],
    por_origem: [
      { origem: "google", pagos: 20, valor: total * 0.4, criados: 30 },
      { origem: "instagram", pagos: 15, valor: total * 0.35, criados: 25 },
      { origem: "", pagos: 10, valor: total * 0.25, criados: 15 },
    ],
    por_pagamento: [],
    produtos: [],
    pedidos: [],
  };
};

const vendas: DadosDeVendas = { atual: resumo(1), anterior: resumo(0.8), dias: 30, de: dia(0), ate: HOJE };

const sinais: Sinal[] = [
  { chave: "meta", gravidade: "atencao", peso: 20000, titulo: "A meta do mês está atrás do ritmo", texto: "No ritmo de agora o mês fecha abaixo da meta. Falta vender um pouco mais por dia.", link: { href: "/admin/vendas", rotulo: "Abrir as vendas" } },
  { chave: "cancelamento", gravidade: "problema", peso: 30000, titulo: "Muitos pedidos não viraram venda", texto: "Dois em cada cinco pedidos criados foram cancelados. A maioria travou no pagamento.", link: { href: "/admin/gargalos", rotulo: "Ver os gargalos" } },
  { chave: "recuperar", gravidade: "oportunidade", peso: 15000, titulo: "10 clientes para chamar na fila de recuperação", texto: "São pessoas que criaram pedido nos últimos 14 dias, não pagaram e ninguém chamou.", link: { href: "/admin/recuperacao", rotulo: "Abrir a fila" } },
];

const salasDaDiretoria: NumerosDasSalas = {
  vendas: { valor: "R$ 70.000", apoio: "em novembro, com 45 pedidos pagos na loja" },
  trafego: { valor: "R$ 15.000", apoio: "em anúncio nos últimos 30 dias" },
  fabrica: { valor: "12", apoio: "pedidos a produzir" },
  conteudo: { valor: "30", apoio: "conteúdos, 20 publicados" },
};

const andamento = andamentoDaMeta(120000, 70000, HOJE);
const resultado: Resultado = {
  hoje: HOJE, diasNoMes: 30, loja: 70000, porFora: 10000, pedidosPagos: 45,
  conta: contaDoMes({
    despesas: [
      { tipo: "mensal", categoria: "pessoas", valor: 30000, ativo: true },
      { tipo: "mensal", categoria: "plataformas", valor: 5000, ativo: true },
      { tipo: "mensal", categoria: "impostos_e_taxas", nome: "Taxas de cartão", valor: 8000, ativo: true },
      { tipo: "por_pedido", categoria: "embalagem", valor: 20, ativo: true },
    ],
    hoje: HOJE, diasNoMes: 30, pedidosPagos: 45, anuncioReal: { gasto: 15000, dias: 18 },
    taxaMedida: { fracao: 0.025, vendidoNaLoja: 70000 },
    pecas: { fracao: 0.3, vendido: 80000 },
  }),
  estimativas: 2, itens: 4,
};

/** O que falta para fechar a conta, com números redondos inventados. */
const pendencias = contaPendente({
  despesas: [
    { nome: "Impostos", categoria: "impostos_e_taxas", valor: 6000, confirmado: false, tipo: "mensal" },
    { nome: "Tray, a plataforma do site", categoria: "plataformas", valor: 1500, confirmado: true, tipo: "mensal" },
    { nome: "Kommo", categoria: "plataformas", valor: 1000, confirmado: true, tipo: "mensal" },
    { nome: "Google Workspace", categoria: "plataformas", valor: 300, confirmado: true, tipo: "mensal" },
    { nome: "Consultoria", categoria: "servicos", valor: 2000, confirmado: false, tipo: "mensal" },
  ],
  parametros: { margemMinima: 0.15, margemIdeal: 0.25, anuncioMeta: 0.15, brindeGratis: null, antecipacaoAoMes: null, fracaoAntecipada: null, prazoMeses: null },
  periodo: { pedidos: 200, faturamento: 80000, receitaSemCusto: 9000, pedidosComPecaSemCusto: 20, motivos: [{ motivo: "Semijoia", receita: 6000, itens: 12 }, { motivo: "Sem largura no nome", receita: 3000, itens: 4 }], brindes: { itens: 150, pedidos: 150 }, taxaMedida: null },
  temMetaDoMes: true,
});

const AREAS_DIRETORIA: Area[] = ["time", "consulta", "lancar_venda", "vendas", "suporte", "recuperacao", "trafego", "catalogo", "loja", "campanhas", "fabrica", "metricas", "anuncios", "margem", "custos", "conteudo", "site", "redes"];
const AREAS_TODOS: Area[] = ["time", "consulta", "lancar_venda", "trafego"];

/** Cartão 110: o resumo da manhã de um sábado com cartão recusado acima do normal. */
const resumoDaManha: Resumo = {
  dia: "2026-11-28",
  frases: [
    { texto: "Ontem (sábado) a loja vendeu R$ 2.200 em 7 pedidos pagos, perto do normal de sábado (R$ 2.000, a mediana das últimas 8 semanas).", link: { href: "/admin/vendas?periodo=ontem", rotulo: "Ver as vendas de ontem" }, tom: "neutro" },
    { texto: "7 de 8 pedidos no cartão não foram pagos ontem (88%), contra 40% no normal.", link: { href: "/admin/recuperacao", rotulo: "Abrir a recuperação" }, tom: "ruim" },
    { texto: "Decisão do dia: chamar 5 clientes que travaram no cartão ontem (R$ 6.200), oferecendo o Pix ou o link de pagamento.", link: { href: "/admin/recuperacao", rotulo: "Abrir a recuperação" }, tom: "atencao" },
  ],
};

const demo: Demo = {
  caminho: "/admin",
  desenho: (nivel) => {
    const diretoria = nivel === "gm";
    return (
      <div data-painel-largo>
        <header>
          <p className="eyebrow">Visão geral</p>
          <h1 className="font-display mt-2 text-4xl text-ink">Olá, {diretoria ? "Diretoria" : "Equipe"}</h1>
          <p className="mt-3 text-muted">Seu acesso é de {diretoria ? "GM" : "Tráfego"}. Aqui fica o que pede atenção hoje.</p>
        </header>
        {diretoria ? <ResumoDaManha r={resumoDaManha} /> : null}
        {diretoria ? (
          <MetaDoMes andamento={andamento} hoje={HOJE} porFora={10000} acao={async () => { "use server"; }} />
        ) : null}
        {diretoria ? <ContaPendente itens={pendencias} /> : null}
        <Salas areas={diretoria ? AREAS_DIRETORIA : AREAS_TODOS} numeros={diretoria ? salasDaDiretoria : { time: { valor: "2", apoio: "mensagens esperando você no chat" } }} />
        <ChatParaMim resumo={{ novas: 2, pedidos: 0, pedidosDoSetor: 0, desde: null }} agora={AGORA} />
        {diretoria ? <ResultadoDoMes r={resultado} /> : null}
        <PainelGeral vendas={diretoria ? vendas : null} sinais={sinais} />
      </div>
    );
  },
};
export default demo;
