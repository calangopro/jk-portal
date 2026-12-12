/**
 * Confere a leitura das exportações de pedidos da Tray. Roda sem banco:
 *   node --experimental-strip-types scripts/teste-pedidos-tray.mts
 *
 * Os arquivos são montados aqui mesmo, em Windows-1252 como a Tray entrega,
 * com os casos chatos: acento no cabeçalho, ponto de milhar, campo entre aspas
 * com ponto e vírgula e quebra de linha, data zerada, linha repetida e linha
 * sem número. Os nomes e contatos são inventados.
 */
import { SKILLS_DA_JK, comandoDeInstalar, descricaoDoSkillMd, lerFiltro, nomeValido, scriptDeErro, scriptDeInstalar } from "../src/lib/skills/instalar.ts";
import {
  ArquivoDaTrayInvalido,
  INFO_MAXIMA,
  lerCsv,
  lerPedidos,
  lerProdutosVendidos,
  resumirPorDia,
  situacaoDoStatus,
} from "../src/lib/vendas/tray-csv.ts";
import { appmaxDoPedido, lerLiquido, taxaMedida } from "../src/lib/appmax/liquido.ts";
import { mediaDasCascatas, montarCascata } from "../src/lib/vendas/cascata.ts";
import { calcularCpaDaMeta, calcularCpaIdeal, calcularMedias, type DespesaParaMedia } from "../src/lib/custos/medias.ts";
import { parametrosComMedias } from "../src/lib/margem/calculo.ts";
import { SO_DA_CHEGADA, agruparPorCanal, canalDaOrigem, nomeLimpo } from "../src/lib/vendas/origem.ts";
import { RESPOSTAS, bateComAUtm, cruzarRespostas, lerResposta, lerRespostasDoBanco } from "../src/lib/origem/respostas.ts";
import { contraOAnoPassado, diasEntre, hojeEmSaoPaulo, intervaloComparado, intervaloDoPeriodo, lerContra, lerPeriodo, rotuloDoPeriodo, somarDias, umAnoAntes } from "../src/lib/vendas/periodo.ts";
import {
  atalhosDeOrcamento, conferirAcao, conferirOrcamento, descreverMudanca, lerEstadoDoGoogle, lerEstadoDoMeta, linhasDoGoogle, pegou, sugerir,
} from "../src/lib/trafego/gerenciar-regras.ts";
import { HORAS_ATE_A_LEITURA_ATRASAR, calcularSinais, porDiaDaSemana, taxaDeCancelamento, variacao } from "../src/lib/painel/sinais.ts";
import { ehAdmin, ehEquipeDeConteudo, NIVEIS, ROLE_LABEL } from "../src/lib/auth/acessos.ts";
import { andamentoDaMeta } from "../src/lib/painel/meta.ts";
import { dividirPorDia, retornoPorPlataforma, tomDaFaixaDeVolta } from "../src/lib/trafego/retorno.ts";
import { COR_DO_TOM, tomDoCancelamento, tomDoMeioDePagamento } from "../src/lib/painel/tons.ts";
import { contaDoMes } from "../src/lib/custos/conta.ts";
import { completarDias, lerInsightsDoMeta, lerLotesDoGoogle } from "../src/lib/trafego/leitura.ts";
import { lerItensDoGoogle, lerItensDoMeta, tipoDoGoogle, tipoDoMeta } from "../src/lib/trafego/leitura-itens.ts";
import { diagnosticar, objetivoDe, type Item } from "../src/lib/trafego/diagnostico.ts";
import { juntarMeios, mapearGargalos, meioDePagamento } from "../src/lib/painel/gargalos.ts";
import { gastoComImposto, voltaParaEmpatar } from "../src/lib/painel/premissas.ts";
import { contaPendente, type EntradaDaContaPendente } from "../src/lib/painel/conta-pendente.ts";
import { alteradosEm, compararComOBanco, pedidoDaApi, semOsJaLidos, ultimaAlteracao } from "../src/lib/vendas/tray-api.ts";
import vm from "node:vm";
import { ABERTAS, contarPorEstado, lerRoadmap, origemDaCasa, telaDoPainel } from "../src/lib/sugestoes/sugestoes.ts";
import { scriptDaOrigemDaBio } from "../src/lib/bio/origem-script.ts";
import { ATALHOS, PARAMETROS_DO_META, SUFIXO_DO_GOOGLE, etiqueta, montarLink } from "../src/lib/trafego/utms.ts";
import {
  COOKIE_DO_ANUNCIO,
  MARCA_DA_BIO,
  MIDIA_PAGA,
  anuncioDeAntes,
  anuncioParaCookie,
  chegouPelaBio,
  comOAnuncioDeAntes,
  ehCliqueDeAnuncio,
  ehRobo,
  lerChegada,
  pedidoValido,
  repeteAAnterior,
  sessaoValida,
  type Chegada,
} from "../src/lib/origem/chegada.ts";
import { itensQueVenderam, passosDoColetor, vendasPorItem, type Cobertura, type SaudeDoColetor } from "../src/lib/origem/anotado.ts";
import {
  NOME_DO_TIPO,
  agrupar as agruparOrigem,
  coberturaDaLista,
  comoLigou,
  ehAnuncio,
  filtrar as filtrarOrigem,
  lerChegadasPelaBio,
  lerPedidoComOrigem,
  nivelLigado,
  pagosPelaBio,
  pelaBio,
  tipoDaChegada,
  utmLegivel,
} from "../src/lib/origem/pedidos.ts";
import { causasDaTray, diaOuNulo, lerEstado, naoPegaram, prepararEdicao } from "../src/lib/loja/produto.ts";
import { TETO_DE_BYTES, codigoDaImagem, corpoDasFotos, enderecoAceito, fotosQueNaoEntraram, lerImagens, prepararFotos, type FotoNova } from "../src/lib/loja/imagens.ts";
import { achatar, ordenar, somar, tomContraAMedia, tomDaVoltaDaLoja, tomDaVoltaDaPlataforma, tomDoVeredito } from "../src/lib/trafego/linhas.ts";
import { readFileSync, readdirSync } from "node:fs";
import { falhaPassageira } from "../src/lib/auth/acessos.ts";
import { faixasDoGoogle, horarioEmTexto, mesmoHorario } from "../src/lib/google-perfil/horario.ts";
import { SEM_RESPOSTA, conferirSaida, montarPergunta, produtosDoTexto, type FonteDoTutor } from "../src/lib/tutor/regras.ts";
import { SETORES, abasDaBarra, nomeDoSetor, ondeEstou, setoresDe } from "../src/lib/painel/setores.ts";
import { PECA_VAZIA, lerProducao, montarInfo } from "../src/lib/vendas/producao.ts";
import { avaliarSaude, diaEHora, haQuantoTempo, resumoDoErro, sinaisDaSaude, type SaudeCrua } from "../src/lib/painel/saude.ts";
import { DIAS_DA_RELEITURA_LONGA, ehReleituraLonga } from "../src/lib/trafego/releitura.ts";
import { REGRAS_DE_PARTIDA, diaPorExtenso, diasDeProducao, diasDesde, lerRegras, proximoMalote, quandoFica, somarDiasUteis } from "../src/lib/vendas/prazos.ts";
import { codigoEmBlocos, dataDoFormulario, dataParaLer, digitosValidos, lerCodigo } from "../src/lib/garantia/garantia.ts";
import { cepComTraco, enderecoDaTray, enderecoEscrito, faltaNaEtiqueta, lerCep, lerRemetente } from "../src/lib/fabrica/etiqueta.ts";
import { DIAS_DE_ATENCAO, DIAS_DE_ATRASO, ETAPAS_DE_FABRICA, SEM_FILTRO, acaoPara, alteracoesAbertas, duracaoCurta, parteDoRetrabalho, atrasado, colunasDoQuadro, fraseParaOCliente, dataInterna, diaEmSaoPaulo, lerEstacao, tempoNaEtapa, diasEntreDatas, esperaEmPalavra, etapaAnterior, filtrarFila, grupoDaEntrega, lerEntrega, lerEspecificacoes, lerEtapa, lerEtapas, lerPrioridade, lerTipo, nomeDaEtapa, ordenarFila, ordenarComo, lerOrdem, lerPeriodoDaFabrica, intervaloDaFabrica, periodoEmFrase, proximaEtapa, situacaoDoPrazo, tomDaEspera } from "../src/lib/fabrica/etapas.ts";

let falhas = 0;
function confere(nome: string, ok: boolean, detalhe = "") {
  if (ok) console.log(`  ok  ${nome}`);
  else {
    falhas++;
    console.error(`  ERRO ${nome}${detalhe ? `\n       ${detalhe}` : ""}`);
  }
}

const latin1 = (texto: string) => new Uint8Array(Buffer.from(texto, "latin1"));

const CABECALHO =
  "Pedido;Data;Hora;Nome do Cliente;CPF;Email;Telefone;Celular;Subtotal produtos;Frete tipo;Frete valor;" +
  "Pagamento tipo;Pagamento data;Obs. cliente;Status pedido;Parceiro;Cupom desconto;Desconto;Cidade;Estado;" +
  "Total;Valor pagamento;Forma pagamento paga;Código cliente;Canal de venda;UTM Source";

const PEDIDOS = [
  CABECALHO,
  // pago, com milhar, cupom com valor e parceiro do catálogo
  "101;11/11/2026;09:15:02;Maria Conceição;111.111.111-11;MARIA@EXEMPLO.COM;;(11) 98888-7777;1.000,00;Sedex;0,00;" +
    "Cartão de Crédito - Appmax;11/11/2026;;A ENVIAR;1516;BEMVINDO10/38.99;38,99;São Paulo;sp;1.000,00;1.000,00;Cartão de Crédito - Appmax;501;LOJA VIRTUAL;1-Google Ads",
  // cancelado sozinho, com observação entre aspas (ponto e vírgula e quebra de linha)
  '102;11/11/2026;10:00:00;João Souza;;joao@exemplo.com;1133334444;;189,90;Frete Grátis;0,00;' +
    'Pix - Appmax;00/00/0000;"gravar ""J e M""; entregar\nna portaria";CANCELADO AUT;0;;0,00;Osasco;SP;189,90;;;502;LOJA VIRTUAL;',
  // aguardando pagamento, no dia seguinte
  "103;12/11/2026;18:25:00;Ana Lima;;ana@exemplo.com;;5511977776666;488,40;Motoboy;38,50;" +
    "Cartão de Crédito - Appmax;;;AGUARDANDO PAGAMENTO;;;0,00;Barueri;SP;488,40;;;503;LOJA VIRTUAL;ig",
  // o mesmo 101 de novo: vale a última linha
  "101;11/11/2026;09:15:02;Maria Conceição;111.111.111-11;maria@exemplo.com;;(11) 98888-7777;1.000,00;Sedex;0,00;" +
    "Cartão de Crédito - Appmax;11/11/2026;;ENVIADO;1516;BEMVINDO10/38.99;38,99;São Paulo;SP;1.000,00;1.000,00;Cartão de Crédito - Appmax;501;LOJA VIRTUAL;1-Google Ads",
  // linha sem número de pedido: fica de fora
  ";12/11/2026;10:00:00;Sem Pedido;;;;;10,00;;;;;;A ENVIAR;;;;;;10,00;;;;;",
  "104;12/11/2026;22:21:44;Rui Paz;;rui@exemplo.com;;11966665555;303,90;Frete Grátis;0,00;Pix - Appmax;12/11/2026;;FINALIZADO;;;0,00;Santos;SP;303,90;303,90;Pix - Appmax;504;LOJA VIRTUAL;whatsapp",
].join("\r\n");

console.log("Pedidos da Tray");

{
  const linhas = lerCsv('a;"b;c";"d\ne";"f ""g"""\r\n1;2;3;4\n');
  confere("csv: campo com ponto e vírgula, quebra de linha e aspas", linhas[0].join("|") === 'a|b;c|d\ne|f "g"', linhas[0].join("|"));
  confere("csv: duas linhas", linhas.length === 2 && linhas[1].length === 4);
}

{
  confere("situação: a enviar, enviado e finalizado são pagos", ["A ENVIAR", "ENVIADO", "FINALIZADO", "A RETIRAR", "PROBLEMAS NA ENTREGA"].every((s) => situacaoDoStatus(s) === "pago"));
  confere("situação: cancelado e cancelado aut", situacaoDoStatus("CANCELADO") === "cancelado" && situacaoDoStatus("Cancelado aut") === "cancelado");
  confere("situação: aguardando pagamento", situacaoDoStatus("AGUARDANDO PAGAMENTO") === "aguardando");
}

const pedidos = lerPedidos(latin1(PEDIDOS));
const p101 = pedidos.find((p) => p.pedido === 101)!;
const p102 = pedidos.find((p) => p.pedido === 102)!;
const p103 = pedidos.find((p) => p.pedido === 103)!;

{
  confere("quatro pedidos: repetido conta uma vez, sem número fica de fora", pedidos.length === 4, String(pedidos.length));
  confere("pedido repetido: vale a última linha", p101.status === "ENVIADO" && p101.situacao === "pago");
  confere("ponto de milhar: 1.000,00 é mil", p101.total === 1000 && p101.subtotal === 1000, String(p101.total));
  confere("data e hora com o fuso de São Paulo", p101.feito_em === "2026-11-11T09:15:02-03:00" && p101.dia === "2026-11-11", p101.feito_em);
  confere("acento do arquivo lido certo", p101.cliente_nome === "Maria Conceição" && p101.cidade === "São Paulo", `${p101.cliente_nome} / ${p101.cidade}`);
  confere("coluna com acento no nome (Código cliente)", p101.cliente_codigo === "501");
  confere("e-mail em minúsculas", p101.cliente_email === "maria@exemplo.com");
  confere("celular com máscara vira 55 + DDD + número", p101.cliente_telefone === "5511988887777", String(p101.cliente_telefone));
  confere("sem celular, vale o telefone fixo", p102.cliente_telefone === "551133334444", String(p102.cliente_telefone));
  confere("número que já vem com 55", p103.cliente_telefone === "5511977776666", String(p103.cliente_telefone));
  confere("cupom sem o valor depois da barra", p101.cupom === "BEMVINDO10" && p101.desconto === 38.99, String(p101.cupom));
  confere("parceiro do catálogo fica, parceiro 0 vira vazio", p101.parceiro === "1516" && p102.parceiro === null);
  confere("UF em maiúsculas", p101.uf === "SP");
  confere("data de pagamento zerada vira vazio", p102.pagamento_em === null && p101.pagamento_em === "2026-11-11");
  confere("cancelado aut é cancelado", p102.situacao === "cancelado");
  confere("observação com quebra de linha não parte o pedido", p102.total === 189.9 && p102.cidade === "Osasco");
  confere("CPF não sai do arquivo", !JSON.stringify(pedidos).includes("111.111"));
}

{
  const dias = resumirPorDia(pedidos);
  const d11 = dias.find((d) => d.dia === "2026-11-11")!;
  const d12 = dias.find((d) => d.dia === "2026-11-12")!;
  confere("dia mais recente primeiro", dias[0].dia === "2026-11-12");
  confere("11/11: um pago de 1.000 e um cancelado de 189,90", d11.pagos === 1 && d11.valorPago === 1000 && d11.cancelados === 1 && d11.valorCancelado === 189.9);
  confere("12/11: pago 303,90, aguardando 488,40 fora do faturamento", d12.pagos === 1 && d12.valorPago === 303.9 && d12.aguardando === 1 && d12.valorAguardando === 488.4);
}

{
  const itens = lerProdutosVendidos(
    latin1(
      [
        "Código produto;EAN;Código loja;Código pedido;Nome produto;Preço venda;Quantidade;Referência;Preço custo;Informação adicional",
        "2139;;1305187;101;Par de Alianças de Namoro em Prata 950 5mm;399,90;1;PAR-5MM;0,00;aro 18 e 22",
        "777;;1305187;101;Anel Solitário Brinde;0,00;1;BRINDE;0,00;",
        "2140;;1305187;104;Corrente Prata 3x1 - 60cm;303,90;2;COR-60;120,50;",
        ";;1305187;;Linha sem pedido;1,00;1;;;",
      ].join("\r\n"),
    ),
  );
  confere("itens agrupados por pedido", itens.get(101)?.length === 2 && itens.get(104)?.length === 1 && itens.size === 2);
  const par = itens.get(101)![0];
  confere("item: código do produto, preço e informação", par.produto_tray_id === "2139" && par.preco === 399.9 && par.info === "aro 18 e 22");
  confere("item: brinde com preço zero continua na lista", itens.get(101)![1].preco === 0);
  confere("item: quantidade e custo", itens.get(104)![0].quantidade === 2 && itens.get(104)![0].custo === 120.5);
}

{
  let recusou = false;
  try {
    lerPedidos(latin1("Código produto;Nome produto\r\n1;x"));
  } catch (e) {
    recusou = e instanceof ArquivoDaTrayInvalido && e.message.includes('"Pedido"');
  }
  confere("arquivo trocado é recusado com o nome da coluna que falta", recusou);
}

console.log("\nOrigem e período da tela de vendas");

{
  const canais = (lista: string[]) => lista.map((v) => canalDaOrigem(v)).join(",");
  confere("Google Ads com número na frente", canais(["1-Google Ads", "4-Google Ads"]) === "google_ads,google_ads");
  confere(
    "Instagram, Facebook, meta e variável que o anúncio não trocou são Meta",
    canais(["ig", "ig_Instagram_Stories", "fb_Facebook_Mobile_Feed", "meta", "meta_trafego_site", "{{site_source_name}}_{{placement}}"]) ===
      "meta,meta,meta,meta,meta,meta",
  );
  confere("link da bio vem antes do RD Station", canalDaOrigem("Link+da+Bio+do+RD+Station") === "bio");
  confere("ChatGPT é resposta de IA", canalDaOrigem("chatgpt.com") === "ia");
  confere("WhatsApp e Pinterest", canais(["whatsapp", "Pinterest"]) === "whatsapp,pinterest");
  confere("vazio e undefined são sem etiqueta", canais(["", "undefined"]) === "sem_etiqueta,sem_etiqueta");
  confere("etiqueta com % solto não quebra", canalDaOrigem("promo 100%") === "outro");

  // A chegada anotada pela loja vem do banco como `@canal`, quando a etiqueta da Tray falta.
  confere("a chegada anotada pela loja já vem classificada", canais(["@meta", "@google_ads", "@google_organico", "@direto", "@ia"]) === "meta,google_ads,google_organico,direto,ia");
  confere("marca com canal desconhecido, ou querendo se passar por sem etiqueta, cai em outros", canais(["@inventado", "@sem_etiqueta", "@"]) === "outro,outro,outro");
  const misturado = agruparPorCanal([
    { origem: "ig", pagos: 2, valor: 500, criados: 3 },
    { origem: "@meta", pagos: 1, valor: 300, criados: 1 },
    { origem: "@direto", pagos: 1, valor: 100, criados: 2 },
  ]);
  confere("etiqueta da Tray e chegada anotada somam no mesmo canal", misturado[0].canal === "meta" && misturado[0].valor === 800 && misturado[0].pagos === 3 && misturado[1].nome === "Acesso direto");
  confere("os canais que só a chegada separa têm nome", SO_DA_CHEGADA.every((c) => canalDaOrigem(`@${c}`) === c) && SO_DA_CHEGADA.length === 5);

  const agrupado = agruparPorCanal([
    { origem: "ig", pagos: 2, valor: 500.1, criados: 4 },
    { origem: "fb", pagos: 1, valor: 200.2, criados: 1 },
    { origem: "", pagos: 5, valor: 900, criados: 9 },
  ]);
  confere("canais somados e ordenados por faturamento", agrupado[0].canal === "sem_etiqueta" && agrupado[1].canal === "meta" && agrupado[1].valor === 700.3 && agrupado[1].criados === 5);
  confere("nome do produto sem referência nem disponibilidade", nomeLimpo("Par Eternal Love 3mm (Ref. JK9001A) (Disponibilidade: Disponível em 2 dias úteis)") === "Par Eternal Love 3mm");
  confere("referência com parêntese dentro", nomeLimpo("Brinco Semijoia (Ref. DUPLO-18-DO (INFANTIL)) (Disponibilidade: 1 dia)") === "Brinco Semijoia");
}

{
  // 01:30 UTC do dia 13 ainda é 22:30 do dia 12 em São Paulo.
  confere("hoje é o dia de São Paulo, não o do servidor", hojeEmSaoPaulo(new Date("2026-11-13T01:30:00Z")) === "2026-11-12");
  confere("somar dias atravessa o mês", somarDias("2026-11-01", -1) === "2026-10-31" && somarDias("2026-12-31", 1) === "2027-01-01");
  confere("dias entre as pontas, inclusive", diasEntre("2026-10-30", "2026-11-02").join() === "2026-10-30,2026-10-31,2026-11-01,2026-11-02");

  const mes = intervaloDoPeriodo("mes", "2026-11-12");
  confere("este mês: do dia 1 até hoje", mes.de === "2026-11-01" && mes.ate === "2026-11-12");
  confere("este mês compara com os mesmos dias do mês passado", mes.anteriorDe === "2026-10-01" && mes.anteriorAte === "2026-10-12" && mes.comparacao.includes("outubro"));
  const fimDeMarco = intervaloDoPeriodo("mes", "2026-03-31");
  confere("31 de março compara com fevereiro inteiro, sem dia 31", fimDeMarco.anteriorDe === "2026-02-01" && fimDeMarco.anteriorAte === "2026-02-28");
  const sete = intervaloDoPeriodo("7d", "2026-11-12");
  confere("7 dias: hoje e os seis anteriores", sete.de === "2026-11-06" && sete.ate === "2026-11-12" && sete.anteriorDe === "2026-10-30" && sete.anteriorAte === "2026-11-05");
  const passado = intervaloDoPeriodo("mes-passado", "2026-11-12");
  confere("mês passado inteiro contra o anterior", passado.de === "2026-10-01" && passado.ate === "2026-10-31" && passado.anteriorDe === "2026-09-01" && passado.anteriorAte === "2026-09-30");
  const janeiro = intervaloDoPeriodo("mes-passado", "2027-01-05");
  confere("mês passado na virada do ano", janeiro.de === "2026-12-01" && janeiro.ate === "2026-12-31");
  confere("período desconhecido cai em este mês", lerPeriodo("xyz") === "mes" && lerPeriodo("30d") === "30d");

  const hojeP = intervaloDoPeriodo("hoje", "2026-11-12");
  confere("hoje: um dia, contra ontem", hojeP.de === "2026-11-12" && hojeP.ate === "2026-11-12" && hojeP.anteriorDe === "2026-11-11" && hojeP.comparacao === "sobre ontem");
  const ontemP = intervaloDoPeriodo("ontem", "2026-11-01");
  confere("ontem atravessa o mês, contra anteontem", ontemP.de === "2026-10-31" && ontemP.anteriorAte === "2026-10-30");
  confere("personalizado: datas trocadas viram o mesmo intervalo", lerPeriodo("2026-11-20_2026-11-10") === "2026-11-10_2026-11-20");
  confere("personalizado: data que não existe e mais de um ano caem em este mês", lerPeriodo("2026-02-30_2026-03-02") === "mes" && lerPeriodo("2025-01-01_2026-11-01") === "mes");
  const pers = intervaloDoPeriodo(lerPeriodo("2026-11-10_2026-11-14"), "2026-11-29");
  confere("personalizado: cinco dias contra os cinco anteriores", pers.de === "2026-11-10" && pers.ate === "2026-11-14" && pers.anteriorDe === "2026-11-05" && pers.anteriorAte === "2026-11-09" && pers.comparacao.includes("5 dias"));
  const futuro = intervaloDoPeriodo(lerPeriodo("2026-11-25_2026-12-05"), "2026-11-29");
  confere("personalizado: o fim que ainda não chegou fecha em hoje", futuro.ate === "2026-11-29" && futuro.de === "2026-11-25");
  confere("rótulo do período: fixo e personalizado", rotuloDoPeriodo("hoje") === "Hoje" && rotuloDoPeriodo("2026-11-10_2026-11-14") === "10/11 a 14/11" && rotuloDoPeriodo("2025-12-20_2026-01-05") === "20/12/25 a 05/01/26");
}

console.log("\nGerenciar anúncio pelo painel (cartão 115)");
{
  const camp = lerEstadoDoMeta("campanha", { id: "1", name: "Vendas", status: "ACTIVE", effective_status: "ACTIVE", daily_budget: "15000" });
  confere("meta: campanha com CBO tem o orçamento nela, em reais", camp.status === "ligado" && camp.orcamento?.diario === 150 && camp.orcamento.onde === "campanha" && camp.orcamento.alvo === "1");
  const conj = lerEstadoDoMeta("conjunto", { id: "2", name: "Público", status: "ACTIVE", effective_status: "CAMPAIGN_PAUSED" }, { campanha: { id: "1", daily_budget: "8000" } });
  confere("meta: conjunto sem orçamento usa o da campanha e diz que está parado", conj.orcamento?.alvo === "1" && conj.orcamento.diario === 80 && conj.entrega === "Parado: a campanha está pausada");
  const ad = lerEstadoDoMeta("anuncio", { id: "3", name: "Reels", status: "PAUSED", effective_status: "PAUSED" }, { conjunto: { id: "2", daily_budget: "5000" } });
  confere("meta: anúncio pausado, orçamento no conjunto", ad.status === "pausado" && ad.orcamento?.onde === "conjunto" && ad.orcamento.diario === 50);
  const total = lerEstadoDoMeta("campanha", { id: "4", status: "ACTIVE", lifetime_budget: "100000" });
  confere("meta: orçamento total não se muda por aqui", total.orcamento?.diario === null && !!total.orcamento?.bloqueio);

  const lotes = [{ results: [{ campaign: { id: "9", name: "PMax", status: "ENABLED", servingStatus: "SERVING", resourceName: "customers/1/campaigns/9" }, campaignBudget: { resourceName: "customers/1/campaignBudgets/7", amountMicros: "45500000", explicitlyShared: true, period: "DAILY" } }] }];
  const g = lerEstadoDoGoogle("campanha", "campaign", linhasDoGoogle(lotes)[0]);
  confere("google: micros viram reais, compartilhado é avisado", g.orcamento?.diario === 45.5 && g.orcamento.compartilhado && g.recurso === "customers/1/campaigns/9" && g.entrega === "Veiculando");
  const gad = lerEstadoDoGoogle("anuncio", "adGroupAd", { adGroupAd: { status: "ENABLED", resourceName: "customers/1/adGroupAds/5~6", ad: { id: "6", name: "" } }, campaign: { status: "PAUSED" } });
  confere("google: anúncio ligado em campanha pausada está parado", gad.id === "6" && gad.status === "ligado" && gad.entrega === "Parado: a campanha está pausada");

  confere("orçamento: abaixo do piso e acima do teto recusam", !conferirOrcamento("meta", camp.orcamento, 2).ok && !conferirOrcamento("meta", camp.orcamento, 6000).ok);
  confere("orçamento: mais que o triplo de uma vez recusa", !conferirOrcamento("meta", camp.orcamento, 460).ok);
  const sobe = conferirOrcamento("meta", camp.orcamento, 200);
  confere("orçamento: subir 33% no Meta avisa do aprendizado", sobe.ok && sobe.avisos.some((a) => a.includes("aprendizado")));
  const leve = conferirOrcamento("meta", camp.orcamento, 180);
  confere("orçamento: subir 20% passa sem aviso", leve.ok && leve.avisos.length === 0);
  confere("orçamento: o mesmo valor não é mudança", !conferirOrcamento("meta", camp.orcamento, 150).ok);
  confere("orçamento: total recusa com o motivo", !conferirOrcamento("meta", total.orcamento, 100).ok);
  confere("atalhos: -20%, +20% e +50% em real inteiro", atalhosDeOrcamento(150).map((a) => a.valor).join() === "120,180,225");

  const base = { nivel: "campanha" as const, objetivo: "venda" as const, ativo: true, gasto: 500, resultados: 0, motivo: "Gastou o dobro da média sem compra.", pagosNaLoja: 0, voltaDaLoja: null, empate: 3.3, orcamentoDiario: 100 };
  confere("sugestão: ruim e ligado, pausar", sugerir({ ...base, veredito: "ruim" })?.acao === "pausar");
  confere("sugestão: pausado não recebe sugestão", sugerir({ ...base, veredito: "ruim", ativo: false }) === null);
  const bom = sugerir({ ...base, veredito: "bom", pagosNaLoja: 3, voltaDaLoja: 4 });
  confere("sugestão: bom e pagando o anúncio, subir 20%", bom?.acao === "orcamento" && bom.valor === 120);
  confere("sugestão: bom com volta da loja abaixo do empate não sobe", sugerir({ ...base, veredito: "bom", voltaDaLoja: 1.2 }) === null);
  confere("sugestão: anúncio bom não ganha subir orçamento (ele não tem orçamento)", sugerir({ ...base, nivel: "anuncio", veredito: "bom" }) === null);
  confere("sugestão: engajamento que gastou sem venda, pausar", sugerir({ ...base, objetivo: "engajamento", veredito: "sem_dado" })?.acao === "pausar");
  confere("sugestão: sem orçamento lido, sobe sem valor", (() => { const s = sugerir({ ...base, veredito: "bom", pagosNaLoja: 2, voltaDaLoja: 4, orcamentoDiario: null }); return s?.acao === "orcamento" && s.valor === null; })());
  confere("sugestão: bom pelo Meta sem nenhuma venda paga pela UTM não sobe", sugerir({ ...base, veredito: "bom" }) === null);

  confere("ação: pausar o que já está pausado é recusado", conferirAcao("pausar", ad) !== null && conferirAcao("ligar", ad) === null);
  confere("conferência: pausado pegou, orçamento confere ao centavo", pegou("pausar", ad) && pegou("orcamento", camp, 150) && !pegou("orcamento", camp, 151));
  confere("texto: orçamento de cima avisa que vale para tudo", descreverMudanca("orcamento", conj, 100).includes("mora na campanha"));
  confere("textos sem travessão", ![descreverMudanca("pausar", camp), descreverMudanca("ligar", ad), descreverMudanca("orcamento", conj, 90), ...(sobe.ok ? sobe.avisos : [])].some((t) => /[—–]/.test(t)));
}

console.log("\nSinais do painel e níveis de acesso");

{
  const periodo = (valor: number, pagos: number, cancelados: number, canais: [string, number][]) => ({
    totais: { pagos, valor_pago: valor, aguardando: 0, valor_aguardando: 0, cancelados, valor_cancelado: cancelados * 500 },
    por_dia: [
      { dia: "2026-11-09", pagos: 1, valor_pago: 100 },
      { dia: "2026-11-10", pagos: 5, valor_pago: 900 },
      { dia: "2026-11-11", pagos: 2, valor_pago: 300 },
      { dia: "2026-11-12", pagos: 2, valor_pago: 300 },
      { dia: "2026-11-13", pagos: 2, valor_pago: 300 },
    ],
    por_hora: [{ hora: 13, pagos: 8, valor: 1500 }, { hora: 20, pagos: 2, valor: 300 }],
    canais: agruparPorCanal(canais.map(([origem, v]) => ({ origem, pagos: 1, valor: v, criados: 2 }))),
    por_pagamento: [
      { tipo: "Boleto - Appmax", pagos: 0, valor: 0, criados: 6, cancelados: 6 },
      { tipo: "Cartão de Crédito - Appmax", pagos: 30, valor: 9000, criados: 50, cancelados: 20 },
      { tipo: "Pix - Appmax", pagos: 20, valor: 5000, criados: 22, cancelados: 2 },
    ],
  });
  const sinais = calcularSinais({
    atual: periodo(8000, 50, 28, [["", 5000], ["chatgpt.com", 2000], ["1-Google Ads", 1000]]),
    anterior: periodo(10000, 55, 20, [["", 6000], ["chatgpt.com", 500], ["1-Google Ads", 3500]]),
    dias: 30,
    recuperar: { clientes: 12, valor: 15000 },
    custos: { custoAteHoje: 9000, faturamento: 10000 },
    horasDesdeALeitura: 20,
  });
  const chaves = sinais.map((s) => s.chave);
  confere("leitura atrasada vem primeiro", sinais[0].chave === "leitura-atrasada" && sinais[0].gravidade === "problema");
  // A chegada anotada pela loja separa canais que a etiqueta da Tray nunca separou (13/11/2026 em diante).
  const chavesCom = (atual: [string, number][], anterior: [string, number][]) =>
    calcularSinais({ atual: periodo(9000, 50, 2, atual), anterior: periodo(9000, 50, 2, anterior), dias: 30, horasDesdeALeitura: 1 }).map((x) => x.chave);
  const naTroca = chavesCom([["@google_organico", 3000], ["@direto", 4000], ["@meta", 2000]], [["", 7000], ["ig", 2000]]);
  confere("período anterior de antes do coletor: busca do Google não vira \"canal novo\"", !naTroca.includes("canal-novo-google_organico") && !naTroca.some((c) => c.endsWith("-direto")));
  const depois = chavesCom([["@google_organico", 3000], ["@direto", 6000]], [["@google_organico", 1500], ["@direto", 2000]]);
  confere("com a chegada nos dois períodos, busca do Google crescendo vira sinal, e acesso direto nunca", depois.includes("canal-subiu-google_organico") && !depois.some((c) => c.endsWith("-direto")));
  const comLeitura = (horas: number) => calcularSinais({ atual: periodo(8000, 50, 28, [["", 8000]]), anterior: null, dias: 30, horasDesdeALeitura: horas }).some((s) => s.chave === "leitura-atrasada");
  confere("a leitura pela API roda de 10 em 10 minutos: duas horas em branco ainda não é aviso, quatro é", !comLeitura(2) && comLeitura(4) && HORAS_ATE_A_LEITURA_ATRASAR === 3);
  confere("queda de 20% no faturamento é problema", chaves.includes("faturamento-caiu"));
  confere("custos em 90% do faturamento é problema", chaves.includes("custos-altos"));
  confere("36% de cancelamento é problema", chaves.includes("cancelamento-alto"), String(taxaDeCancelamento(periodo(0, 50, 28, []).totais)));
  confere("boleto com 6 de 6 cancelados é problema", sinais.some((s) => s.chave === "pagamento-Boleto" && s.gravidade === "problema"));
  confere("cartão com 40% de cancelamento é atenção", sinais.some((s) => s.chave.startsWith("pagamento-Cart") && s.gravidade === "atencao"));
  confere("Pix com 9% de cancelamento não vira sinal", !chaves.some((c) => c.startsWith("pagamento-Pix")));
  confere("62% sem etiqueta é atenção", chaves.includes("sem-etiqueta"));
  confere("IA crescendo 300% é oportunidade", chaves.includes("canal-subiu-ia"));
  confere("Google Ads caindo 71% é atenção", chaves.includes("canal-caiu-google_ads"));
  confere("fila de recuperação é oportunidade com o valor", sinais.some((s) => s.chave === "fila-de-recuperacao" && s.peso === 15000));
  confere("problemas antes de atenção, atenção antes de oportunidade", sinais.map((s) => s.gravidade).join().replace(/(\w+)(,\1)+/g, "$1") === "problema,atencao,oportunidade");
  confere("todo sinal tem título e texto", sinais.every((s) => s.titulo.length > 5 && s.texto.length > 10));
  confere("nenhum sinal com travessão", !sinais.some((s) => /[\u2013\u2014]/.test(s.titulo + s.texto)));

  const calmo = calcularSinais({ atual: { ...periodo(10000, 50, 2, [["1-Google Ads", 10000]]), por_pagamento: [], por_hora: [] }, anterior: null, dias: 30, horasDesdeALeitura: 1 });
  confere("período sem nada errado não inventa sinal", calmo.length === 0, calmo.map((s) => s.chave).join());

  const semana = porDiaDaSemana([{ dia: "2026-11-09", valor_pago: 100 }, { dia: "2026-11-10", valor_pago: 900 }, { dia: "2026-11-16", valor_pago: 300 }]);
  confere("dia da semana: média, do melhor para o pior", semana[0].nome === "terça" && semana[0].media === 900 && semana[1].nome === "segunda" && semana[1].media === 200);
  confere("variação sem base é nula", variacao(10, 0) === null && variacao(110, 100) === 0.1);
}

{
  confere("dono e GM valem como administrador", ehAdmin("dono") && ehAdmin("gm") && ehAdmin("admin"));
  confere("gerente, tráfego e vendas não são administradores", !ehAdmin("gerente") && !ehAdmin("trafego") && !ehAdmin("vendas") && !ehAdmin(null));
  confere("vendas e fábrica ficam fora da equipe de conteúdo", !ehEquipeDeConteudo("vendas") && !ehEquipeDeConteudo("fabrica") && ehEquipeDeConteudo("gerente") && ehEquipeDeConteudo("trafego"));
  confere("os seis níveis novos têm nome", ["dono", "gm", "gerente", "trafego", "vendas", "fabrica"].every((p) => NIVEIS.some((n) => n.papel === p)) && ROLE_LABEL.gm === "GM" && ROLE_LABEL.trafego === "Tráfego");
}

console.log("\nMeta do mês");

{
  const a = andamentoDaMeta(90000, 38000, "2026-11-13");
  confere("13 de 30 dias com 38 mil de 90 mil: atrás", a.situacao === "atras" && a.dia === 13 && a.diasNoMes === 30 && a.diasQueFaltam === 17);
  confere("ritmo de 2.923,08 por dia fecha o mês em 87.692,31", a.ritmo === 2923.08 && a.projecao === 87692.31, `${a.ritmo} / ${a.projecao}`);
  confere("falta 52 mil, 3.058,82 por dia nos 17 dias", a.falta === 52000 && a.precisaPorDia === 3058.82, String(a.precisaPorDia));
  confere("barra em 42%, e o esperado para hoje em 43%", Math.round(a.fracao * 100) === 42 && Math.round(a.esperado * 100) === 43);
  const limite = andamentoDaMeta(90000, 39000, "2026-11-13");
  confere("projeção igual à meta conta como no ritmo", limite.projecao === 90000 && limite.situacao === "no_ritmo");
  const b = andamentoDaMeta(90000, 45000, "2026-11-13");
  confere("45 mil no dia 13 fecha em 103,8 mil: no ritmo", b.situacao === "no_ritmo" && Math.round(b.projecao) === 103846, String(b.projecao));
  const c = andamentoDaMeta(50000, 52000, "2026-11-20");
  confere("passou da meta: batida, barra cheia e nada faltando", c.situacao === "batida" && c.fracao === 1 && c.falta === 0 && c.precisaPorDia === 0);
  const d = andamentoDaMeta(50000, 49000, "2026-11-30");
  confere("último dia: o que falta é para hoje", d.diasQueFaltam === 0 && d.precisaPorDia === 1000);
  confere("fevereiro tem 28 dias", andamentoDaMeta(1000, 100, "2026-02-10").diasNoMes === 28);
  const sinal = calcularSinais({
    atual: { totais: { pagos: 1, valor_pago: 1, aguardando: 0, valor_aguardando: 0, cancelados: 0, valor_cancelado: 0 }, por_dia: [], por_hora: [], canais: [], por_pagamento: [] },
    anterior: null, dias: 30, horasDesdeALeitura: 1, meta: andamentoDaMeta(90000, 30000, "2026-11-13"),
  });
  confere("meta fora do ritmo vira sinal de problema", sinal.length === 1 && sinal[0].chave === "meta-atrasada" && sinal[0].gravidade === "problema");
}

console.log("\nTráfego");

{
  const canais = agruparPorCanal([
    { origem: "1-Google Ads", pagos: 10, valor: 6000, criados: 14 },
    { origem: "ig_Instagram_Stories", pagos: 2, valor: 400, criados: 9 },
    { origem: "", pagos: 30, valor: 20000, criados: 50 },
    { origem: "tiktok", pagos: 1, valor: 250, criados: 1 },
  ]);
  const linhas = retornoPorPlataforma(
    [{ plataforma: "meta", gasto: 1000 }, { plataforma: "google", gasto: 1500 }, { plataforma: "pinterest", gasto: 300 }],
    canais,
  );
  const de = (p: string) => linhas.find((l) => l.plataforma === p)!;
  confere("Google: 6 mil de venda sobre 1,5 mil de gasto volta 4 por real", de("google").retorno === 4 && de("google").custoPorPedido === 150 && de("google").situacao === "positivo");
  confere("Meta: 400 de venda sobre mil de gasto fica abaixo de 1", de("meta").retorno === 0.4 && de("meta").situacao === "prejuizo" && de("meta").custoPorPedido === 500);
  confere("Pinterest com gasto e sem venda etiquetada", de("pinterest").situacao === "sem_venda" && de("pinterest").retorno === 0 && de("pinterest").custoPorPedido === null);
  confere("TikTok com venda e sem gasto lançado não ganha retorno inventado", de("tiktok").situacao === "sem_gasto" && de("tiktok").retorno === null);
  confere("venda sem etiqueta não entra em plataforma nenhuma", linhas.reduce((s, l) => s + l.faturamento, 0) === 6650);
  confere("plataforma sem gasto e sem venda fica de fora", !linhas.some((l) => l.plataforma === "outro") && linhas.length === 4);
  confere("ordem: quem mais gastou primeiro", linhas.map((l) => l.plataforma).join() === "google,meta,pinterest,tiktok");
  // Cartão 100: com o imposto da fatura, a volta e o gasto por pedido saem do que a JK paga; o gasto do Gerenciador fica ao lado.
  const comImposto = retornoPorPlataforma([{ plataforma: "meta", gasto: 1000 }, { plataforma: "google", gasto: 1500 }], canais, { meta: 0.138, google: 0 });
  const meta = comImposto.find((l) => l.plataforma === "meta")!;
  confere("imposto: o Meta paga 1.138 na fatura e a volta cai de 0,4 para 0,35", meta.gasto === 1000 && meta.gastoNaFatura === 1138 && meta.retorno === 0.35 && meta.custoPorPedido === 569, JSON.stringify(meta));
  confere("imposto: o Google não muda", comImposto.find((l) => l.plataforma === "google")!.retorno === 4);

  const fatias = dividirPorDia(100, "2026-11-01", "2026-11-03");
  confere("100 em três dias: 33,33 + 33,33 + 33,34", fatias.map((f) => f.gasto).join() === "33.33,33.33,33.34" && fatias[2].dia === "2026-11-03");
  confere("a soma das fatias bate com o total digitado", Math.round(dividirPorDia(4321.07, "2026-10-01", "2026-10-31").reduce((s, f) => s + f.gasto, 0) * 100) === 432107);
  confere("um dia só leva o valor inteiro", dividirPorDia(250.5, "2026-11-13", "2026-11-13").length === 1 && dividirPorDia(250.5, "2026-11-13", "2026-11-13")[0].gasto === 250.5);
  confere("intervalo invertido não gera dia", dividirPorDia(10, "2026-11-13", "2026-11-12").length === 0);
  confere("virada de mês conta os dias certos", dividirPorDia(90, "2026-02-27", "2026-03-01").map((f) => f.dia).join() === "2026-02-27,2026-02-28,2026-03-01");

  const base = {
    atual: { totais: { pagos: 43, valor_pago: 26650, aguardando: 0, valor_aguardando: 0, cancelados: 0, valor_cancelado: 0 }, por_dia: [], por_hora: [], canais: [], por_pagamento: [] },
    anterior: null, dias: 30, horasDesdeALeitura: 1,
  };
  const comAnuncio = calcularSinais({ ...base, anuncios: { gasto: 2800, linhas } });
  const chavesDeAnuncio = comAnuncio.map((s) => s.chave);
  confere("plataforma abaixo de 1 vira problema", comAnuncio.some((s) => s.chave === "anuncio-abaixo-de-1-meta" && s.gravidade === "problema" && s.peso === 600));
  confere("gasto sem venda etiquetada vira problema", chavesDeAnuncio.includes("anuncio-sem-venda-pinterest"));
  confere("quem volta o dobro da segunda vira oportunidade", chavesDeAnuncio.includes("anuncio-rende-mais-google"));
  confere("com gasto lançado não pede para lançar", !chavesDeAnuncio.includes("sem-gasto-lancado"));
  const semGasto = calcularSinais({ ...base, anuncios: { gasto: 0, linhas: [] } });
  confere("sem gasto nenhum, o único sinal é o de lançar", semGasto.length === 1 && semGasto[0].chave === "sem-gasto-lancado" && semGasto[0].gravidade === "atencao");
  confere("quem não tem a área de tráfego não recebe sinal de anúncio", calcularSinais(base).length === 0);
  const pequeno = calcularSinais({ ...base, anuncios: { gasto: 80, linhas: retornoPorPlataforma([{ plataforma: "meta", gasto: 80 }], []) } });
  confere("gasto abaixo de 100 não vira sinal", pequeno.length === 0, pequeno.map((s) => s.chave).join());
  confere("nenhum sinal de anúncio com travessão", !comAnuncio.some((s) => /[\u2013\u2014]/.test(s.titulo + s.texto)));
}

console.log("\nConta de custos do mês");

{
  const despesas = [
    { tipo: "mensal" as const, categoria: "pessoal", valor: 30000, ativo: true },
    { tipo: "mensal" as const, categoria: "anuncios", valor: 15000, ativo: true },
    { tipo: "mensal" as const, categoria: "estrutura", valor: 9000, ativo: false },
    { tipo: "por_pedido" as const, categoria: "embalagem", valor: 7, ativo: true },
  ];
  const base = { despesas, hoje: "2026-11-13", diasNoMes: 30, pedidosPagos: 100 };
  const sem = contaDoMes(base);
  confere("sem gasto lançado, vale a estimativa: 13 de 30 dias de 15 mil", sem.anuncioAteHoje === 6500 && sem.anuncioReal === 0 && sem.diasSoNaEstimativa === 13);
  confere("fixo sem o anúncio e sem custo desativado", sem.fixoAteHoje === 13000 && sem.porPedidoAteHoje === 700 && sem.total === 20200);
  const com = contaDoMes({ ...base, anuncioReal: { gasto: 8000, dias: 12 } });
  confere("com gasto lançado, a estimativa não é somada junto", com.anuncioAteHoje === 8500 && com.anuncioReal === 8000 && com.anuncioEstimado === 6500);
  confere("o dia que falta entra pela estimativa por dia", com.diasComGastoReal === 12 && com.diasSoNaEstimativa === 1 && com.total === 13000 + 700 + 8500);
  const cheio = contaDoMes({ ...base, anuncioReal: { gasto: 9100, dias: 13 } });
  confere("todos os dias lançados: só o gasto de verdade", cheio.anuncioAteHoje === 9100 && cheio.diasSoNaEstimativa === 0);
  confere("leitura com zero dia não derruba a estimativa", contaDoMes({ ...base, anuncioReal: { gasto: 0, dias: 0 } }).anuncioAteHoje === 6500);
  confere("sem linha de anúncio na lista, o gasto de verdade entra sozinho", contaDoMes({ ...base, despesas: despesas.filter((d) => d.categoria !== "anuncios"), anuncioReal: { gasto: 500, dias: 12 } }).anuncioAteHoje === 500);

  // Cartão 98: a taxa medida no lugar da linha de taxa da lista, e as peças estimadas.
  const comTaxa = [...despesas, { tipo: "mensal" as const, categoria: "impostos_e_taxas", nome: "Taxas de cartão", valor: 9000, ativo: true }];
  const pela = contaDoMes({ ...base, despesas: comTaxa });
  confere("sem a taxa medida, a linha da lista entra no fixo", pela.fixoAteHoje === 13000 + 3900 && pela.taxaAteHoje === null);
  const medida = contaDoMes({ ...base, despesas: comTaxa, taxaMedida: { fracao: 0.025, vendidoNaLoja: 40000 } });
  confere("com a taxa medida, a linha da lista sai e a medida entra", medida.fixoAteHoje === 13000 && medida.taxaAteHoje === 1000 && medida.taxaDaListaAteHoje === 3900 && medida.total === 13000 + 700 + 6500 + 1000, JSON.stringify(medida));
  const pecas = contaDoMes({ ...base, pecas: { fracao: 0.3, vendido: 50000 } });
  confere("as peças estimadas somam no total", pecas.pecasAteHoje === 15000 && pecas.total === sem.total + 15000);
}

console.log("\nO que falta para fechar a conta (cartão 98)");
{
  const base: EntradaDaContaPendente = {
    despesas: [
      { nome: "Impostos", categoria: "impostos_e_taxas", valor: 6000, confirmado: false, tipo: "mensal" },
      { nome: "Taxas de cartão", categoria: "impostos_e_taxas", valor: 9800, confirmado: false, tipo: "mensal" },
      { nome: "Tray, a plataforma do site", categoria: "plataformas", valor: 1500, confirmado: true, tipo: "mensal" },
      { nome: "Growth", categoria: "servicos", valor: 2000, confirmado: false, tipo: "mensal" },
      { nome: "Anúncios", categoria: "anuncios", valor: 25000, confirmado: false, tipo: "mensal" },
    ],
    parametros: { margemMinima: 0.15, margemIdeal: 0.25, anuncioMeta: 0.15, brindeGratis: null, antecipacaoAoMes: 0.0249, fracaoAntecipada: null, prazoMeses: null },
    periodo: { pedidos: 200, faturamento: 90000, receitaSemCusto: 20000, pedidosComPecaSemCusto: 30, motivos: [{ motivo: "Semijoia", receita: 12000, itens: 20 }], brindes: { itens: 150, pedidos: 140 }, taxaMedida: 0.025 },
    temMetaDoMes: true,
  };
  const l = contaPendente(base);
  const chaves = l.map((p) => p.chave);
  confere("lista o brinde, as peças, o imposto, a taxa, a antecipação, as plataformas e as estimativas", ["brinde_gratis", "pecas_sem_custo", "imposto", "taxa_da_lista", "antecipacao", "plataformas", "estimativas"].every((c) => chaves.includes(c)), chaves.join());
  confere("as altas vêm antes das médias", l.findIndex((p) => p.gravidade === "media") > l.findLastIndex((p) => p.gravidade === "alta"));
  confere("o anúncio estimado da lista não vira pendência (o gasto real substitui)", !(l.find((p) => p.chave === "estimativas")?.texto ?? "").includes("Anúncios"));
  confere("o texto das peças diz quanto pesa", (l.find((p) => p.chave === "pecas_sem_custo")?.titulo ?? "").startsWith("22,2%"), l.find((p) => p.chave === "pecas_sem_custo")?.titulo);
  const fechada = contaPendente({
    ...base,
    despesas: [
      { nome: "Impostos", categoria: "impostos_e_taxas", valor: 6000, confirmado: true, tipo: "mensal" },
      ...["Kommo", "RD Station", "Google Workspace", "Vercel", "Supabase", "OpenAI", "DevZapp"].map((nome) => ({ nome, categoria: "plataformas", valor: 100, confirmado: true, tipo: "mensal" as const })),
    ],
    parametros: { ...base.parametros, brindeGratis: 6, fracaoAntecipada: 0.5, prazoMeses: 3 },
    periodo: { ...base.periodo!, receitaSemCusto: 500 },
  });
  confere("com tudo preenchido, a conta fecha", fechada.length === 0, JSON.stringify(fechada.map((p) => p.chave)));
  confere("sem as metas, a pendência das metas vem primeiro", contaPendente({ ...base, parametros: { ...base.parametros, margemIdeal: null } })[0].chave === "metas");
  confere("o gasto do Meta leva o imposto da fatura, o do Google não", gastoComImposto([{ plataforma: "meta", gasto: 1000 }, { plataforma: "google", gasto: 500 }]) === 1638);
}

console.log("\nLeitura das APIs de anúncio");

{
  const meta = lerInsightsDoMeta([
    { date_start: "2026-11-12", date_stop: "2026-11-12", spend: "553.71", impressions: "32431", clicks: "812" },
    { date_start: "2026-11-11", date_stop: "2026-11-11", spend: "571.55", impressions: "30110" },
    { date_start: "2026-11-10", spend: "abc" },
    { spend: "10" },
    null,
  ]);
  confere("Meta: gasto em texto vira número, em ordem de dia", meta.length === 2 && meta[0].dia === "2026-11-11" && meta[0].gasto === 571.55 && meta[1].gasto === 553.71);
  confere("Meta: clique que não veio fica nulo, não zero", meta[0].cliques === null && meta[1].cliques === 812 && meta[1].impressoes === 32431);
  confere("Meta: linha sem data ou com gasto inválido é descartada", !meta.some((d) => d.dia === "2026-11-10"));

  const google = lerLotesDoGoogle([
    { results: [
      { segments: { date: "2026-11-12" }, metrics: { costMicros: "44470000", clicks: "250", impressions: "11386" } },
      { segments: { date: "2026-11-11" }, metrics: { costMicros: "62320000", clicks: "320", impressions: "12976" } },
    ] },
    { results: [{ segments: { date: "2026-11-12" }, metrics: { costMicros: "1000000", clicks: "1", impressions: "10" } }] },
    { fieldMask: "segments.date" },
  ]);
  confere("Google: micros viram reais", google.find((d) => d.dia === "2026-11-11")?.gasto === 62.32);
  confere("Google: o mesmo dia em dois lotes é somado", google.find((d) => d.dia === "2026-11-12")?.gasto === 45.47 && google.find((d) => d.dia === "2026-11-12")?.cliques === 251);
  confere("Google: lote sem resultado não quebra", google.length === 2 && lerLotesDoGoogle([]).length === 0 && lerLotesDoGoogle({}).length === 0);

  const cheio = completarDias(meta, "2026-11-09", "2026-11-13", "2026-11-13");
  confere("dia fechado sem linha vira zero", cheio.map((d) => `${d.dia.slice(8)}=${d.gasto}`).join() === "09=0,10=0,11=571.55,12=553.71");
  confere("hoje sem linha não é gravado como zero", !cheio.some((d) => d.dia === "2026-11-13"));
  const comHoje = completarDias([{ dia: "2026-11-13", gasto: 34.35, impressoes: 100, cliques: 2 }], "2026-11-13", "2026-11-13", "2026-11-13");
  confere("hoje com linha entra com o parcial", comHoje.length === 1 && comHoje[0].gasto === 34.35);
}

console.log("\nCampanha, conjunto e anúncio");

{
  const linha = (ad: string, conjunto: string, campanha: string, gasto: string, extra: Record<string, unknown> = {}) => ({
    date_start: "2026-11-12", campaign_id: campanha, campaign_name: `Campanha ${campanha}`, adset_id: conjunto, adset_name: `Conjunto ${conjunto}`,
    ad_id: ad, ad_name: `Anúncio ${ad}`, objective: "OUTCOME_SALES", spend: gasto, impressions: "1000", clicks: "30", inline_link_clicks: "20", ...extra,
  });
  const meta = lerItensDoMeta(
    [
      linha("a1", "s1", "c1", "100.50", {
        actions: [
          { action_type: "landing_page_view", value: "15" },
          { action_type: "add_to_cart", value: "4" },
          { action_type: "initiate_checkout", value: "3" },
          { action_type: "purchase", value: "2" },
          { action_type: "omni_purchase", value: "2" },
          { action_type: "offsite_conversion.fb_pixel_purchase", value: "2" },
          { action_type: "onsite_conversion.messaging_conversation_started_7d", value: "5" },
        ],
        action_values: [{ action_type: "purchase", value: "900.00" }, { action_type: "omni_purchase", value: "900.00" }],
      }),
      linha("a2", "s1", "c1", "50.25"),
      linha("a3", "s2", "c1", "10"),
      linha("a4", "s9", "c9", "0", { impressions: "0" }),
      { date_start: "2026-11-12", spend: "5" },
    ],
    new Map([["a1", "ACTIVE"], ["a2", "ADSET_PAUSED"], ["a3", "PAUSED"]]),
  );
  const achar = (nivel: string, id: string) => meta.find((l) => l.nivel === nivel && l.item_id === id)!;
  confere("Meta: a mesma compra com três nomes conta uma vez", achar("anuncio", "a1").compras === 2 && achar("anuncio", "a1").valor === 900);
  confere("Meta: funil do anúncio lido das ações", achar("anuncio", "a1").visitas === 15 && achar("anuncio", "a1").carrinhos === 4 && achar("anuncio", "a1").checkouts === 3 && achar("anuncio", "a1").conversas === 5);
  confere("Meta: conjunto é a soma dos anúncios dele", achar("conjunto", "s1").gasto === 150.75 && achar("conjunto", "s1").impressoes === 2000 && achar("conjunto", "s1").compras === 2);
  confere("Meta: campanha é a soma de tudo", achar("campanha", "c1").gasto === 160.75 && achar("campanha", "c1").cliques === 60 && achar("campanha", "c1").campanha_id === null);
  confere("Meta: só ACTIVE está veiculando, e o pai liga se um filho liga", achar("anuncio", "a1").ativo === true && achar("anuncio", "a2").ativo === false && achar("conjunto", "s1").ativo === true && achar("conjunto", "s2").ativo === false);
  confere("Meta: linha sem impressão e sem gasto fica de fora, e linha sem anúncio também", !meta.some((l) => l.item_id === "a4" || l.item_id === "c9") && meta.length === 6);
  confere("Meta: sem a lista de situação, ativo fica nulo", lerItensDoMeta([linha("a1", "s1", "c1", "1")], null).every((l) => l.ativo === null));
  confere("objetivo do Meta em palavra nossa", tipoDoMeta("OUTCOME_SALES") === "vendas" && tipoDoMeta("OUTCOME_TRAFFIC") === "trafego" && tipoDoMeta("OUTCOME_ENGAGEMENT") === "engajamento" && tipoDoMeta("MESSAGES") === "mensagens" && tipoDoMeta(undefined) === "outro");

  const m = (custo: string, conv = "0", valor = "0") => ({ costMicros: custo, impressions: "500", clicks: "40", conversions: conv, conversionsValue: valor });
  const google = lerItensDoGoogle({
    campanhas: [{ results: [
      { campaign: { id: "10", name: "Pesquisa", status: "ENABLED", advertisingChannelType: "SEARCH" }, segments: { date: "2026-11-12" }, metrics: m("30000000", "1.5", "600") },
      { campaign: { id: "20", name: "PMax", status: "PAUSED", advertisingChannelType: "PERFORMANCE_MAX" }, segments: { date: "2026-11-12" }, metrics: m("20000000") },
      { campaign: { id: "30", name: "Parada", status: "ENABLED", advertisingChannelType: "SHOPPING" }, segments: { date: "2026-11-12" }, metrics: { costMicros: "0", impressions: "0", clicks: "0" } },
    ] }],
    grupos: [{ results: [{ adGroup: { id: "11", name: "Grupo", status: "ENABLED" }, campaign: { id: "10", status: "ENABLED" }, segments: { date: "2026-11-12" }, metrics: m("30000000", "1.5", "600") }] }],
    recursos: [{ results: [{ assetGroup: { id: "21", name: "Recursos", status: "ENABLED" }, campaign: { id: "20", status: "PAUSED" }, segments: { date: "2026-11-12" }, metrics: m("20000000") }] }],
    anuncios: [{ results: [
      { adGroupAd: { status: "ENABLED", ad: { id: "111", type: "RESPONSIVE_SEARCH_AD", responsiveSearchAd: { headlines: [{ text: "Alianças de Ouro" }, { text: "JK Alianças" }, { text: "Frete Grátis" }] } } }, adGroup: { id: "11", status: "ENABLED" }, campaign: { id: "10", status: "ENABLED" }, segments: { date: "2026-11-12" }, metrics: m("30000000", "1.5", "600") },
    ] }],
  });
  const g = (nivel: string, id: string) => google.find((l) => l.nivel === nivel && l.item_id === id)!;
  confere("Google: micros viram reais e a conversão fracionada é mantida", g("campanha", "10").gasto === 30 && g("campanha", "10").compras === 1.5 && g("campanha", "10").valor === 600);
  confere("Google: tipo de canal desce da campanha para conjunto e anúncio", g("conjunto", "11").tipo === "pesquisa" && g("anuncio", "111").tipo === "pesquisa" && tipoDoGoogle("PERFORMANCE_MAX") === "pmax");
  confere("Google: grupo de recursos do Performance Max entra como conjunto", g("conjunto", "21").campanha_id === "20" && g("conjunto", "21").tipo === "pmax");
  confere("Google: conjunto de campanha pausada não está veiculando", g("conjunto", "21").ativo === false && g("campanha", "20").ativo === false && g("anuncio", "111").ativo === true);
  confere("Google: anúncio sem nome usa os dois primeiros títulos", g("anuncio", "111").nome === "Alianças de Ouro | JK Alianças");
  confere("Google: campanha sem impressão e sem gasto fica de fora", !google.some((l) => l.item_id === "30"));
  confere("Google: nível que falhou vem vazio e não derruba os outros", lerItensDoGoogle({ campanhas: [], anuncios: undefined }).length === 0);

  const item = (nivel: Item["nivel"], id: string, tipo: string, n: Partial<Item>): Item => ({
    nivel, id, nome: id, campanha_id: null, conjunto_id: null, tipo, ativo: true, gasto: 0, impressoes: 0, cliques: 0, cliques_todos: 0,
    visitas: 0, carrinhos: 0, checkouts: 0, compras: 0, valor: 0, conversas: 0, ...n,
  });
  confere("objetivo: venda, conversa, clique e engajamento pelo que a campanha declara",
    objetivoDe({ tipo: "vendas", compras: 3, conversas: 50 }) === "venda" && objetivoDe({ tipo: "vendas", compras: 0, conversas: 74 }) === "conversa" &&
    objetivoDe({ tipo: "trafego", compras: 2, conversas: 267 }) === "clique" && objetivoDe({ tipo: "engajamento", compras: 0, conversas: 138 }) === "conversa" &&
    objetivoDe({ tipo: "engajamento", compras: 0, conversas: 3 }) === "engajamento" && objetivoDe({ tipo: "pmax", compras: 0, conversas: 0 }) === "venda");

  const base = { impressoes: 100000, cliques: 1000, visitas: 800, carrinhos: 40, checkouts: 30, compras: 20, valor: 8000 };
  const d = diagnosticar(
    [
      item("campanha", "boa", "vendas", { ...base, gasto: 1000 }),
      item("campanha", "cara", "vendas", { ...base, gasto: 1800, compras: 10, valor: 4000 }),
      item("campanha", "live", "engajamento", { gasto: 500, impressoes: 90000, cliques_todos: 300 }),
      item("campanha", "perfil", "trafego", { gasto: 400, impressoes: 50000, cliques: 2000 }),
      item("conjunto", "s-bom", "vendas", { ...base, campanha_id: "cara", gasto: 300, compras: 8, valor: 3000 }),
      item("conjunto", "s-ruim", "vendas", { ...base, campanha_id: "cara", gasto: 1500, compras: 2, valor: 1000 }),
      item("anuncio", "a-zero", "vendas", { campanha_id: "cara", conjunto_id: "s-ruim", gasto: 400, impressoes: 30000, cliques: 300, visitas: 250, carrinhos: 0 }),
      item("anuncio", "a-pausado", "vendas", { campanha_id: "boa", conjunto_id: "nao-existe", gasto: 500, impressoes: 30000, cliques: 300, ativo: false }),
    ],
    "meta",
  );
  const c = (id: string) => d.campanhas.find((x) => x.id === id)!;
  // Régua de venda: 2.800 de gasto em 30 compras = 93,33 por compra.
  confere("régua da conta: custo médio por compra das campanhas de venda", Math.round(c("boa").custo! * 100) === 5000 && c("boa").veredito === "bom" && /46% abaixo/.test(c("boa").motivo), c("boa").motivo);
  confere("campanha 93% acima da média é ruim, com o número na frase", c("cara").veredito === "ruim" && /R\$\s180,00/.test(c("cara").motivo) && /93% acima/.test(c("cara").motivo), c("cara").motivo);
  confere("campanha de engajamento não ganha veredito", c("live").veredito === "sem_dado" && c("live").objetivo === "engajamento" && /não mede/.test(c("live").motivo));
  confere("campanha de tráfego é julgada pelo clique", c("perfil").objetivo === "clique" && c("perfil").resultados === 2000 && c("perfil").custo === 0.2);
  confere("a árvore monta campanha, conjunto e anúncio, do que mais gastou para o que menos", c("cara").filhos.map((f) => f.id).join() === "s-ruim,s-bom" && c("cara").filhos[0].filhos[0].id === "a-zero");
  confere("conjunto herda o objetivo e a régua da campanha", c("cara").filhos[1].veredito === "bom" && c("cara").filhos[0].veredito === "ruim");
  confere("anúncio que gastou o dobro da média sem compra é ruim", c("cara").filhos[0].filhos[0].veredito === "ruim" && /não trouxe nenhuma compra/.test(c("cara").filhos[0].filhos[0].motivo));
  confere("gargalo: chega na página e não põe no carrinho", c("cara").filhos[0].filhos[0].gargalo?.etapa === "carrinho", JSON.stringify(c("cara").filhos[0].filhos[0].gargalo));
  const rever = d.achados.filter((a) => a.tipo === "rever").map((a) => a.nome);
  const crescer = d.achados.filter((a) => a.tipo === "crescer").map((a) => a.nome);
  confere("achados: campanha ruim não repete o conjunto e o anúncio ruins dela", rever.join() === "cara", rever.join());
  confere("achados: o conjunto bom dentro da campanha ruim aparece para crescer", crescer.includes("s-bom") && crescer.includes("boa"));
  confere("achados: item pausado não vira tarefa", !d.achados.some((a) => a.nome === "a-pausado"));
  confere("funil só com campanha de venda", d.funil[0].quantidade === 200000 && d.funil.find((f) => f.etapa === "compra")?.quantidade === 30);
  confere("funil: a taxa é sobre a etapa anterior", d.funil.find((f) => f.etapa === "visita")?.taxa === 0.8 && d.funil.find((f) => f.etapa === "carrinho")?.taxa === 0.05);
  confere("a maior perda do site é dita em frase", /chegar na página e pôr no carrinho/.test(d.maiorPerda ?? "") && /5 passam/.test(d.maiorPerda ?? ""), d.maiorPerda ?? "");
  confere("verba por objetivo soma 100% e separa o que não mede venda", Math.round(d.verba.reduce((s, v) => s + v.fatia, 0) * 100) === 100 && d.verba.find((v) => v.objetivo === "engajamento")?.gasto === 500 && d.verba.find((v) => v.objetivo === "venda")?.itens === 2);
  const textos = [...d.achados.map((a) => a.texto), ...d.campanhas.map((x) => x.motivo), d.maiorPerda ?? ""].join(" ");
  confere("nenhuma frase do diagnóstico com travessão", !/[–—]/.test(textos));
  const gg = diagnosticar([item("campanha", "g1", "pesquisa", { gasto: 100, impressoes: 5000, cliques: 200, compras: 4, valor: 900 })], "google");
  confere("Google: funil de três etapas e a palavra conversão", gg.funil.length === 3 && /conversão/.test(gg.campanhas[0].motivo) && gg.maiorPerda === null);
  confere("conta sem nada não quebra", diagnosticar([], "meta").campanhas.length === 0 && diagnosticar([], "meta").achados.length === 0);

  // Cartão 117: o Meta separado em clique, só viu e compra paga.
  const comJanela = (dia: string) => ({
    ...linha("j1", "sj", "cj", "200"),
    date_start: dia,
    actions: [{ action_type: "omni_purchase", value: "3", "7d_click": "1", "1d_view": "2" }],
    action_values: [{ action_type: "omni_purchase", value: "900", "7d_click": "250", "1d_view": "650" }],
    conversions: [{ action_type: "offsite_conversion.fb_pixel_custom.CompraPaga", value: "1", "7d_click": "1" }],
    conversion_values: [{ action_type: "offsite_conversion.fb_pixel_custom.CompraPaga", value: "166.15", "7d_click": "166.15" }],
  });
  const jan = lerItensDoMeta([comJanela("2026-11-29")], null);
  const ja = jan.find((l) => l.nivel === "anuncio")!;
  confere("Meta por janela: clique, só viu e paga, com o valor de cada um",
    ja.compras === 3 && ja.compras_clique === 1 && ja.compras_vista === 2 && ja.valor_clique === 250 && ja.valor_vista === 650 && ja.pagas === 1 && ja.valor_pagas === 166.15, JSON.stringify(ja));
  confere("Meta por janela: a campanha soma as partes", jan.find((l) => l.nivel === "campanha")!.compras_clique === 1);
  confere("Meta: compra paga antes de 28/11 é nula, não zero", lerItensDoMeta([comJanela("2026-11-20")], null)[0].pagas === null);
  confere("Meta: leitura antiga, sem as janelas, deixa a separação nula", achar("anuncio", "a1").compras_clique === null && achar("anuncio", "a1").compras_vista === null);
  confere("Meta: sem compra nenhuma, clique e só viu são zero (não nulo)", achar("anuncio", "a2").compras_clique === 0);
  const gj = lerItensDoGoogle({ campanhas: [{ results: [{ campaign: { id: "10", name: "P", status: "ENABLED", advertisingChannelType: "SEARCH" }, segments: { date: "2026-11-12" }, metrics: m("30000000", "1", "100") }] }] });
  confere("Google: sem separação por janela", gj[0].compras_clique === null && gj[0].pagas === null);

  const dj = diagnosticar(
    [
      item("campanha", "vista", "vendas", { ...base, gasto: 1000, compras: 20, compras_clique: 2, valor: 8000, valor_clique: 700, compras_vista: 18, valor_vista: 7300, pagas: 1, valor_pagas: 300 }),
      item("campanha", "clique", "vendas", { ...base, gasto: 1000, compras: 10, compras_clique: 10, valor: 4000, valor_clique: 4000, compras_vista: 0, valor_vista: 0, pagas: 6, valor_pagas: 2400 }),
    ],
    "meta",
  );
  const cj = (id: string) => dj.campanhas.find((x) => x.id === id)!;
  confere("veredito pelo clique: a campanha que vive de quem só viu sai pior que a de clique", cj("vista").resultados === 2 && cj("vista").custo === 500 && cj("clique").resultados === 10 && cj("vista").veredito !== "bom" && cj("clique").veredito === "bom", `${cj("vista").veredito} ${cj("clique").veredito}`);
  confere("volta da plataforma pelo clique", cj("vista").retorno === 0.7);
  confere("totais do Meta com as partes", dj.totais.compras === 30 && dj.totais.comprasClique === 12 && dj.totais.comprasVista === 18 && dj.totais.pagas === 7 && dj.totais.valorClique === 4700);
  const lj = achatar(dj.campanhas, {}).find((l) => l.id === "vista")!;
  confere("linha: o total do gerenciador, só viu e pagas à parte, e a venda é a do clique", lj.comprasTotal === 20 && lj.vista === 18 && lj.pagas === 1 && lj.valor === 700 && lj.resultados === 2);
  confere("totais da lista somam só viu e pagas", somar(achatar(dj.campanhas, {})).vista === 18 && somar(achatar(dj.campanhas, {})).pagas === 7);
}

console.log("\nMapa de gargalos");

{
  confere("meio de pagamento: bandeira e intermediador viram um nome só", meioDePagamento("Cartão Master") === "Cartão" && meioDePagamento("Cartão de Crédito - Appmax") === "Cartão" && meioDePagamento("Pix - Appmax") === "Pix" && meioDePagamento("Boleto - Appmax") === "Boleto" && meioDePagamento("") === "Sem informação");
  const meios = juntarMeios([
    { tipo: "Cartão Master", pedidos: 182, pagos: 113, cancelados: 69, valor_cancelado: 40000 },
    { tipo: "Cartão de Crédito - Appmax", pedidos: 214, pagos: 116, cancelados: 98, valor_cancelado: 90000 },
    { tipo: "Pix - Appmax", pedidos: 310, pagos: 227, cancelados: 83, valor_cancelado: 30000 },
    { tipo: "Boleto - Appmax", pedidos: 30, pagos: 0, cancelados: 30, valor_cancelado: 12000 },
  ]);
  confere("os cartões somam num meio só", meios.find((m) => m.nome === "Cartão")?.pedidos === 396 && meios.find((m) => m.nome === "Cartão")?.cancelados === 167 && meios[0].nome === "Cartão");
  confere("empate com margem de 30% é 3,33 por real", Math.round(voltaParaEmpatar(0.3) * 100) === 333);

  const g = mapearGargalos({
    pedidos: { pedidos: 841, pagos: 511, cancelados: 330, valor_pago: 225000, valor_cancelado: 302000 },
    faixas: [
      { faixa: 1, pedidos: 225, pagos: 148, cancelados: 77, valor_pago: 30000, valor_cancelado: 15000 },
      { faixa: 5, pedidos: 65, pagos: 9, cancelados: 56, valor_pago: 20000, valor_cancelado: 179000 },
    ],
    meios,
    repetidos: { pedidos_a_mais: 121, clientes: 93 },
    site: { entraram: 115638, viramProduto: 70148, carrinho: 1907, pagamento: 1056, pedido: 579 },
    plataformas: [
      { plataforma: "meta", nome: "Meta", gasto: 21000, valorInformado: 65000, valorPago: 11700, foraDeVenda: 0.49 },
      { plataforma: "google", nome: "Google Ads", gasto: 2400, valorInformado: 20000, valorPago: 19000, foraDeVenda: 0 },
    ],
    semEtiqueta: 110000,
    empate: voltaParaEmpatar(0.3),
  });
  const de = (chave: string) => g.find((x) => x.chave === chave);
  confere("39% de pedido não pago é grave, com os dois valores", de("pagamento")?.situacao === "grave" && /330 de 841/.test(de("pagamento")!.texto) && /39%/.test(de("pagamento")!.titulo));
  confere("pedido acima de R$ 1.500 com 86% cancelado é grave", de("pedido-caro")?.situacao === "grave" && /86%/.test(de("pedido-caro")!.titulo));
  confere("boleto sem nenhum pago é grave", de("meio-Boleto")?.situacao === "grave" && /30 pedidos e nenhum pago/.test(de("meio-Boleto")!.titulo));
  confere("cartão com 42% de recusa é grave", de("meio-cartao")?.situacao === "grave" && /42%/.test(de("meio-cartao")!.titulo));
  confere("Meta informando 5,6 vezes a venda paga é sinal grave", de("sinal-meta")?.situacao === "grave" && /5,6 vezes/.test(de("sinal-meta")!.titulo), de("sinal-meta")?.titulo);
  confere("Google batendo com a loja não vira gargalo de sinal", !de("sinal-google"));
  confere("Meta voltando 0,56 por real é grave", de("retorno-meta")?.situacao === "grave" && /R\$\s0,56/.test(de("retorno-meta")!.titulo));
  confere("Google voltando 7,92 por real aparece como indo bem", de("retorno-google")?.situacao === "ok");
  confere("49% da verba fora de venda é médio, 50% seria grave", de("objetivo-meta")?.situacao === "medio" && !de("objetivo-google"));
  confere("2,7% do produto para o carrinho é médio", de("pagina-de-produto")?.situacao === "medio" && /2,7%/.test(de("pagina-de-produto")!.texto));
  confere("45% desistindo no pagamento é médio", de("checkout")?.situacao === "medio" && /45%/.test(de("checkout")!.titulo));
  confere("tentativa repetida e venda sem origem são atenção", de("tentativa-repetida")?.situacao === "atencao" && de("sem-etiqueta")?.situacao === "atencao");
  confere("a ordem é grave, médio, atenção e depois o que vai bem", g.map((x) => x.situacao).join().replace(/(\w+)(,\1)+/g, "$1") === "grave,medio,atencao,ok");
  confere("dentro do grave, o que mais custa vem primeiro", g[0].chave === "pagamento");
  confere("nenhuma frase do mapa com travessão", !g.some((x) => /[–—]/.test(x.titulo + x.texto)));
  const vazio = mapearGargalos({ pedidos: null, faixas: [], meios: [], repetidos: null, site: null, plataformas: [], semEtiqueta: 0, empate: 3.33 });
  confere("sem dado nenhum, o mapa não inventa gargalo", vazio.length === 0);
}

console.log("\nPedido lido pela API da Tray");
{
  // O formato é o do pedido completo da loja de testes, lido em 13/11/2026. Os dados são inventados.
  const cru = {
    id: "5012", date: "2026-11-12", hour: "16:20:50", modified: "2026-11-12 16:33:40", status: "A ENVIAR",
    customer_id: "77", partial_total: "1499.90", discount: "100.00", total: "1419.90", shipment: "Sedex", shipment_value: "20.00",
    shipment_date: "0000-00-00", sending_code: "", discount_coupon: "bemvindo10/100.00", payment_method: "Pix", payment_date: "2026-11-12",
    point_sale: "LOJA VIRTUAL", partner_id: "0", session_id: "abc",
    OrderStatus: { id: "3", type: "open", status: "A ENVIAR" },
    Customer: { id: "77", name: "  Maria de Teste ", email: "MARIA@EXEMPLO.COM", cpf: "00000000000", phone: "1133334444", cellphone: "(11) 98888-7777", city: "São Paulo", state: "sp" },
    Payment: [{ Payment: { method: "Pix", value: "1419.90", date: "2026-11-12" } }],
    ProductsSold: [
      { ProductsSold: { product_id: "901", name: "Aliança de teste 4 mm", reference: "AL-4", quantity: "2", price: "749.95", cost_price: "0.00", additional_information: "Aro 18 e 22" } },
    ],
  };
  const p = pedidoDaApi(cru, situacaoDoStatus);
  confere("converte número, dia e hora de São Paulo", p?.pedido === 5012 && p.dia === "2026-11-12" && p.feito_em === "2026-11-12T16:20:50-03:00");
  confere("status pago pela mesma regra do CSV", p?.status === "A ENVIAR" && p.situacao === "pago");
  confere("cliente sem CPF, com celular no formato do portal", p?.cliente_telefone === "5511988887777" && p.cliente_email === "maria@exemplo.com" && !JSON.stringify(p).includes("00000000000"));
  confere("cupom só com o código, em maiúscula", p?.cupom === "BEMVINDO10");
  confere("parceiro zero vira nulo e data zerada vira nula", p?.parceiro === null && p.envio_em === null && p.pagamento_em === "2026-11-12");
  confere("valores em número", p?.total === 1419.9 && p.subtotal === 1499.9 && p.desconto === 100 && p.frete_valor === 20 && p.valor_pago === 1419.9);
  confere("itens com o código do produto", p?.itens.length === 1 && p.itens[0].produto_tray_id === "901" && p.itens[0].quantidade === 2 && p.itens[0].preco === 749.95);
  confere("a API não traz a origem, e ela fica nula", p?.utm_source === null);
  confere("cidade e estado do cliente", p?.cidade === "São Paulo" && p.uf === "SP");
  confere("sessão da Tray só quando tem o formato dela", p?.sessao === null && pedidoDaApi({ ...cru, session_id: "2cs8g43iinqh5c5bmp7ln9nbhn" }, situacaoDoStatus)?.sessao === "2cs8g43iinqh5c5bmp7ln9nbhn");

  const cancelado = pedidoDaApi({ ...cru, id: "5013", status: "DEVOLVIDO", OrderStatus: { type: "canceled", status: "DEVOLVIDO" } }, situacaoDoStatus);
  confere("tipo cancelado vale mesmo com outro nome de status", cancelado?.situacao === "cancelado");
  const esperando = pedidoDaApi({ ...cru, id: "5014", OrderStatus: { type: "open", status: "AGUARDANDO PAGAMENTO" }, Payment: [] }, situacaoDoStatus);
  confere("aguardando pagamento continua aguardando, com valor pago zero como na exportação", esperando?.situacao === "aguardando" && esperando.valor_pago === 0);

  // As três diferenças achadas em 16/11/2026, comparando 60 pedidos da loja da JK com o que as exportações gravaram.
  const comoALojaManda = pedidoDaApi(
    {
      ...cru,
      ProductsSold: [
        { ProductsSold: { product_id: "901", name: "Aliança de teste 4 mm (Ref. AL-4) (Disponível em 2 dias úteis)<br />", reference: "AL-4", quantity: "1", price: "749.95", additional_information: "Gravação - aro 18: Ana    10.10.2020<br />Gravação - aro 22: Rui    10.10.2020<br />" } },
      ],
    },
    situacaoDoStatus,
  );
  confere("o nome do item sai sem o <br /> que a API põe no fim", comoALojaManda?.itens[0].nome === "Aliança de teste 4 mm (Ref. AL-4) (Disponível em 2 dias úteis)");
  confere("espaço repetido vira um só, como no leitor das exportações", comoALojaManda?.itens[0].info === "Gravação - aro 18: Ana 10.10.2020<br />Gravação - aro 22: Rui 10.10.2020<br />");

  // O texto do item passava de 300 caracteres em um de cada sete itens, e o corte comia a gravação do segundo aro.
  const longa = `${"Numeração - aro 18: 18<br />".repeat(11)}Gravação - aro 22: FIM DA GRAVAÇÃO<br />`;
  const daApi = pedidoDaApi({ ...cru, ProductsSold: [{ ProductsSold: { product_id: "901", name: "Aliança", quantity: "1", additional_information: longa } }] }, situacaoDoStatus)?.itens[0].info;
  const doCsv = lerProdutosVendidos(new TextEncoder().encode(`Código pedido;Nome produto;Quantidade;Informação adicional\r\n5012;Aliança;1;"${longa}"`)).get(5012)?.[0].info;
  confere("texto do item com mais de 300 caracteres chega inteiro, pelas duas portas", longa.length > 300 && daApi === longa && doCsv === longa);
  const enorme = "x".repeat(INFO_MAXIMA + 500);
  confere(
    "as duas portas cortam o texto do item no mesmo ponto",
    pedidoDaApi({ ...cru, ProductsSold: [{ ProductsSold: { product_id: "901", name: "Aliança", quantity: "1", additional_information: enorme } }] }, situacaoDoStatus)?.itens[0].info?.length === INFO_MAXIMA &&
      lerProdutosVendidos(new TextEncoder().encode(`Código pedido;Nome produto;Quantidade;Informação adicional\r\n5012;Aliança;1;${enorme}`)).get(5012)?.[0].info?.length === INFO_MAXIMA,
  );

  // O filtro `modified` da Tray inclui o instante pedido: a rodada seguinte relê o último pedido se ninguém pular.
  const lista = [
    { id: "11", modified: "2026-11-15 04:16:19" },
    { id: "12", modified: "2026-11-15 04:16:19" },
    { id: "13", modified: "2026-11-15 04:16:19" },
    { id: "14", modified: "2026-11-16 09:00:00" },
  ];
  confere("pula só o que já foi lido naquele instante", semOsJaLidos(lista, "2026-11-15 04:16:19", [11, 12]).map((p) => p.id).join() === "13,14");
  confere("pedido já lido que mudou DEPOIS volta a ser lido", semOsJaLidos([{ id: "11", modified: "2026-11-15 08:00:00" }], "2026-11-15 04:16:19", [11]).length === 1);
  confere("sem nada lido antes, a lista passa inteira", semOsJaLidos(lista, "2026-11-15 04:16:19", []).length === 4);
  confere("guarda quem dividiu o último segundo, para a próxima rodada pular", alteradosEm(lista.slice(0, 2), "2026-11-15 04:16:19").join() === "11,12" && alteradosEm(lista, null).length === 0);
  confere("pedido sem número ou sem data é recusado", pedidoDaApi({ ...cru, id: "" }, situacaoDoStatus) === null && pedidoDaApi({ ...cru, date: "0000-00-00" }, situacaoDoStatus) === null);
  confere("hora ausente não derruba o pedido", pedidoDaApi({ ...cru, hour: undefined }, situacaoDoStatus)?.feito_em === "2026-11-12T00:00:00-03:00");

  confere(
    "a última alteração é a maior da lista",
    ultimaAlteracao([{ modified: "2026-11-12 16:33:40" }, { modified: "2026-11-13 03:18:10" }, { modified: "0000-00-00 00:00:00" }, {}]) === "2026-11-13 03:18:10" && ultimaAlteracao([]) === null,
  );

  const c = compararComOBanco(
    [p!, cancelado!, esperando!, { ...p!, pedido: 5015, status: "A enviar" }],
    [
      { pedido: 5012, status: "A ENVIAR", situacao: "pago", total: 1419.9, utm_source: "google" },
      { pedido: 5013, status: "DEVOLVIDO", situacao: "pago", total: 1419.9, utm_source: null },
      { pedido: 5015, status: "A ENVIAR", situacao: "pago", total: 1400, utm_source: null },
    ],
  );
  confere("comparação: igual, só na API e diferenças por campo", c.iguais === 1 && c.soNaApi.join() === "5014" && c.diferencas.length === 3);
  confere(
    "comparação: separa o status que só muda na escrita",
    c.soDiferemNaEscrita === 1 && c.diferencas.some((d) => d.pedido === 5013 && d.campo === "situacao" && d.api === "cancelado") && c.diferencas.some((d) => d.pedido === 5015 && d.campo === "total"),
  );
}

console.log("\nChegada anotada pelo coletor");
{
  const iphone = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1";
  const instagram = `${iphone} Instagram 350.0.0.25.108`;
  const mac = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36";
  const daCasa = (h: string) => h === "jkaliancas.com.br";
  const ler = (url: string, referencia: string | null = null, agente = mac) => lerChegada({ url, referencia, agente, daCasa, canalDaEtiqueta: canalDaOrigem });
  const loja = "https://www.jkaliancas.com.br";

  const meta = ler(`${loja}/aliancas?utm_source=ig_Instagram_Reels&utm_medium=paid&utm_campaign=120214455667788990&utm_term=120214455667788991&utm_content=120214455667788992&fbclid=IwAR0abc`, "https://l.instagram.com/", instagram);
  confere("anúncio do Meta com os três códigos", meta?.canal === "meta" && meta.ids.join() === "120214455667788990,120214455667788992,120214455667788991" && meta.clique === "fbclid" && meta.nova);
  confere("página de entrada sem os parâmetros, no celular", meta?.entrada === "/aliancas" && meta.aparelho === "celular" && meta.referencia === "l.instagram.com");

  const nomeComCodigo = ler(`${loja}/?utm_source=FB&utm_campaign=Black%20alian%C3%A7as%7C120214455667788990&utm_content=Video%2003%7C120214455667788992`);
  confere("código junto do nome, separado por barra", nomeComCodigo?.ids.join() === "120214455667788990,120214455667788992" && nomeComCodigo.canal === "meta");
  const duasVezes = ler(`${loja}/?utm_source=fb&utm_medium=paid&utm_campaign=%255BConversity%255D%2BVENDAS%2B%257C%2BDirect%2BSales%2B%2524220%7C120250877967&utm_content=%255BReels%255D%2BLuana%2BGrupo%7C120250879219720165`);
  confere("nome codificado duas vezes pelo Meta sai limpo", duasVezes?.campaign === "[Conversity] VENDAS | Direct Sales $220|120250877967" && duasVezes?.content === "[Reels] Luana Grupo|120250879219720165", `${duasVezes?.campaign} / ${duasVezes?.content}`);
  confere("nome com sinal de mais legítimo, sem codificação, fica igual", ler(`${loja}/?utm_campaign=Prata+Ouro`)?.campaign === "Prata Ouro");

  const google = ler(`${loja}/alianca-ouro?gad_source=1&gad_campaignid=21987654321&gclid=Cj0KCQabc`);
  confere("Google Ads sem etiqueta nenhuma: vale o gclid e o código da campanha", google?.canal === "google_ads" && google.ids.join() === "21987654321" && google.clique === "gclid" && google.source === null);
  confere("o gclid não vira código de anúncio", ler(`${loja}/?gclid=123456789012345`)?.ids.length === 0);

  confere("variável que saiu sem trocar não é etiqueta", ler(`${loja}/?utm_source=ig&utm_campaign=%7B%7Bcampaign.id%7D%7D`)?.campaign === null);
  confere("busca do Google pelo site anterior", ler(`${loja}/guias/ouro-18k`, "https://www.google.com.br/")?.canal === "google_organico");
  confere("resposta de IA pelo site anterior", ler(`${loja}/`, "https://chatgpt.com/")?.canal === "ia");
  confere("etiqueta de IA também", ler(`${loja}/?utm_source=chatgpt.com`)?.canal === "ia");
  confere("link da bio pela etiqueta curta", ler("https://jkaliancas.com.br/bio?o=bio")?.canal === "bio");
  confere("outro site qualquer é indicação", ler(`${loja}/`, "https://blogdecasamento.com.br/post")?.canal === "indicacao");

  const doCatalogo = ler(`${loja}/loja/produto.php?loja=1305187&IdProd=901&parceiro=1516`);
  confere("link do catálogo do Instagram, sem etiqueta: vale o código de parceiro da Tray", doCatalogo?.canal === "meta" && doCatalogo.source === "catalogo_meta" && doCatalogo.nova);
  confere("Google Shopping sem clique pago é listagem gratuita", ler(`${loja}/loja/produto.php?IdProd=901&parceiro=1517`)?.canal === "google_organico");
  confere("Google Shopping com clique pago é Google Ads", ler(`${loja}/loja/produto.php?IdProd=901&parceiro=1517&gclid=Cj0abc`)?.canal === "google_ads");
  const comEtiqueta = ler(`${loja}/loja/produto.php?IdProd=901&parceiro=1516&utm_source=whatsapp`);
  confere("a etiqueta vale mais que o código de parceiro", comEtiqueta?.canal === "whatsapp" && comEtiqueta.source === "whatsapp");
  confere("parceiro desconhecido não inventa origem", ler(`${loja}/loja/produto.php?IdProd=901&parceiro=77`)?.canal === "direto");

  const interno = ler(`${loja}/carrinho`, `${loja}/alianca-ouro`);
  confere("vir de página nossa não é chegada", interno?.canal === "direto" && interno.nova === false && interno.referencia === null);
  const pagamento = ler(`${loja}/checkout/fim`, "https://www.mercadopago.com.br/checkout/v1/redirect");
  confere("voltar do pagamento não é chegada", pagamento?.canal === "direto" && pagamento.nova === false);
  const app = ler(`${loja}/`, null, instagram);
  confere("Instagram sem etiqueta e sem site anterior: reconhecido pelo aplicativo, só na primeira página", app?.canal === "meta" && app.nova === false);
  confere("endereço que não é endereço", ler("isto não é url") === null);

  confere("mesma campanha em seguida não repete", repeteAAnterior(meta!, { canal: "meta", campaign: meta!.campaign, content: meta!.content, clique_id: meta!.clique_id, haMinutos: 3 }));
  confere("outra campanha em seguida é chegada nova", !repeteAAnterior(meta!, { canal: "meta", campaign: "outra", content: null, clique_id: null, haMinutos: 3 }));
  confere("acesso direto logo depois é a mesma visita", repeteAAnterior(interno!, { canal: "meta", campaign: "x", content: null, clique_id: null, haMinutos: 10 }));
  confere("acesso direto horas depois é visita nova", !repeteAAnterior(interno!, { canal: "meta", campaign: "x", content: null, clique_id: null, haMinutos: 300 }));

  confere("robô e pedido sem navegador ficam de fora", ehRobo("Googlebot/2.1") && ehRobo("") && ehRobo("curl/8.4.0") && !ehRobo(instagram) && !ehRobo(mac));
  confere("sessão da Tray só no formato dela", sessaoValida("2cs8g43iinqh5c5bmp7ln9nbhn") !== null && sessaoValida("curta") === null && sessaoValida("tem espaço e é comprida demais") === null && sessaoValida(12) === null);
  confere("número de pedido só inteiro positivo", pedidoValido("1985") === 1985 && pedidoValido(0) === null && pedidoValido("12a") === null && pedidoValido("-3") === null);
}

console.log("\nUTM ligada ao anúncio");
{
  // O formato é o de `pedidos_com_origem` (0112). Campanhas, anúncios e pedidos são inventados.
  const base = { feito_em: "2026-11-16T12:00:00-03:00", dia: "2026-11-16", status: "A ENVIAR", ligado: true, chegadas: 2 };
  const exato = lerPedidoComOrigem({
    ...base, pedido: 901, situacao: "pago", total: "400.10", canal: "meta", source: "ig", medium: "paid", clique: "fbclid",
    campaign: "[Loja]+VENDAS+|+Direta", term: "[SP] Interesse amplo", content: "[Estático] Aliança 3mm",
    plataforma: "meta", campanha_id: "c1", conjunto_id: "s1", anuncio_id: "a1", campanha_nome: "[Loja] VENDAS | Direta", conjunto_nome: "[SP] Interesse amplo",
    anuncio_nome: "[Estático] Aliança 3mm", campanha_por: "numero", conjunto_por: "nome", anuncio_por: "nome",
  })!;
  const soCampanha = lerPedidoComOrigem({
    ...base, pedido: 902, situacao: "pago", total: 300, canal: "meta", source: "meta", medium: "cpc", campaign: "direct_sales", term: "p2", content: "cat_silver",
    plataforma: "meta", campanha_id: "c2", conjunto_id: "s2", campanha_nome: "Campanha dois", conjunto_nome: "Conjunto único", campanha_por: "numero", conjunto_por: "unico",
  })!;
  const bio = lerPedidoComOrigem({ ...base, pedido: 903, situacao: "pago", total: 200, canal: "meta", source: "ig", medium: "social", content: "link_in_bio", clique: "fbclid" })!;
  const google = lerPedidoComOrigem({ ...base, pedido: 904, situacao: "cancelado", total: 150, canal: "google_ads", clique: "gclid", plataforma: "google", campanha_id: "g1", campanha_nome: "Pesquisa", campanha_por: "numero" })!;
  const direto = lerPedidoComOrigem({ ...base, pedido: 905, situacao: "pago", total: 100, canal: "direto" })!;
  const semNada = lerPedidoComOrigem({ ...base, pedido: 906, situacao: "pago", total: 50, ligado: false, chegadas: 0 })!;
  const todos = [exato, soCampanha, bio, google, direto, semNada];

  confere("lê o pedido, o valor em número e a ligação", exato.total === 400.1 && exato.anuncioId === "a1" && exato.conjuntoPor === "nome" && lerPedidoComOrigem({ pedido: 0 }) === null);
  confere("Instagram pelo link da bio NÃO é anúncio, mesmo com fbclid", !ehAnuncio(bio) && ehAnuncio(exato) && ehAnuncio(soCampanha) && ehAnuncio(google) && !ehAnuncio(direto));
  confere("mídia paga na UTM é anúncio mesmo sem campanha casada", ehAnuncio({ campanhaId: null, medium: "cpc", clique: null, canal: "meta" }) && !ehAnuncio({ campanhaId: null, medium: "organic", clique: null, canal: "google_organico" }));
  confere("cartão 101: clique do Google é anúncio em qualquer canal, como no banco", ehAnuncio({ campanhaId: null, medium: null, clique: "gclid", canal: "direto" }));
  confere("até onde ligou", nivelLigado(exato) === "anuncio" && nivelLigado(soCampanha) === "conjunto" && nivelLigado(google) === "campanha" && nivelLigado(bio) === null);
  confere("a UTM com + volta a ter espaço para ler", utmLegivel(exato.campaign) === "[Loja] VENDAS | Direta" && utmLegivel(null) === null);
  confere("a frase diz por que ligou", comoLigou(exato) === "Campanha pelo número que veio na UTM, conjunto pelo nome que veio na UTM, anúncio pelo nome que veio na UTM.");
  confere("a frase diz o que faltou, sem culpar ninguém", comoLigou(soCampanha).includes("conjunto porque é o único") && comoLigou(soCampanha).includes("Faltou o anúncio"));
  confere("no Google, diz que o endereço só traz a campanha", comoLigou(google).endsWith("O Google não manda o anúncio no endereço, só a campanha."));
  confere("pedido sem visitante e pedido só com acesso direto têm frase própria", comoLigou(semNada).startsWith("O painel não sabe quem é o visitante") && comoLigou(direto).startsWith("Todas as chegadas"));
  confere("link da bio sem anúncio antes tem frase própria", comoLigou(bio).startsWith("Chegou pelo link da bio, e este visitante não tinha clicado em anúncio"));

  const porAnuncio = agruparOrigem(todos, "anuncio");
  confere("por anúncio: o exato vem primeiro, com o pedido dele", porAnuncio[0].titulo === "[Estático] Aliança 3mm" && porAnuncio[0].pagos === 1 && porAnuncio[0].valor === 400.1 && porAnuncio[0].pedidos.join() === "901" && porAnuncio[0].apoio === "[Loja] VENDAS | Direta, [SP] Interesse amplo");
  confere("por anúncio: campanha sem anúncio identificado fica separada por conjunto", porAnuncio.some((g) => g.titulo === "Anúncio não identificado" && g.apoio === "Campanha dois, Conjunto único" && g.pagos === 1));
  confere("por anúncio: o que não é anúncio vai para o fim, junto", porAnuncio[porAnuncio.length - 1].itemId === null && porAnuncio.some((g) => g.titulo === "Não veio de anúncio" && g.criados === 2) && porAnuncio.some((g) => g.titulo === "Sem chegada anotada"));
  const porCampanha = agruparOrigem(todos, "campanha");
  confere("por campanha: pedido cancelado conta como criado e não como pago", porCampanha.find((g) => g.chave === "g1")?.criados === 1 && porCampanha.find((g) => g.chave === "g1")?.pagos === 0 && porCampanha.find((g) => g.chave === "g1")?.valor === 0);
  const porUtm = agruparOrigem(todos, "utm");
  confere("pela UTM: junta pelo texto que chegou, e o título é o anúncio da UTM", porUtm[0].titulo === "[Estático] Aliança 3mm" && porUtm.some((g) => g.titulo === "link_in_bio" && g.apoio === "ig / social") && porUtm.some((g) => g.titulo === "Chegada sem UTM"));

  const c = coberturaDaLista(todos);
  confere("cobertura: pagos, com chegada, de anúncio e com o anúncio exato", c.pagos === 5 && c.pagosComChegada === 4 && c.pagosDeAnuncio === 2 && c.pagosComCampanha === 2 && c.pagosComAnuncioExato === 1 && c.valorDeAnuncio === 700.1 && c.valorComAnuncioExato === 400.1);
  confere("a busca acha pelo número do item, que é como a tabela de campanhas manda para cá", filtrarOrigem(todos, "a1").length === 1 && filtrarOrigem(todos, "s2")[0].pedido === 902 && filtrarOrigem(todos, "g1")[0].pedido === 904);
  confere("a busca acha por pedido, por UTM e pelo nome casado, sem acento", filtrarOrigem(todos, "901").length === 1 && filtrarOrigem(todos, "estatico alianca").length === 1 && filtrarOrigem(todos, "link_in_bio").length === 1 && filtrarOrigem(todos, "conjunto unico")[0].pedido === 902 && filtrarOrigem(todos, "").length === 6);
}

console.log("\nVenda da loja por anúncio");
{
  const base = { campanha_id: null, conjunto_id: null, tipo: "vendas", ativo: true, impressoes: 1000, cliques: 50, cliques_todos: 60, visitas: 40, carrinhos: 5, checkouts: 3, compras: 2, valor: 3000, conversas: 0 };
  const arvore = diagnosticar(
    [
      { ...base, nivel: "campanha", id: "c1", nome: "Black alianças", gasto: 500 },
      { ...base, nivel: "conjunto", id: "j1", nome: "Noivos SP", campanha_id: "c1", gasto: 500 },
      { ...base, nivel: "anuncio", id: "a1", nome: "Vídeo 03", campanha_id: "c1", conjunto_id: "j1", gasto: 300 },
      { ...base, nivel: "anuncio", id: "a2", nome: "Carrossel 01", campanha_id: "c1", conjunto_id: "j1", gasto: 200, ativo: false },
    ] as Item[],
    "meta",
  );
  const vendas = vendasPorItem(
    [
      { plataforma: "meta", nivel: "anuncio", id: "a1", criados: 3, pagos: 2, valor: 1800 },
      { plataforma: "meta", nivel: "anuncio", id: "a2", criados: 2, pagos: 0, valor: 0 },
      { plataforma: "meta", nivel: "anuncio", id: "a9", criados: 1, pagos: 1, valor: 400 },
      { plataforma: "meta", nivel: "campanha", id: "c1", criados: 5, pagos: 2, valor: 1800 },
      { plataforma: "google", nivel: "campanha", id: "g1", criados: 4, pagos: 4, valor: 9000 },
    ],
    "meta",
  );
  confere("só entram os itens da plataforma pedida", Object.keys(vendas).length === 4 && !("campanha:g1" in vendas));
  const an = itensQueVenderam(arvore.campanhas, vendas, "anuncio");
  confere("ordem pelo valor pago, com o nome e o caminho", an.map((x) => x.id).join() === "a1,a9,a2" && an[0].nome === "Vídeo 03" && an[0].dentroDe === "Black alianças, Noivos SP");
  confere("volta é a venda paga da loja sobre o gasto do anúncio", an[0].volta === 6 && an[0].gasto === 300);
  confere("anúncio que vendeu sem gastar no período fica com o código", an[1].nome === "Código a9" && an[1].gasto === null && an[1].volta === null);
  confere("anúncio com pedido criado e nenhum pago aparece no fim", an[2].pagos === 0 && an[2].ativo === false);
  confere("campanha tem a própria lista", itensQueVenderam(arvore.campanhas, vendas, "campanha").map((x) => x.nome).join() === "Black alianças");

  const saudeVazia: SaudeDoColetor = { ultima_chegada: null, ultima_sessao: null, chegadas_24h: 0, chegadas_7d: 0, visitantes_7d: 0, com_codigo_de_anuncio_7d: 0, sessoes_7d: 0, pedidos_vistos_7d: 0, por_canal_7d: [] };
  const semNada = passosDoColetor(saudeVazia, null);
  confere("sem dado, nenhum passo aparece como feito", semNada.length === 4 && semNada.every((p) => !p.feito));
  const cobertura: Cobertura = { criados: 20, com_sessao: 0, ligados: 0, com_origem: 0, pagos: 12, pagos_com_origem: 0, pagos_com_anuncio: 0, valor_pago: 9000, valor_pago_com_origem: 0, valor_pago_com_anuncio: 0 };
  const soPortal = passosDoColetor({ ...saudeVazia, chegadas_7d: 340, visitantes_7d: 300 }, cobertura);
  confere("só o portal anotando: primeiro passo feito, e o último diz que depende do script na loja", soPortal[0].feito && !soPortal[1].feito && !soPortal[3].feito && soPortal[3].texto.includes("script na loja"));
  const naLoja = passosDoColetor({ ...saudeVazia, chegadas_7d: 340, visitantes_7d: 300, sessoes_7d: 15 }, cobertura);
  confere("script na loja e nenhum pedido ainda: explica os dois caminhos", !naLoja[3].feito && naLoja[3].texto.includes("página de compra") && naLoja[3].texto.includes("API de pedidos"));
  const visto = passosDoColetor({ ...saudeVazia, chegadas_7d: 340, visitantes_7d: 300, sessoes_7d: 15, pedidos_vistos_7d: 1 }, cobertura);
  confere("pedido visto na compra e ainda não importado: diz que liga na próxima importação", !visto[3].feito && visto[3].texto.startsWith("1 pedido foi visto") && visto[3].texto.includes("próxima importação"));
  const tudo = passosDoColetor({ ...saudeVazia, chegadas_7d: 900, visitantes_7d: 700, sessoes_7d: 650, com_codigo_de_anuncio_7d: 120 }, { ...cobertura, com_sessao: 18, ligados: 11 });
  confere("tudo ligado: os quatro passos feitos", tudo.every((p) => p.feito));
  confere("nenhuma frase dos passos com travessão", [...semNada, ...soPortal, ...naLoja, ...visto, ...tudo].every((p) => !/[—–]/.test(p.titulo + p.texto)));
}

console.log("\nEditar produto da loja pelo painel");
{
  // O formato é o de GET /products/:id na loja de testes, lido em 13/11/2026.
  const cru = { id: "93525", name: "Par de alianças de teste", price: "1499.90", promotional_price: "0.00", start_promotion: "0000-00-00", end_promotion: "0000-00-00", stock: "8", available: "1" };
  const atual = lerEstado(cru)!;
  confere("lê o produto da Tray no formato do painel", atual.preco === 1499.9 && atual.promocional === null && atual.promocaoDe === null && atual.estoque === 8 && atual.disponivel);
  confere("produto sem preço ou sem nome não é lido", lerEstado({ ...cru, price: "" }) === null && lerEstado({ ...cru, name: " " }) === null && lerEstado(null) === null);
  confere("data zerada e data impossível viram nulo", diaOuNulo("0000-00-00") === null && diaOuNulo("2026-02-30") === null && diaOuNulo("2026-11-27") === "2026-11-27");

  const semMudar = prepararEdicao(atual, { nome: atual.nome, estoque: 8 }, { podePreco: false });
  confere("o que não muda não vai para a Tray", semMudar.ok && semMudar.mudancas.length === 0 && Object.keys(semMudar.corpo).length === 0);

  const estoque = prepararEdicao(atual, { estoque: 3, nome: "  Par de alianças   de teste 4 mm " }, { podePreco: false });
  confere("gerente muda nome e estoque", estoque.ok && estoque.corpo.stock === 3 && estoque.corpo.name === "Par de alianças de teste 4 mm" && estoque.mudancas.length === 2);
  confere("gerente não muda preço", !prepararEdicao(atual, { preco: 1399.9 }, { podePreco: false }).ok);
  confere("gerente não cria promoção", !prepararEdicao(atual, { promocional: 999, promocaoDe: "2026-11-20", promocaoAte: "2026-11-30" }, { podePreco: false }).ok);

  const preco = prepararEdicao(atual, { preco: "1399,90" as unknown as number }, { podePreco: true });
  confere("administrador muda preço, com vírgula e duas casas", preco.ok && preco.corpo.price === "1399.90" && preco.mudancas[0].antes.includes("1.499,90") && preco.avisos.length === 0);
  const zeroAMais = prepararEdicao(atual, { preco: 14999 }, { podePreco: true });
  confere("mudança grande de preço vem com aviso", zeroAMais.ok && zeroAMais.avisos.some((a) => a.includes("sobe") && a.includes("zero")));
  confere("preço zero ou negativo é recusado", !prepararEdicao(atual, { preco: 0 }, { podePreco: true }).ok && !prepararEdicao(atual, { preco: -5 }, { podePreco: true }).ok);

  const promo = prepararEdicao(atual, { promocional: 1049.93, promocaoDe: "2026-11-20", promocaoAte: "2026-11-30" }, { podePreco: true });
  confere("promoção com as duas datas", promo.ok && promo.corpo.promotional_price === "1049.93" && promo.corpo.start_promotion === "2026-11-20" && promo.mudancas.length === 3);
  confere("promoção sem data é recusada", !prepararEdicao(atual, { promocional: 999 }, { podePreco: true }).ok);
  confere("promoção maior ou igual ao preço é recusada", !prepararEdicao(atual, { promocional: 1499.9, promocaoDe: "2026-11-20", promocaoAte: "2026-11-30" }, { podePreco: true }).ok);
  confere("promoção que termina antes de começar é recusada", !prepararEdicao(atual, { promocional: 999, promocaoDe: "2026-11-30", promocaoAte: "2026-11-20" }, { podePreco: true }).ok);
  const metade = prepararEdicao(atual, { promocional: 700, promocaoDe: "2026-11-20", promocaoAte: "2026-11-30" }, { podePreco: true });
  confere("desconto de metade ou mais vem com aviso", metade.ok && metade.avisos.some((a) => a.includes("53%")));

  const comPromo = lerEstado({ ...cru, promotional_price: "999.00", start_promotion: "2026-11-01", end_promotion: "2026-11-30" })!;
  const tirar = prepararEdicao(comPromo, { promocional: null }, { podePreco: true });
  confere("tirar a promoção leva as datas junto", tirar.ok && tirar.final.promocaoDe === null && tirar.corpo.promotional_price === "0.00" && tirar.corpo.start_promotion === "" && tirar.mudancas.length === 3);
  confere("baixar o preço abaixo da promoção é recusado", !prepararEdicao(comPromo, { preco: 900 }, { podePreco: true }).ok);

  const sair = prepararEdicao(atual, { disponivel: false }, { podePreco: false });
  confere("tirar da venda avisa que sai da vitrine", sair.ok && sair.corpo.available === 0 && sair.avisos.some((a) => a.includes("vitrine")));
  const zerado = prepararEdicao(atual, { estoque: 0 }, { podePreco: false });
  confere("disponível com estoque zero vem com aviso", zerado.ok && zerado.avisos.some((a) => a.includes("estoque zero")));
  confere("estoque quebrado ou negativo é recusado", !prepararEdicao(atual, { estoque: 2.5 }, { podePreco: false }).ok && !prepararEdicao(atual, { estoque: -1 }, { podePreco: false }).ok);
  confere("nome curto demais é recusado", !prepararEdicao(atual, { nome: "ab" }, { podePreco: false }).ok);

  confere("confere o que a Tray gravou de verdade", preco.ok && naoPegaram(preco.final, { ...preco.final, preco: 1499.9 }, ["preco"]).join() === "preco" && naoPegaram(preco.final, preco.final, ["preco"]).length === 0);
  const frases = [estoque, preco, zeroAMais, promo, metade, tirar, sair, zerado].flatMap((r) => (r.ok ? [...r.avisos, ...r.mudancas.map((m) => m.antes + m.depois)] : [r.erro]));
  confere("nenhuma frase com travessão", frases.every((f) => !/[—–]/.test(f)));

  // SEO, textos e catálogo: o formato é o de GET /products/:id lido em 18/11/2026 (dados inventados).
  const completo = {
    ...cru, title: "Par de alianças de teste", description: "<p>Descri&ccedil;&atilde;o\r\n longa</p>  ", description_small: "Resumo da peça",
    metatag: [{ type: "description", content: "Resumo da peça" }, { type: "keywords", content: "aliança, prata" }, { type: "title", content: "Par de alianças de teste" }],
    brand: "JK ALIANÇAS", model: "Elegance", reference: "JK9015A", weight: "3", length: "27", width: "18", height: "10", category_id: "7", related_categories: ["53", "7", "235"],
    availability: "Disponível em 2 dias úteis", availability_days: "2", minimum_stock: "0", warranty: "", video: "https://www.youtube.com/embed/x", ean: "", ncm: "", hot: "0", release: "0", included_items: "Estojo<br />\nCertificado", additional_message: "",
  };
  const seo = lerEstado(completo)!;
  confere("lê título, metatags e textos", seo.titulo === "Par de alianças de teste" && seo.resumo === "Resumo da peça" && seo.palavrasChave === "aliança, prata" && seo.descricao === "<p>Descri&ccedil;&atilde;o\n longa</p>");
  confere("lê categorias em ordem, medidas e prazo", seo.categoria === "7" && seo.outrasCategorias.join() === "7,53,235" && seo.peso === 3 && seo.altura === 10 && seo.prazoDias === 2 && !seo.destaque);
  confere("produto antigo, sem os campos novos, ainda é lido", atual.titulo === "" && atual.peso === null && atual.categoria === null && atual.outrasCategorias.length === 0);

  const intocado = prepararEdicao(seo, { ...seo, descricao: "  <p>Descri&ccedil;&atilde;o\r\n longa</p>\n", outrasCategorias: ["235", "53", "7"] }, { podePreco: false });
  confere("mandar o formulário inteiro sem mexer não muda nada", intocado.ok && intocado.mudancas.length === 0 && Object.keys(intocado.corpo).length === 0);
  confere("produto sem peso, com o campo vazio, não é recusado", prepararEdicao(atual, { peso: null, comprimento: null, categoria: null }, { podePreco: false }).ok);

  const titulo = prepararEdicao(seo, { titulo: "Par de Alianças de Namoro em Prata 950 Elegance 2mm com Anel Solitário de Brinde" }, { podePreco: false });
  confere("gerente muda o título do Google, e título longo vem com aviso", titulo.ok && titulo.corpo.title === "Par de Alianças de Namoro em Prata 950 Elegance 2mm com Anel Solitário de Brinde" && !("metatag" in titulo.corpo) && titulo.avisos.some((a) => a.includes("65")));

  const resumo = prepararEdicao(seo, { resumo: "Resumo novo da peça" }, { podePreco: false });
  confere("descrição curta vai sozinha, sem metatag de descrição (na Tray é o mesmo campo)", resumo.ok && resumo.corpo.description_small === "Resumo novo da peça" && !("metatag" in resumo.corpo));
  confere("descrição curta curta demais para o Google vem com aviso", resumo.ok && resumo.avisos.some((a) => a.includes("70")));
  const chaves = prepararEdicao(seo, { palavrasChave: "" }, { podePreco: false });
  confere("apagar as palavras-chave manda só a metatag delas, vazia", chaves.ok && JSON.stringify(chaves.corpo) === '{"metatag":[{"type":"keywords","content":""}]}');

  const cortou = prepararEdicao({ ...seo, descricao: "x".repeat(2000) }, { descricao: "x".repeat(300) }, { podePreco: false });
  confere("descrição que perde mais da metade vem com aviso", cortou.ok && cortou.avisos.some((a) => a.includes("2.000") && a.includes("300")));
  confere("descrição longa aparece resumida na conferência", cortou.ok && cortou.mudancas[0].antes.startsWith("2.000 caracteres"));
  confere("travessão em texto novo vem com aviso", (() => { const r = prepararEdicao(seo, { resumo: "Peça linda — de prata" }, { podePreco: false }); return r.ok && r.avisos.some((a) => a.includes("travessão")); })());

  const categorias = prepararEdicao(seo, { categoria: "53", outrasCategorias: ["53", "7"] }, { podePreco: false });
  confere("troca de categoria vai como a Tray pede, e avisa da que saiu", categorias.ok && categorias.corpo.category_id === "53" && (categorias.corpo.related_categories as string[]).join() === "7,53" && categorias.avisos.some((a) => a.includes("235")));
  confere("categoria principal não pode ficar vazia", !prepararEdicao(seo, { categoria: null }, { podePreco: false }).ok);
  confere("categoria que não é número é recusada", !prepararEdicao(seo, { outrasCategorias: ["abc"] }, { podePreco: false }).ok);

  const envio = prepararEdicao(seo, { peso: 4, comprimento: 30, prazo: "Disponível em 3 dias úteis", prazoDias: 3 }, { podePreco: false });
  confere("peso, medida e prazo vão em texto", envio.ok && envio.corpo.weight === "4" && envio.corpo.length === "30" && envio.corpo.availability_days === "3" && envio.corpo.availability === "Disponível em 3 dias úteis");
  confere("peso zero ou com decimal é recusado (a Tray recusa)", !prepararEdicao(seo, { peso: 0 }, { podePreco: false }).ok && !prepararEdicao(seo, { peso: 2.5 }, { podePreco: false }).ok);
  confere("medida com decimal é recusada (a Tray arredonda calada)", !prepararEdicao(seo, { comprimento: 10.5 }, { podePreco: false }).ok);
  confere("peso que existia não pode ser apagado", !prepararEdicao(seo, { peso: null }, { podePreco: false }).ok);

  const semVideo = prepararEdicao(seo, { video: "" }, { podePreco: false });
  confere("apagar o vídeo manda um espaço (vazio a Tray ignora)", semVideo.ok && semVideo.corpo.video === " ");
  confere("vídeo sem https é recusado", !prepararEdicao(seo, { video: "youtube.com/x" }, { podePreco: false }).ok);
  confere("EAN e NCM com número errado são recusados", !prepararEdicao(seo, { ean: "123" }, { podePreco: false }).ok && !prepararEdicao(seo, { ncm: "7113" }, { podePreco: false }).ok);
  confere("EAN esquisito que já estava na loja não trava o resto", prepararEdicao({ ...seo, ean: "123" }, { ean: "123", modelo: "Outro" }, { podePreco: false }).ok);
  const ncm = prepararEdicao(seo, { ncm: "7113.11.00", destaque: true }, { podePreco: false });
  confere("NCM com ponto vai sem ponto, e destaque vai como 1", ncm.ok && ncm.corpo.ncm === "71131100" && ncm.corpo.hot === 1);

  confere("lista de categorias que voltou diferente é pega na releitura", categorias.ok && naoPegaram(categorias.final, { ...categorias.final, outrasCategorias: ["7"] }, ["outrasCategorias"]).join() === "outrasCategorias");
  confere("causas da Tray por campo viram frase", causasDaTray({ causes: { Product: { weight: ["Informe o peso do produto."] } } }).join() === "Informe o peso do produto." && causasDaTray({ causes: ["a", "b"] }).join() === "a,b" && causasDaTray(null).length === 0);
  const novas = [titulo, resumo, chaves, cortou, categorias, envio, semVideo, ncm].flatMap((r) => (r.ok ? [...r.avisos, ...r.mudancas.map((m) => m.rotulo + m.antes + m.depois)] : [r.erro]));
  confere("nenhuma frase dos campos novos com travessão", novas.every((f) => !/[—–]/.test(f)));
}

console.log("\nFotos do produto na loja");
{
  const tray = (posicao: number, md5: string) => `https://images.tcdn.com.br/img/img_prod/1501140/produto_de_teste_93525_${posicao}_${md5}.jpg`;
  const A = "a".repeat(32), B = "b".repeat(32), C = "c".repeat(32), N1 = "1".repeat(32), N2 = "2".repeat(32), N3 = "3".repeat(32);
  const cru = { ProductImage: [A, B, C, "d".repeat(32)].map((m, i) => ({ http: tray(i + 1, m).replace("https:", "http:"), https: tray(i + 1, m), thumbs: { "90": { https: `${tray(i + 1, m)}?90` }, "180": { https: `${tray(i + 1, m)}?180` } } })) };
  const atuais = lerImagens(cru);
  confere("lê as fotos da loja na ordem, com a miniatura de 180", atuais.length === 4 && atuais[0].url === tray(1, A) && atuais[0].miniatura.endsWith("?180"));
  confere("produto sem foto e resposta sem a lista viram fila vazia", lerImagens({}).length === 0 && lerImagens(null).length === 0 && lerImagens({ ProductImage: [{}] }).length === 0);
  confere("o código no fim do nome é o MD5 do arquivo", codigoDaImagem(tray(1, A)) === A && codigoDaImagem("https://x.supabase.co/foto.jpg") === null && codigoDaImagem(null) === null);

  const base = "https://jtteytvzxplnpqgzmqdq.supabase.co/storage/v1/object/public/media/produtos/1637/";
  const foto = (tipo: FotoNova["tipo"], md5: string | null, bytes: number | null = 400_000): FotoNova => ({ id: `f-${tipo}`, tipo, url: `${base}alianca-${tipo}-1.jpg`, caminho: `produtos/1637/alianca-${tipo}-1.jpg`, bytes, largura: 2000, altura: 2000, md5 });

  const tres = prepararFotos(atuais, [foto("uso", N3), foto("produto", N1), foto("face", N2)]);
  confere("três fotos novas entram nas posições 1, 2 e 3, nessa ordem", tres.ok && tres.trocas.map((t) => `${t.tipo}:${t.ficaEm}`).join() === "produto:1,face:2,uso:3");
  confere("cada troca diz a foto que sai da loja", tres.ok && tres.trocas[0].antes?.url === tray(1, A) && tres.trocas[2].antes?.url === tray(3, C));
  confere("o aviso conta quantas fotos saem", tres.ok && tres.avisos.some((a) => a.startsWith("As 3 fotos")));
  confere("o corpo usa a posição pedida", tres.ok && Object.keys(corpoDasFotos(tres.trocas)).join() === "picture_source_1,picture_source_2,picture_source_3");

  const semFoto = prepararFotos([], [foto("uso", N3), foto("face", N2)]);
  confere("produto sem foto: as novas entram na fila pela ordem, e não na posição pedida", semFoto.ok && semFoto.trocas.map((t) => `${t.tipo}:${t.ficaEm}`).join() === "face:1,uso:2" && semFoto.trocas.every((t) => t.antes === null));
  confere("avisa quando a foto que não é de produto vira a principal", semFoto.ok && semFoto.avisos.some((a) => a.includes("face vira a foto principal")));
  const umaSo = prepararFotos(atuais.slice(0, 1), [foto("produto", N1), foto("uso", N3)]);
  confere("produto com uma foto: produto troca a 1 e uso entra na 2", umaSo.ok && umaSo.trocas.map((t) => `${t.tipo}:${t.ficaEm}:${t.antes ? "troca" : "acrescenta"}`).join() === "produto:1:troca,uso:2:acrescenta" && umaSo.avisos.some((a) => a.includes("entra na posição 2, e não na 3")));

  const repetida = prepararFotos(atuais, [foto("produto", A), foto("face", N2)]);
  confere("foto que a loja já mostra naquele lugar não vai de novo", repetida.ok && repetida.trocas[0].jaEsta && !repetida.trocas[1].jaEsta && Object.keys(corpoDasFotos(repetida.trocas)).join() === "picture_source_2");
  confere("a foto que já está não conta como foto que sai", repetida.ok && repetida.avisos.some((a) => a.startsWith("A foto que a loja mostra hoje nessa posição sai")) && repetida.avisos.some((a) => a.includes("só recebe a baixa")));

  const grande = prepararFotos(atuais, [foto("face", N2, TETO_DE_BYTES + 1), foto("uso", N3, TETO_DE_BYTES)]);
  confere("foto acima do teto vai em cópia leve, e a pessoa é avisada", grande.ok && grande.trocas[0].reduzir && !grande.trocas[1].reduzir && grande.avisos.some((a) => a.includes("cópia mais leve")));
  confere("sem saber o tamanho, o servidor confere antes de mandar", (() => { const r = prepararFotos(atuais, [foto("uso", N3, null)]); return r.ok && r.trocas[0].reduzir; })());
  confere("duas do mesmo tipo: vale a primeira, que é a mais nova", (() => { const r = prepararFotos(atuais, [foto("face", N2), { ...foto("face", N3), id: "velha" }]); return r.ok && r.trocas.length === 1 && r.trocas[0].fotoId === "f-face"; })());
  confere("sem foto aprovada não há o que levar", !prepararFotos(atuais, []).ok);
  confere("foto maior que 2000 px é recusada antes de ir", !prepararFotos(atuais, [{ ...foto("uso", N3), largura: 2400 }]).ok);
  confere("endereço com espaço, acento ou sem extensão de imagem é recusado", enderecoAceito(`${base}alianca-uso-1.jpg`) && !enderecoAceito(`${base}aliança uso.jpg`) && !enderecoAceito(`${base}foto.webp`) && !enderecoAceito("http://x.com/a.jpg") && !prepararFotos(atuais, [{ ...foto("uso", N3), url: `${base}aliança.jpg` }]).ok);

  if (tres.ok) {
    const depoisCerto = lerImagens({ ProductImage: [N1, N2, N3, "d".repeat(32)].map((m, i) => ({ https: tray(i + 1, m) })) });
    confere("entrou quando o arquivo no lugar tem o MD5 da foto", fotosQueNaoEntraram(atuais, depoisCerto, tres.trocas).length === 0);
    const faltaUma = lerImagens({ ProductImage: [N1, B, N3, "d".repeat(32)].map((m, i) => ({ https: tray(i + 1, m) })) });
    confere("a foto que a Tray descartou em silêncio aparece como pendente", fotosQueNaoEntraram(atuais, faltaUma, tres.trocas).map((t) => t.tipo).join() === "face");
    const outraNoLugar = lerImagens({ ProductImage: ["e".repeat(32), N2, N3].map((m, i) => ({ https: tray(i + 1, m) })) });
    confere("endereço que mudou para OUTRA foto não conta como entrada", fotosQueNaoEntraram(atuais, outraNoLugar, tres.trocas).map((t) => t.tipo).join() === "produto");
    confere("fila que encolheu deixa a foto do fim como pendente", fotosQueNaoEntraram(atuais, depoisCerto.slice(0, 2), tres.trocas).map((t) => t.tipo).join() === "uso");
  }
  const semMd5 = prepararFotos(atuais, [foto("produto", null)]);
  if (semMd5.ok) {
    confere("sem MD5 vale a prova mais fraca: o endereço do lugar mudou", fotosQueNaoEntraram(atuais, atuais, semMd5.trocas).length === 1 && fotosQueNaoEntraram(atuais, lerImagens({ ProductImage: [{ https: tray(1, N1) }] }), semMd5.trocas).length === 0);
  }
  const frases = [tres, semFoto, umaSo, repetida, grande, prepararFotos(atuais, [])].flatMap((r) => (r.ok ? r.avisos : [r.erro]));
  confere("nenhuma frase das fotos com travessão", frases.every((f) => !/[—–]/.test(f)));
}

console.log("\nTabela de campanhas e anúncios");
{
  const base = { campanha_id: null, conjunto_id: null, tipo: "vendas", ativo: true, cliques_todos: null, conversas: null } as const;
  const itens: Item[] = [
    { ...base, nivel: "campanha", id: "c1", nome: "Prata", gasto: 1000, impressoes: 50000, cliques: 1000, visitas: 800, carrinhos: 120, checkouts: 50, compras: 20, valor: 6000 },
    { ...base, nivel: "campanha", id: "c2", nome: "Ouro", gasto: 1000, impressoes: 40000, cliques: 600, visitas: 500, carrinhos: 30, checkouts: 10, compras: 2, valor: 900 },
    { ...base, nivel: "conjunto", id: "s1", nome: "Mulheres", campanha_id: "c1", gasto: 1000, impressoes: 50000, cliques: 1000, visitas: 800, carrinhos: 120, checkouts: 50, compras: 20, valor: 6000 },
    { ...base, nivel: "anuncio", id: "a1", nome: "Carrossel", campanha_id: "c1", conjunto_id: "s1", gasto: 700, impressoes: 30000, cliques: 700, visitas: 560, carrinhos: 90, checkouts: 40, compras: 16, valor: 4800 },
    { ...base, nivel: "anuncio", id: "a2", nome: "Vídeo", campanha_id: "c1", conjunto_id: "s1", ativo: false, gasto: 300, impressoes: 20000, cliques: 300, visitas: 240, carrinhos: 30, checkouts: 10, compras: 4, valor: 1200 },
  ];
  const d = diagnosticar(itens, "meta");
  const linhas = achatar(d.campanhas, { "campanha:c1": { criados: 10, pagos: 8, valor: 4000 }, "anuncio:a1": { criados: 6, pagos: 5, valor: 2800 } });
  const comImpostoNaLinha = achatar(d.campanhas, { "campanha:c1": { criados: 10, pagos: 8, valor: 4000 } }, {}, 0.138).find((l) => l.nivel === "campanha" && l.id === "c1")!;
  const semImpostoNaLinha = linhas.find((l) => l.nivel === "campanha" && l.id === "c1")!;
  confere("linha de campanha: a volta da loja divide pelo gasto com o imposto da fatura", comImpostoNaLinha.voltaDaLoja === Math.round((4000 / (semImpostoNaLinha.gasto * 1.138)) * 100) / 100 && comImpostoNaLinha.gasto === semImpostoNaLinha.gasto, JSON.stringify([comImpostoNaLinha.voltaDaLoja, semImpostoNaLinha.voltaDaLoja]));

  confere("a árvore vira uma linha por item, nos três níveis", linhas.length === 5 && linhas.filter((l) => l.nivel === "anuncio").length === 2);
  const a1 = linhas.find((l) => l.id === "a1")!;
  confere("o anúncio sabe em que campanha e conjunto está", a1.campanha === "Prata" && a1.conjunto === "Mulheres" && a1.campanhaId === "c1" && a1.conjuntoId === "s1");
  confere("a venda paga da loja entra na linha, com a volta por real", a1.loja?.pagos === 5 && a1.voltaDaLoja === 4);
  confere("item sem pedido ligado fica sem volta da loja, não com zero", linhas.find((l) => l.id === "a2")!.voltaDaLoja === null);
  confere("a campanha conta os conjuntos que tem", linhas.find((l) => l.id === "c1")!.filhos === 1 && a1.filhos === 0);

  const empate = voltaParaEmpatar();
  confere("volta da loja: verde do empate para cima", tomDaVoltaDaLoja(empate, empate) === "bom" && tomDaVoltaDaLoja(5, empate) === "bom");
  confere("volta da loja: vermelha abaixo de 1", tomDaVoltaDaLoja(0.99, empate) === "ruim" && tomDaVoltaDaLoja(0, empate) === "ruim");
  confere("volta da loja: âmbar entre 1 e o empate", tomDaVoltaDaLoja(1, empate) === "atencao" && tomDaVoltaDaLoja(3.2, empate) === "atencao");
  confere("volta da loja: sem dado não ganha cor", tomDaVoltaDaLoja(null, empate) === "neutro");
  confere("volta da plataforma: compara com a média da conta", tomContraAMedia(6, 4, 0.2) === "bom" && tomContraAMedia(2, 4, 0.2) === "ruim" && tomContraAMedia(4.5, 4, 0.2) === "neutro");
  confere("volta da plataforma: item pequeno demais fica sem cor", tomContraAMedia(9, 4, 0.001) === "neutro" && tomContraAMedia(9, null, 0.2) === "neutro");
  confere("volta da plataforma: só campanha de venda ganha cor", tomDaVoltaDaPlataforma({ objetivo: "venda", retorno: 1, gasto: 500 }, 4, 1000) === "ruim" && tomDaVoltaDaPlataforma({ objetivo: "clique", retorno: 0.15, gasto: 500 }, 4, 1000) === "neutro" && tomDaVoltaDaPlataforma({ objetivo: "conversa", retorno: 9, gasto: 500 }, 4, 1000) === "neutro");
  confere("veredito sem opinião não pinta", tomDoVeredito("na_media") === "neutro" && tomDoVeredito("sem_dado") === "neutro" && tomDoVeredito("ruim") === "ruim");

  const anuncios = linhas.filter((l) => l.nivel === "anuncio");
  confere("ordena pelo gasto, maior primeiro", ordenar(anuncios, "gasto", "desc")[0].id === "a1" && ordenar(anuncios, "gasto", "asc")[0].id === "a2");
  confere("ordena pelo resultado da UTM, e item sem pedido ligado fica no fim", ordenar(anuncios, "lojaPagos", "desc")[0].id === "a1" && ordenar(anuncios, "lojaPagos", "asc")[1].id === "a2");
  confere("linha sem valor na coluna vai para o fim nos dois sentidos", ordenar(anuncios, "voltaDaLoja", "desc")[1].id === "a2" && ordenar(anuncios, "voltaDaLoja", "asc")[1].id === "a2");
  confere("ordenar não mexe na lista original", anuncios[0].id === "a1" && ordenar(anuncios, "nome", "desc")[0].id === "a2" && anuncios[0].id === "a1");
  const t = somar(linhas.filter((l) => l.nivel === "campanha"));
  confere("o total soma gasto, compras e a venda da loja", t.itens === 2 && t.gasto === 2000 && t.compras === 22 && t.valor === 6900 && t.lojaValor === 4000 && t.lojaPagos === 8);
}

console.log("\nCores de estado do painel");
{
  confere("cancelamento do período: de 30% para cima é ruim, como nos sinais", tomDoCancelamento(30, 100) === "ruim" && tomDoCancelamento(57, 167) === "ruim");
  confere("cancelamento do período: entre 20% e 30% é atenção", tomDoCancelamento(22, 100) === "atencao");
  confere("cancelamento do período: abaixo de 20% não ganha cor", tomDoCancelamento(19, 100) === "neutro" && tomDoCancelamento(0, 50) === "neutro");
  confere("cancelamento do período: com menos de 20 pedidos não há cor", tomDoCancelamento(10, 19) === "neutro" && tomDoCancelamento(10, 20) === "ruim");
  confere("meio de pagamento: de 80% para cima é ruim (boleto 7 de 7)", tomDoMeioDePagamento(7, 7) === "ruim" && tomDoMeioDePagamento(8, 10) === "ruim");
  confere("meio de pagamento: de 30% para cima é atenção (cartão 34 de 93)", tomDoMeioDePagamento(34, 93) === "atencao" && tomDoMeioDePagamento(3, 10) === "atencao");
  confere("meio de pagamento: Pix com 22% não ganha cor", tomDoMeioDePagamento(15, 67) === "neutro");
  confere("meio de pagamento: 1 de 1 cancelado não quer dizer nada", tomDoMeioDePagamento(1, 1) === "neutro" && tomDoMeioDePagamento(4, 4) === "neutro");

  const empate = voltaParaEmpatar();
  const real = tomDaFaixaDeVolta(1.58, 4.04, empate);
  confere("faixa de volta: verdade no meio da faixa não ganha cor", real.minimo === "neutro" && real.maximo === "neutro");
  confere("faixa de volta: até o mínimo passa do empate, verde", tomDaFaixaDeVolta(3.5, 6, empate).minimo === "bom" && tomDaFaixaDeVolta(empate, 6, empate).minimo === "bom");
  confere("faixa de volta: nem o máximo chega a 1, vermelho", tomDaFaixaDeVolta(0.2, 0.9, empate).maximo === "ruim" && tomDaFaixaDeVolta(0.2, 0.9, empate).minimo === "neutro");
  confere("faixa de volta: nem o máximo chega ao empate, âmbar", tomDaFaixaDeVolta(0.7, 2.5, empate).maximo === "atencao");
  confere("faixa de volta: sem gasto não há cor", tomDaFaixaDeVolta(null, null, empate).minimo === "neutro" && tomDaFaixaDeVolta(null, null, empate).maximo === "neutro");
  confere("cada tom tem texto e fundo, e o neutro é branco", ["bom", "atencao", "ruim"].every((t) => /^#[0-9a-f]{6}$/.test(COR_DO_TOM[t as "bom"].texto) && /^#[0-9a-f]{6}$/.test(COR_DO_TOM[t as "bom"].fundo)) && COR_DO_TOM.neutro.fundo === "#fff");
}

console.log("\nFila da fábrica");
{
  const info = "Numeração - Aro 01: 16<br />Numeração - Aro 02: 14<br />Modelo de Gravação: 1. Gravação Laser<br />Escolha seu Anel: 4. Anel Forever<br />Numeração Anel Solitário: 16<br />Escolha a sua caixinha: 1. Caixinha Padrão<br />Gravação - Aro 01: Paulo victor<br />Gravação - Aro 02: Sofia &amp; eu<br />";
  const e = lerEspecificacoes(info);
  confere("abre o campo da loja em linhas, uma por informação", e.length === 8);
  confere("separa a numeração de cada aro", e.filter((x) => x.tipo === "aro").map((x) => `${x.rotulo}=${x.valor}`).join("|") === "Numeração - Aro 01=16|Numeração - Aro 02=14|Numeração Anel Solitário=16");
  confere("separa o texto que vai gravado, como o cliente escreveu", e.filter((x) => x.tipo === "gravar").map((x) => x.valor).join("|") === "Paulo victor|Sofia & eu");
  confere("o modelo de gravação não é texto a gravar", e.find((x) => x.rotulo === "Modelo de Gravação")?.tipo === "outro");
  confere("o número da opção sai das escolhas de lista", e.find((x) => x.rotulo === "Modelo de Gravação")?.valor === "Gravação Laser" && e.find((x) => x.rotulo === "Escolha a sua caixinha")?.valor === "Caixinha Padrão");
  confere("texto a gravar que começa com número fica inteiro", lerEspecificacoes("Gravação - Aro 01: 12. 03. 2026")[0].valor === "12. 03. 2026" && lerEspecificacoes("Numeração - Aro 01: 8.5")[0].valor === "8.5");
  confere("campo vazio, linha sem valor e linha sem dois pontos não quebram", lerEspecificacoes(null).length === 0 && lerEspecificacoes("Gravação - Aro 01: <br />").length === 0 && lerEspecificacoes("embrulhar para presente")[0].rotulo === "Observação");
  confere("quebra de linha comum também separa", lerEspecificacoes("Numeração - Aro 01: 16\nNumeração - Aro 02: 18").length === 2);

  const E = ETAPAS_DE_FABRICA;
  confere("as etapas andam na ordem e param nas pontas", proximaEtapa(E, "a_produzir") === "separacao" && proximaEtapa(E, "pronto") === "enviado" && proximaEtapa(E, "enviado") === null && etapaAnterior(E, "a_produzir") === null && etapaAnterior(E, "enviado") === "pronto");
  const semGravacao = E.map((e) => (e.chave === "gravacao" ? { ...e, ativa: false } : e));
  confere("etapa desligada é pulada no avançar", proximaEtapa(semGravacao, "em_producao") === "embalar" && etapaAnterior(semGravacao, "embalar") === "em_producao");
  confere("Entregue, desligada, não vem depois de Enviado", proximaEtapa(E, "enviado") === null && proximaEtapa(E.map((e) => ({ ...e, ativa: true })), "enviado") === null);
  confere("chave de etapa: formato de texto, não lista fechada", lerEtapa("pronto") === "pronto" && lerEtapa("cravacao") === "cravacao" && lerEtapa("Cancelado") === null && lerEtapa("1x") === null && lerEtapa(undefined) === null);
  confere("o nome da etapa sai da lista, e etapa nova cai no nome da chave", nomeDaEtapa("a_produzir") === "Chegou pedido" && nomeDaEtapa("pronto") === "Enviar" && nomeDaEtapa("polimento_extra") === "Polimento extra" && nomeDaEtapa("cravacao", [{ chave: "cravacao", nome: "Cravação", frase: null, cor: "#000000", ativa: true, papel: "meio" }]) === "Cravação");
  confere("o botão diz para onde leva", acaoPara(E[1]) === "Levar para Separação" && acaoPara(E[0]) === "Voltar para o começo" && acaoPara(E[7]) === "Marcar como enviado");
  confere("lista do banco quebrada ou sem entrada vira a de fábrica", lerEtapas(null) === ETAPAS_DE_FABRICA && lerEtapas([{ chave: "x_y", nome: "X" }]) === ETAPAS_DE_FABRICA && lerEtapas([{ chave: "a_produzir", nome: "Chegou", papel: "entrada", cor: "#ABCDEF" }, { chave: "BAD", nome: "Ruim" }]).length === 1);
  confere("cor inválida do banco cai na cinza", lerEtapas([{ chave: "a_produzir", nome: "Chegou", papel: "entrada", cor: "vermelho" }])[0].cor === "#5b6472");
  confere("tipo e prioridade desconhecidos caem no padrão", lerTipo("troca") === "troca" && lerTipo("xpto") === "venda_nova" && lerPrioridade("motoboy") === "motoboy" && lerPrioridade(null) === "normal");

  // A data interna da fábrica: a regra que o sistema do Daniel aplica.
  confere("pedido normal: a fábrica termina 3 dias antes do prazo", dataInterna("2026-11-24", "normal") === "2026-11-21" && dataInterna("2026-12-02", "normal") === "2026-11-29");
  confere("urgente e motoboy: a fábrica termina no próprio prazo", dataInterna("2026-11-24", "urgente") === "2026-11-24" && dataInterna("2026-11-24", "motoboy") === "2026-11-24");
  confere("sem prazo, sem data interna", dataInterna(null, "normal") === null && dataInterna("24/11/2026", "normal") === null);
  const sit = (prazo: string | null, hoje: string, prioridade: "normal" | "urgente" = "normal", etapa = "em_producao") => situacaoDoPrazo({ prazo, prioridade, etapa }, hoje);
  confere("prazo longe: neutro, com a data da fábrica", sit("2026-11-30", "2026-11-20")?.tom === "neutro" && sit("2026-11-30", "2026-11-20")?.palavra === "Fábrica até 27/11");
  confere("chegou a data da fábrica: atenção", sit("2026-11-30", "2026-11-27")?.tom === "atencao" && sit("2026-11-30", "2026-11-30")?.palavra === "Prazo é hoje");
  confere("passou do prazo: vermelho", sit("2026-11-20", "2026-11-21")?.tom === "ruim" && sit("2026-11-20", "2026-11-21")?.palavra === "Passou do prazo, 20/11");
  confere("sem prazo ou já enviado, a régua é a espera", sit(null, "2026-11-21") === null && sit("2026-11-01", "2026-11-21", "normal", "enviado") === null);
  const base = { pedido: 1, dia: "2026-11-10", cliente: null, cidade: null, entrega: null, rastreio: null, nota: null, pecas: [] as { nome: string; referencia: string | null; info: string | null }[] };
  confere("atrasado: pelo prazo quando há, pela espera quando não há",
    atrasado({ ...base, etapa: "em_producao", prazo: "2026-11-30" }, "2026-11-20") === false
    && atrasado({ ...base, etapa: "em_producao", prazo: null }, "2026-11-20") === true
    && atrasado({ ...base, etapa: "em_producao", prazo: "2026-11-15" }, "2026-11-16") === true);
  const ordem = ordenarFila([
    { ...base, pedido: 1, etapa: "a_produzir", dia: "2026-11-01" },
    { ...base, pedido: 2, etapa: "a_produzir", dia: "2026-11-15", prioridade: "urgente" as const },
    { ...base, pedido: 3, etapa: "a_produzir", dia: "2026-11-14", prazo: "2026-11-03" }, // data interna 31/10, antes da chegada do 1,
    { ...base, pedido: 4, etapa: "a_produzir", dia: "2026-11-16", prioridade: "motoboy" as const },
  ]).map((p) => p.pedido).join(",");
  confere("ordem da bancada: motoboy, urgente, depois a data interna mais perto", ordem === "4,2,3,1", ordem);
  // O quadro da fábrica (cartão 62).
  const t = (ref: string, etapa: string, extra: Record<string, unknown> = {}) => ({ ...base, ref, pedido: Number(ref), etapa, etapaEm: null as string | null, ...extra });
  const quadro = colunasDoQuadro(E, [
    t("1", "a_produzir"), t("2", "a_produzir", { prioridade: "urgente" }), t("3", "gravacao"),
    t("4", "enviado", { etapaEm: "2026-11-20T15:00:00Z" }), t("5", "enviado", { etapaEm: "2026-11-19T15:00:00Z" }), t("6", "enviado", { etapaEm: "2026-11-20T18:00:00Z" }), t("7", "enviado"),
  ], "2026-11-20");
  confere("o quadro tem uma coluna por etapa ligada, sem Entregue", quadro.map((c) => c.etapa.chave).join(",") === "a_produzir,separacao,em_producao,gravacao,embalar,verificar,pronto,enviado");
  confere("no quadro, urgente vem primeiro", quadro[0].trabalhos.map((x) => x.ref).join(",") === "2,1");
  confere("Enviado mostra só os de hoje, o mais recente em cima", quadro[7].trabalhos.map((x) => x.ref).join(",") === "6,4");
  confere("a estação limita as colunas", colunasDoQuadro(E, [t("3", "gravacao")], "2026-11-20", ["gravacao"]).length === 1);
  confere("o dia de São Paulo vira à meia-noite de lá, não à de Londres", diaEmSaoPaulo("2026-11-21T02:30:00Z") === "2026-11-20" && diaEmSaoPaulo("2026-11-21T03:30:00Z") === "2026-11-21");
  const agora = Date.parse("2026-11-20T15:00:00Z");
  confere("o tempo na etapa, curto", tempoNaEtapa("2026-11-20T14:59:30Z", agora) === "agora" && tempoNaEtapa("2026-11-20T14:48:00Z", agora) === "12 min" && tempoNaEtapa("2026-11-20T12:00:00Z", agora) === "3 h" && tempoNaEtapa("2026-11-18T12:00:00Z", agora) === "2 dias" && tempoNaEtapa(null, agora) === null);
  confere("a estação do endereço só aceita etapa ligada", lerEstacao("gravacao,embalar,gravacao", E).join(",") === "gravacao,embalar" && lerEstacao("entregue,XX,../a", E).length === 0 && lerEstacao(null, E).length === 0);
  // O que dizer ao cliente (cartão 63).
  confere("a frase diz a etapa, com o primeiro nome e o pedido", fraseParaOCliente({ cliente: "MARIA silva", pedido: 11389, etapa: "gravacao", nomeDaEtapa: "Gravação", rastreio: null }) === "Oi, Maria! Seu pedido 11389 está na gravação.");
  confere("enviado leva o rastreio; etapa nova usa o nome dela", fraseParaOCliente({ cliente: null, pedido: 7, etapa: "enviado", nomeDaEtapa: "Enviado", rastreio: "AA1BR" }) === "Oi! Seu pedido 7 já saiu da nossa fábrica. O código de rastreio é AA1BR."
    && fraseParaOCliente({ cliente: "Ana", pedido: null, etapa: "cravacao", nomeDaEtapa: "Cravação", rastreio: null }) === "Oi, Ana! Seu pedido está na etapa de cravação.");
  confere("alteração aberta é a sem ciência", alteracoesAbertas([{ cienteEm: null }, { cienteEm: "2026-11-20T10:00:00Z" }]).length === 1);
  confere("duração curta", duracaoCurta(30) === "1 min" && duracaoCurta(2400) === "40 min" && duracaoCurta(5 * 3600) === "5 h" && duracaoCurta(2.5 * 86400) === "2,5 dias" && duracaoCurta(2 * 86400) === "2 dias" && duracaoCurta(null) === "sem medida");
  confere("parte do retrabalho", parteDoRetrabalho(3, 40) === 8 && parteDoRetrabalho(0, 0) === null);
  // Garantia digital (cartão 65).
  confere("código da garantia: sem I, O, 0 e 1, aceita minúscula e espaço", lerCodigo("wpawr 4xmrw") === "WPAWR4XMRW" && lerCodigo("WPAWR4XMR0") === null && lerCodigo("ABCDEFGHI2") === null && lerCodigo(null) === null);
  confere("código em dois blocos", codigoEmBlocos("WPAWR4XMRW") === "WPAWR 4XMRW");
  confere("data do formulário vira a da ficha", dataDoFormulario("15/03") === "03-15" && dataDoFormulario("5/3/1995") === "1995-03-05" && dataDoFormulario("29/02") === "02-29" && dataDoFormulario("29/02/2023") === null && dataDoFormulario("31/04") === null && dataDoFormulario("13/13") === null && dataDoFormulario("ontem") === null);
  confere("data da ficha volta para quem lê", dataParaLer("03-15") === "15/03" && dataParaLer("1995-03-05") === "05/03/1995" && dataParaLer(null) === "");
  confere("quatro dígitos", digitosValidos("0123") && !digitosValidos("123") && !digitosValidos("12a4"));
  confere("a busca acha pela OS e pelo tipo", filtrarFila([{ ...base, etapa: "a_produzir", os: 1135, tipo: "troca" as const }], { ...SEM_FILTRO, busca: "os 1135" }, "2026-11-20").length === 1
    && filtrarFila([{ ...base, etapa: "a_produzir", os: 1135, tipo: "troca" as const }], { ...SEM_FILTRO, busca: "troca" }, "2026-11-20").length === 1);
  confere("conta os dias corridos desde o pagamento", diasEntreDatas("2026-11-10", "2026-11-14") === 4 && diasEntreDatas("2026-10-30", "2026-11-02") === 3 && diasEntreDatas("2026-11-14", "2026-11-14") === 0);
  confere("a espera ganha âmbar e vermelho pelos prazos de partida", tomDaEspera(DIAS_DE_ATENCAO - 1, "a_produzir") === "neutro" && tomDaEspera(DIAS_DE_ATENCAO, "em_producao") === "atencao" && tomDaEspera(DIAS_DE_ATRASO, "pronto") === "ruim");
  confere("pedido enviado não espera mais nada", tomDaEspera(30, "enviado") === "neutro");
  confere("a espera por extenso", esperaEmPalavra(0) === "hoje" && esperaEmPalavra(1) === "ontem" && esperaEmPalavra(5) === "há 5 dias");

  confere("retirada em loja diz qual loja", lerEntrega("Retire na loja do Shopping Plaza - Osasco")?.nome === "Retirada: Shopping Plaza - Osasco" && lerEntrega("Retire na loja do Shopping Granja Viana")?.tipo === "retirada");
  confere("motoboy e Correios são reconhecidos", lerEntrega("Entrega por Motoboy")?.tipo === "motoboy" && lerEntrega("CORREIOS SEDEX")?.nome === "Correios SEDEX" && lerEntrega("CORREIOS PAC")?.nome === "Correios PAC");
  confere("frete que o painel não conhece sai com o nome da loja", lerEntrega("Frete Grátis Sudeste")?.tipo === "envio" && lerEntrega("Frete Grátis Sudeste")?.nome === "Frete Grátis Sudeste" && lerEntrega("") === null && lerEntrega(null) === null);

  // Busca e filtros da fila. Nomes inventados.
  const peca = (nome: string, referencia: string, gravar: string) => ({ nome, referencia, info: `Numeração - Aro 01: 17<br />Gravação - Aro 01: ${gravar}<br />` });
  const fila = [
    { pedido: 20001, dia: "2026-10-31", etapa: "a_produzir" as const, cliente: "Rafael Exemplo", cidade: "Barueri", entrega: "Retire na loja do Shopping União - Osasco", rastreio: null, nota: "avisar no WhatsApp", pecas: [peca("Par de Alianças Eternal Love", "JK9001A", "Rafael 12.06")] },
    { pedido: 20002, dia: "2026-11-12", etapa: "a_produzir" as const, cliente: "Bianca Modelo", cidade: "São Paulo", entrega: "Entrega por Motoboy", rastreio: null, nota: null, pecas: [peca("Par de Alianças Elegance", "JK9015A", "Bianca")] },
    { pedido: 20003, dia: "2026-11-01", etapa: "enviado" as const, cliente: "Caio Teste", cidade: "Recife", entrega: "Frete Grátis Nordeste", rastreio: "AA123456789BR", nota: null, pecas: [peca("Anel Solitário Forever", "JK7000", "Caio")] },
  ];
  const achados = (f: Partial<typeof SEM_FILTRO>) => filtrarFila(fila, { ...SEM_FILTRO, ...f }, "2026-11-14").map((p) => p.pedido).join();
  confere("sem filtro a fila sai inteira", achados({}) === "20001,20002,20003");
  confere("a busca acha pelo número do pedido", achados({ busca: "20002" }) === "20002");
  confere("a busca não liga para acento nem maiúscula", achados({ busca: "sao paulo" }) === "20002" && achados({ busca: "ALIANCAS" }) === "20001,20002");
  confere("a busca acha pelo texto da gravação, pela referência e pelo rastreio", achados({ busca: "12.06" }) === "20001" && achados({ busca: "jk9015a" }) === "20002" && achados({ busca: "aa123456789br" }) === "20003");
  confere("com duas palavras, as duas precisam aparecer", achados({ busca: "osasco eternal" }) === "20001" && achados({ busca: "osasco elegance" }) === "");
  confere("a busca não casa com a marcação do campo da loja", achados({ busca: "br" }) === "20003");
  confere("o filtro de entrega separa retirada, motoboy e envio", achados({ entrega: "retirada" }) === "20001" && achados({ entrega: "motoboy" }) === "20002" && achados({ entrega: "envio" }) === "20003");
  confere("atrasado é o que passou do prazo e ainda não saiu", achados({ soAtrasados: true }) === "20001");
  confere("dá para ver só os pedidos com anotação", achados({ soComNota: true }) === "20001");
  confere("os grupos de entrega", grupoDaEntrega("CORREIOS SEDEX") === "envio" && grupoDaEntrega("Retire na loja do Shopping Santana") === "retirada" && grupoDaEntrega(null) === null);
}

console.log("\nVenda por fora na fábrica");
{
  const peca = { ...PECA_VAZIA, nome: "Par de Alianças Eternal Love", codigo: "217", aro1: "17", aro2: " 22 ", anel: "16", gravacao: "laser" as const, gravar1: "Rafael  12.06", gravar2: "Te amo <3 & sempre", detalhes: "Anel Forever, caixinha de coração" };
  const info = montarInfo(peca)!;
  const lidas = lerEspecificacoes(info);
  confere("a peça da venda por fora sai no formato da loja, e a fábrica lê igual", lidas.filter((x) => x.tipo === "aro").map((x) => `${x.rotulo}=${x.valor}`).join("|") === "Numeração - Aro 01=17|Numeração - Aro 02=22|Numeração Anel Solitário=16");
  confere("o texto da gravação chega como foi escrito, com espaço duplo e sinais", lidas.filter((x) => x.tipo === "gravar").map((x) => x.valor).join("|") === "Rafael  12.06|Te amo <3 & sempre");
  confere("o tipo de gravação e os detalhes vão como informação da peça", lidas.find((x) => x.rotulo === "Modelo de Gravação")?.valor === "Gravação Laser" && lidas.find((x) => x.rotulo === "Detalhes")?.valor === "Anel Forever, caixinha de coração");
  confere("sem gravação, o texto de gravar não vai", !montarInfo({ ...peca, gravacao: "sem" })!.includes("Gravação"));
  confere("peça só com o nome não tem informação", montarInfo({ ...PECA_VAZIA, nome: "Corrente" }) === null);

  const retirada = lerProducao({ pecas: [peca], entrega: "retirada", loja: "Shopping Granja Vianna", endereco: "", cidade: "", uf: "" });
  confere("retirada em loja sai no texto que a fábrica reconhece", retirada.ok && retirada.producao.entrega === "Retire na loja do Shopping Granja Vianna" && lerEntrega(retirada.producao.entrega)?.nome === "Retirada: Shopping Granja Vianna" && retirada.producao.endereco === null);
  confere("a peça leva o código do catálogo e o resumo vira a descrição da venda", retirada.ok && retirada.producao.pecas[0].produto_tray_id === "217" && retirada.producao.resumo === "1× Par de Alianças Eternal Love");
  const correios = lerProducao({ pecas: [peca], entrega: "correios", loja: "", endereco: "Rua de Exemplo, 100, 01000-000", cidade: "São Paulo", uf: "sp" });
  confere("Correios pede endereço, cidade e estado", correios.ok && correios.producao.entrega === "Correios" && correios.producao.uf === "SP" && lerEntrega(correios.producao.entrega)?.tipo === "correios");
  const erro = (v: unknown) => { const r = lerProducao(v); return r.ok ? "" : r.erro; };
  confere("Correios sem endereço ou sem estado é recusado com a frase certa", erro({ pecas: [peca], entrega: "correios", endereco: "Rua", cidade: "São Paulo", uf: "SP" }).startsWith("Escreva o endereço") && erro({ pecas: [peca], entrega: "correios", endereco: "Rua de Exemplo, 100", cidade: "", uf: "" }).startsWith("Para os Correios"));
  confere("moto pede o endereço e aceita ficar sem cidade", lerProducao({ pecas: [peca], entrega: "moto", endereco: "Rua de Exemplo, 100, 01000-000", cidade: "", uf: "" }).ok && lerEntrega("Entrega por Motoboy")?.tipo === "motoboy");
  confere("retirada sem loja é recusada", erro({ pecas: [peca], entrega: "retirada", loja: "" }) === "Escolha em qual loja o cliente vai retirar.");
  confere("peça sem produto diz qual peça", erro({ pecas: [peca, { ...PECA_VAZIA }], entrega: "retirada", loja: "X" }) === "Falta dizer qual é o produto da peça 2.");
  confere("gravação escolhida sem texto, e texto sem gravação escolhida, são recusados", erro({ pecas: [{ ...peca, gravar1: "", gravar2: "" }], entrega: "retirada", loja: "X" }).startsWith("Você escolheu gravação") && erro({ pecas: [{ ...peca, gravacao: "sem" }], entrega: "retirada", loja: "X" }).startsWith("Há texto para gravar"));
  confere("sem peça, com peça demais ou com lixo, nada passa", erro({ pecas: [], entrega: "retirada", loja: "X" }) !== "" && erro({ pecas: Array.from({ length: 9 }, () => peca), entrega: "retirada", loja: "X" }).startsWith("Cabem até 8") && erro(null) !== "" && erro({ pecas: [peca], entrega: "avião" }) !== "");
  confere("código que não parece código de produto é descartado", (() => { const r = lerProducao({ pecas: [{ ...peca, codigo: "217; drop" }], entrega: "retirada", loja: "X" }); return r.ok && r.producao.pecas[0].produto_tray_id === null; })());

  const naFila = [
    { pedido: null, vendedor: "Thiago", dia: "2026-11-13", etapa: "a_produzir" as const, cliente: "Cliente Exemplo", cidade: null, entrega: "Retire na loja do Shopping Granja Vianna", rastreio: null, nota: null, pecas: [{ nome: "Par de Alianças Eternal Love", referencia: null, info }] },
    { pedido: 20001, dia: "2026-11-13", etapa: "a_produzir" as const, cliente: "Outro Exemplo", cidade: "Osasco", entrega: "CORREIOS SEDEX", rastreio: null, nota: null, pecas: [] },
  ];
  const acha = (busca: string) => filtrarFila(naFila, { ...SEM_FILTRO, busca }, "2026-11-14").map((p) => p.pedido ?? "venda").join();
  confere("a venda por fora é achada por \"por fora\", por quem vendeu e pela gravação", acha("por fora") === "venda" && acha("thiago") === "venda" && acha("te amo") === "venda" && acha("20001") === "20001");
}

console.log("\nPrazo de entrega");
{
  // Novembro de 2026: dia 11 é quarta, 12 quinta, 13 sexta, 14 sábado, 16 segunda, 18 quarta.
  {
    confere("lê os dias úteis do texto da loja", diasDeProducao("Disponível em 2 dias úteis") === 2 && diasDeProducao("Disponível em 1 dia útil") === 1 && diasDeProducao("Disponível em 10 dias úteis") === 10);
    confere("pronta entrega e imediato são zero dias, e texto sem prazo não é chutado", diasDeProducao("Pronta entrega") === 0 && diasDeProducao("Imediata") === 0 && diasDeProducao("Sob consulta") === null && diasDeProducao(null) === null);
  }
  confere("o dia do pedido não conta: quarta com 2 dias úteis fica pronta na sexta", somarDiasUteis("2026-11-11", 2) === "2026-11-13");
  confere("o fim de semana não conta", somarDiasUteis("2026-11-12", 2) === "2026-11-16" && somarDiasUteis("2026-11-13", 1) === "2026-11-16" && somarDiasUteis("2026-11-14", 2) === "2026-11-17");
  confere("com zero dias vale o próprio dia útil, ou o próximo", somarDiasUteis("2026-11-11", 0) === "2026-11-11" && somarDiasUteis("2026-11-14", 0) === "2026-11-16");
  confere("o malote é o primeiro de quarta ou sexta, o próprio dia incluído", proximoMalote("2026-11-13", REGRAS_DE_PARTIDA) === "2026-11-13" && proximoMalote("2026-11-14", REGRAS_DE_PARTIDA) === "2026-11-18" && proximoMalote("2026-11-12", REGRAS_DE_PARTIDA) === "2026-11-13");
  const retirada = quandoFica({ hoje: "2026-11-11", diasUteis: 2, caminho: "retirada", regras: REGRAS_DE_PARTIDA });
  confere("retirada: pedido de quarta com 2 dias chega na loja na sexta, depois das 20h", retirada.pronta === "2026-11-13" && retirada.chegada === "2026-11-13" && retirada.frase === "Chega na loja em sexta, 13/11, depois das 20h.");
  confere("a conta da retirada vem com os passos, e manda combinar a partir do dia seguinte", retirada.conta.length === 3 && retirada.conta[2].includes("sábado, 14/11"));
  const quinta = quandoFica({ hoje: "2026-11-12", diasUteis: 2, caminho: "retirada", regras: REGRAS_DE_PARTIDA });
  confere("retirada: pedido de quinta com 2 dias só pega o malote da quarta seguinte", quinta.pronta === "2026-11-16" && quinta.chegada === "2026-11-18");
  const correios = quandoFica({ hoje: "2026-11-12", diasUteis: 2, caminho: "correios", regras: REGRAS_DE_PARTIDA });
  confere("Correios: a resposta é o dia da postagem, e não promete o prazo dos Correios", correios.chegada === "2026-11-16" && correios.frase.includes("segunda, 16/11") && correios.frase.includes("prazo dos Correios"));
  const moto = quandoFica({ hoje: "2026-11-14", diasUteis: 0, caminho: "moto", regras: REGRAS_DE_PARTIDA });
  confere("moto: sai no dia em que fica pronta, e a frase diz que o cliente paga", moto.chegada === "2026-11-16" && moto.frase.includes("O cliente paga a corrida"));
  confere("o dia por extenso", diaPorExtenso("2026-11-13") === "sexta, 13/11" && diaPorExtenso("2026-11-15") === "domingo, 15/11");
  confere("regra gravada é conferida, e lixo volta para a regra de partida", lerRegras({ diasDoMalote: [5, 2, 2], horaDoMalote: 19, confirmadas: true }).diasDoMalote.join() === "2,5" && lerRegras({ diasDoMalote: [], horaDoMalote: 19 }) === REGRAS_DE_PARTIDA && lerRegras({ diasDoMalote: [3], horaDoMalote: 99 }) === REGRAS_DE_PARTIDA && lerRegras(null) === REGRAS_DE_PARTIDA);
  confere("as regras de partida não nascem confirmadas", REGRAS_DE_PARTIDA.confirmadas === false && lerRegras({ diasDoMalote: [3, 5], horaDoMalote: 20 }).confirmadas === false);
  confere("a idade do aviso é contada no dia de São Paulo", diasDesde("2026-11-14T02:30:00Z", "2026-11-14") === 1 && diasDesde("2026-11-14T15:00:00Z", "2026-11-14") === 0 && diasDesde("2026-11-06T15:00:00Z", "2026-11-14") === 8);
}

console.log("\nSaúde das ligações");
{
  const agora = "2026-11-14T12:00:00Z";
  const ha = (minutos: number) => new Date(Date.parse(agora) - minutos * 60_000).toISOString();
  const cru: SaudeCrua = {
    agora,
    rotinas: [
      { rotina: "leads", ultima_em: ha(5), ok: true, detalhe: null, ultima_boa_em: ha(5) },
      { rotina: "publicar", ultima_em: ha(4), ok: false, detalhe: "falhou", ultima_boa_em: ha(300) },
      { rotina: "avaliacoes", ultima_em: ha(60), ok: false, detalhe: "a leitura falhou", ultima_boa_em: ha(24 * 60) },
    ],
    leituras: [
      { fonte: "tray", ultima_em: ha(10), ultima_boa_em: ha(10), ultimo_status: "success", ultimo_erro: null },
      { fonte: "tray_pedidos", ultima_em: ha(9 * 60), ultima_boa_em: ha(9 * 60), ultimo_status: "success", ultimo_erro: null },
      { fonte: "anuncios_meta", ultima_em: ha(30), ultima_boa_em: ha(9 * 60), ultimo_status: "error", ultimo_erro: "Meta respondeu 401: {\"error\":{}}" },
    ],
    destinos: [
      { destino: "rd", ok: 120, erro: 31, sem_chave: 0, ignorado: 25, ultimo_ok_em: "2026-11-11T13:29:28Z", erro_desde: "2026-11-11T15:26:14Z", ultimo_erro: "RD Station respondeu 401: {\"errors\":[]}", fora_da_fila: 31 },
      { destino: "kommo", ok: 0, erro: 0, sem_chave: 176, ignorado: 0, ultimo_ok_em: null, erro_desde: null, ultimo_erro: null, fora_da_fila: 0 },
      { destino: "meta", ok: 0, erro: 0, sem_chave: 176, ignorado: 0, ultimo_ok_em: null, erro_desde: null, ultimo_erro: null, fora_da_fila: 0 },
    ],
    contatos: 176,
  };
  const saude = avaliarSaude(cru);
  const de = (chave: string) => saude.find((l) => l.chave === chave)!;
  confere("rotina com rodada boa recente está funcionando", de("leads").estado === "ok" && de("catalogo").estado === "ok");
  confere("rotina que só roda com fila não vira alarme quando a fila está vazia, mesmo horas sem rodar", de("publicar").estado === "ok" && de("publicar").frase.startsWith("Nada na fila."));
  const comFila = avaliarSaude({ ...cru, pendencias: { leads_esperando: 0, agendados_vencidos: 2 } }).find((l) => l.chave === "publicar")!;
  confere("com fila esperando e sem rodada boa recente, aí sim ela está parada", comFila.estado === "ruim" && comFila.frase.startsWith("2 conteúdos agendados já passaram da hora e a rotina não roda bem há 5 horas"));
  const filaAndando = avaliarSaude({ ...cru, pendencias: { leads_esperando: 3, agendados_vencidos: 0 } }).find((l) => l.chave === "leads")!;
  confere("com fila e rodada boa recente, ela está funcionando", filaAndando.estado === "ok" && filaAndando.frase.startsWith("Funcionando."));
  const nuncaRodou = avaliarSaude({ ...cru, rotinas: [], pendencias: { leads_esperando: 4, agendados_vencidos: 0 } }).find((l) => l.chave === "leads")!;
  confere("fila esperando e rotina que nunca registrou é parada, não \"sem registro\"", nuncaRodou.estado === "ruim" && nuncaRodou.frase.startsWith("4 contatos esperam reenvio e a rotina nunca rodou bem"));
  confere("rotina de relógio que só responde erro está parada, mesmo rodando", avaliarSaude({ ...cru, leituras: [{ fonte: "tray", ultima_em: ha(4), ultima_boa_em: ha(300), ultimo_status: "error", ultimo_erro: "tempo esgotado" }] }).find((l) => l.chave === "catalogo")!.frase.startsWith("Parada há 5 horas"));
  confere("uma falha depois de rodada boa dentro da tolerância é só atenção", de("avaliacoes").estado === "atencao");
  confere("a exportação, que hoje só traz a origem, tolera a noite inteira", de("pedidos-origem").estado === "ok" && de("pedidos-origem").nome === "Origem dos pedidos");
  const comPedidos = (minutos: number, ok = true) => avaliarSaude({ ...cru, rotinas: [...cru.rotinas, { rotina: "pedidos-api", ultima_em: ha(ok ? minutos : 5), ok, detalhe: ok ? null : "Tray respondeu 401 em /orders.", ultima_boa_em: ha(minutos) }] }).find((l) => l.chave === "pedidos")!;
  confere("a leitura de pedidos pela API é julgada pelo pulso, de 10 em 10 minutos", de("pedidos").estado === "sem_registro" && comPedidos(15).estado === "ok" && comPedidos(50, false).estado === "atencao");
  confere("uma hora sem rodada boa e ela está parada, com o que fazer", comPedidos(90, false).estado === "ruim" && comPedidos(90, false).frase.includes("a chave foi recusada") && (comPedidos(90).oQueFazer ?? "").includes("Integrações"));
  confere("leitura parada diz o erro que a pessoa consegue ler", de("gasto-meta").estado === "ruim" && de("gasto-meta").frase.includes("a chave foi recusada") && !de("gasto-meta").frase.includes("{"));
  confere("rotina que nunca registrou não vira alarme", de("search-console").estado === "sem_registro" && de("gasto-google").estado === "sem_registro");
  confere("destino recusando diz desde quando, quantos e o que fazer", de("destino-rd").estado === "ruim" && de("destino-rd").frase.startsWith("Recusando desde 11/11 às 12h26: 31 contatos não entraram.") && (de("destino-rd").oQueFazer ?? "").includes("31 contatos já saíram da fila"));
  confere("destino sem chave é ligação que não foi feita, não erro", de("destino-kommo").estado === "desligada" && de("destino-kommo").frase.startsWith("Sem chave. 176 contatos"));
  confere("o que pede ação vem primeiro", saude[0].estado === "ruim" && saude[saude.length - 1].estado === "ok");
  const comChave = avaliarSaude({ ...cru, comChave: ["kommo"] }).find((l) => l.chave === "destino-kommo")!;
  confere("destino com a chave colada depois não é \"não ligada\": diz quantos de antes esperam o botão", comChave.estado === "atencao" && comChave.frase.startsWith("Chave colada. 176 contatos de antes da chave esperam") && (comChave.oQueFazer ?? "").includes("Enviar os guardados"));
  confere("destino ainda sem chave continua desligado", avaliarSaude({ ...cru, comChave: ["kommo"] }).find((l) => l.chave === "destino-meta")!.estado === "desligada");
  const semRd = avaliarSaude({ ...cru, desligados: ["rd"] });
  confere("destino que a JK deixou de usar some da Saúde e dos avisos", !semRd.some((l) => l.chave === "destino-rd") && !sinaisDaSaude(semRd).some((s) => /RD/.test(s.titulo + s.texto)));
  confere("frases novas da Saúde sem travessão", ![comChave.frase, comChave.oQueFazer ?? ""].some((f) => /[—–]/.test(f)));

  // Cartão 105: itens de campanha, coletor de origem e compras informadas.
  confere("os itens de campanha têm linha própria na Saúde", de("itens-meta").estado === "sem_registro" && de("itens-google").nome === "Campanhas do Google Ads");
  const itensParciais = avaliarSaude({ ...cru, leituras: [{ fonte: "anuncios_itens_meta", ultima_em: ha(20), ultima_boa_em: ha(80), ultimo_status: "partial", ultimo_erro: "Os números por anúncio do Meta passaram de 20 páginas e a leitura ficou incompleta" }] }).find((l) => l.chave === "itens-meta")!;
  confere("leitura de itens incompleta é atenção, com o motivo", itensParciais.estado === "atencao" && itensParciais.frase.includes("incompleta"));
  const coletor = (c: NonNullable<SaudeCrua["coletor"]>) => avaliarSaude({ ...cru, coletor: c }).find((l) => l.chave === "coletor")!;
  confere("coletor sem chegada em 24 horas está parado", coletor({ chegadas_24h: 0, ultima_chegada_em: ha(30 * 60), pagos_7d: 50, pagos_ligados_7d: 40 }).estado === "ruim");
  confere("coletor com chegadas e menos da metade dos pedidos ligados pede atenção", coletor({ chegadas_24h: 3000, ultima_chegada_em: ha(1), pagos_7d: 40, pagos_ligados_7d: 12 }).estado === "atencao");
  confere("coletor com poucos pedidos não é julgado pela parte ligada", coletor({ chegadas_24h: 3000, ultima_chegada_em: ha(1), pagos_7d: 5, pagos_ligados_7d: 0 }).estado === "ok");
  const sadio = coletor({ chegadas_24h: 3754, ultima_chegada_em: ha(1), pagos_7d: 55, pagos_ligados_7d: 54 });
  confere("coletor sadio diz as chegadas e a parte ligada", sadio.estado === "ok" && sadio.frase.includes("3.754 chegadas") && sadio.frase.includes("98%"), sadio.frase);
  const compras = (a: { plataforma: string; gasto: number; compras: number }) => avaliarSaude({ ...cru, anuncios: [a] }).find((l) => l.chave === `compras-${a.plataforma}`)!;
  const parado = compras({ plataforma: "meta", gasto: 887.51, compras: 0 });
  confere("gasto alto com zero compra informada é pixel parado", parado.estado === "ruim" && parado.frase.includes("não informou nenhuma compra") && (parado.oQueFazer ?? "").includes("Gerenciador de Eventos"));
  confere("gasto baixo sem compra não vira alarme", compras({ plataforma: "google", gasto: 105, compras: 0 }).estado === "ok");
  confere("com compra informada está tudo certo", compras({ plataforma: "meta", gasto: 887.51, compras: 11 }).frase.startsWith("11 compras informadas"));
  confere("o pixel parado vira aviso na Visão geral", sinaisDaSaude(avaliarSaude({ ...cru, anuncios: [{ plataforma: "meta", gasto: 900, compras: 0 }] })).some((x) => x.chave === "saude-compras-meta"));
  confere("frases do 105 sem travessão", ![parado.frase, parado.oQueFazer ?? "", sadio.frase, itensParciais.frase].some((f) => /[—–]/.test(f)));
  confere("a releitura longa do Google é segunda às 5h de São Paulo", ehReleituraLonga(new Date("2026-11-30T08:20:00Z")) && !ehReleituraLonga(new Date("2026-11-30T09:20:00Z")) && !ehReleituraLonga(new Date("2026-12-01T08:20:00Z")) && DIAS_DA_RELEITURA_LONGA === 35);
  const avisos = sinaisDaSaude(saude);
  confere("cada ligação quebrada vira um aviso, e as sem chave viram um só", avisos.filter((a) => a.gravidade === "problema").length === 2 && avisos.filter((a) => a.chave === "saude-sem-chave").length === 1);
  confere("o aviso das sem chave diz quais são", avisos.find((a) => a.chave === "saude-sem-chave")?.titulo === "2 destinos de contato estão sem chave: Kommo e Meta, API de Conversões");
  confere("o aviso do destino quebrado leva à tela de saúde", avisos.find((a) => a.chave === "saude-destino-rd")?.titulo === "RD Station está recusando os contatos" && avisos.find((a) => a.chave === "saude-destino-rd")?.link?.href === "/admin/saude");
  confere("sem nada errado não há aviso", sinaisDaSaude(avaliarSaude({ ...cru, rotinas: [], leituras: [], destinos: [{ ...cru.destinos[0], erro: 0, fora_da_fila: 0 }] })).length === 0);
  confere("o tempo por extenso", haQuantoTempo(1) === "agora há pouco" && haQuantoTempo(45) === "há 45 minutos" && haQuantoTempo(300) === "há 5 horas" && haQuantoTempo(3 * 24 * 60) === "há 3 dias");
  confere("dia e hora no relógio de São Paulo", diaEHora("2026-11-11T15:26:14Z") === "11/11 às 12h26");
  confere("o erro sai sem o corpo técnico", resumoDoErro("RD Station respondeu 401: {\"errors\":[]}") === "RD Station respondeu 401 (a chave foi recusada)" && resumoDoErro("tempo esgotado") === "tempo esgotado" && resumoDoErro(null) === null);
  confere("nenhum texto da saúde com travessão", saude.every((l) => !/[—–]/.test(`${l.nome}${l.paraQue}${l.frase}${l.oQueFazer ?? ""}`)));
}

console.log("\nSetores do painel");
{
  const tudo = setoresDe(["conteudo", "site", "catalogo", "campanhas", "vendas", "recuperacao", "metricas", "anuncios", "margem", "custos", "equipe", "lancar_venda", "trafego", "loja", "fabrica"]);
  confere("quem tem tudo vê os oito setores", tudo.length === 8 && tudo[0].id === "diretoria");
  const daFabrica = setoresDe(["fabrica"]);
  confere("quem é da fábrica vê o início e a fila, e navega por tela", daFabrica.map((s) => s.id).join() === "diretoria,fabrica" && abasDaBarra(daFabrica).map((a) => a.href).join() === "/admin,/admin/fabrica");
  const emCampanhas = ondeEstou(tudo, "/admin/trafego/campanhas");
  confere("vale o endereço mais comprido: campanhas não acende o resumo do tráfego", emCampanhas.setor?.id === "trafego" && emCampanhas.item?.href === "/admin/trafego/campanhas");
  confere("tela de dentro acende a tela mãe", ondeEstou(tudo, "/admin/conteudos/abc-123").item?.href === "/admin/conteudos" && ondeEstou(tudo, "/admin/qrcode/novo").setor?.id === "site");
  confere("a visão geral só acende no endereço exato", ondeEstou(tudo, "/admin").item?.href === "/admin" && ondeEstou(tudo, "/admin/senha").item === null);
  confere("endereço parecido não casa por engano", ondeEstou(tudo, "/admin/vendasx").item === null);
  confere("com três setores ou mais, a barra de baixo é por setor", abasDaBarra(tudo).length === 4 && abasDaBarra(tudo)[0].label === "Início" && abasDaBarra(tudo)[1].href === "/admin/vendas");

  const vendedor = setoresDe(["lancar_venda", "recuperacao"]);
  confere("o vendedor só vê o início e as vendas, e a primeira sala se chama Início", vendedor.length === 2 && nomeDoSetor(vendedor[0]) === "Início"
    && vendedor[1].itens.map((i) => i.href).join() === "/admin/registrar-venda,/admin/pedidos-do-site,/admin/suporte,/admin/na-fabrica,/admin/oportunidades,/admin/clientes,/admin/vendas-da-kommo,/admin/recuperacao");
  confere("com menos de três setores, a barra de baixo é por tela, e da quinta em diante fica no Mais", abasDaBarra(vendedor).map((a) => a.href).join() === "/admin,/admin/registrar-venda,/admin/pedidos-do-site,/admin/suporte");
  confere("a ficha de um cliente acende a tela de clientes", ondeEstou(tudo, "/admin/clientes/p48213").item?.href === "/admin/clientes");
  confere("a primeira tela de vendas do vendedor é registrar", vendedor[1].itens[0].href === "/admin/registrar-venda");
  confere("setor sem nenhuma tela some", setoresDe([]).length === 1 && setoresDe(["equipe"]).some((s) => s.id === "sistema") && !setoresDe(["equipe"]).some((s) => s.id === "loja"));
  const frases = tudo.flatMap((s) => [s.nome, s.frase, ...s.itens.flatMap((i) => [i.label, i.desc, i.curto ?? ""])]);
  confere("nenhum nome de setor ou tela com travessão", frases.every((f) => !/[—–]/.test(f)));
}

console.log("\nTutor do vendedor");
{
  const fontes: FonteDoTutor[] = [
    { id: "a1", pergunta: "Polimento custa quanto?", explicacao: "É grátis, sempre.", frase: "O polimento é por nossa conta.", confirmada: false },
    { id: "b2", pergunta: "Faz em prata 925?", explicacao: "Não. Aliança só em prata 950.", frase: null, confirmada: true },
  ];
  const boa = conferirSaida({ responde: true, para_o_vendedor: "É grátis — sempre.", frase_para_o_cliente: "O polimento é por nossa conta – pode trazer.", usou: ["a1", "inventada"] }, fontes, false);
  confere("fonte que o modelo inventou é descartada", boa.respondeu && boa.fontes.map((f) => f.id).join() === "a1");
  confere("o travessão sai do que o tutor escreve", boa.paraOVendedor === "É grátis, sempre." && boa.fraseParaOCliente === "O polimento é por nossa conta, pode trazer.");
  confere("resposta apoiada em fonte não confirmada avisa", boa.temFonteAConfirmar && !conferirSaida({ responde: true, para_o_vendedor: "Não.", frase_para_o_cliente: "", usou: ["b2"] }, fontes, false).temFonteAConfirmar);
  const deCabeca = conferirSaida({ responde: true, para_o_vendedor: "Parcelamos em 12x.", frase_para_o_cliente: "Parcelamos em 12x sem juros.", usou: [] }, fontes, false);
  confere("\"respondi\" sem citar fonte nem produto vira \"não respondi\", e a frase para o cliente some", !deCabeca.respondeu && deCabeca.fraseParaOCliente === null && deCabeca.fontes.length === 0);
  confere("com produto na mão, responder sem fonte da biblioteca vale", conferirSaida({ responde: true, para_o_vendedor: "O preço de hoje é este.", frase_para_o_cliente: "Custa R$ 399,90.", usou: [] }, fontes, true).respondeu);
  confere("sem nada na biblioteca, a resposta fixa manda perguntar no chat do time", !SEM_RESPOSTA.respondeu && SEM_RESPOSTA.paraOVendedor.includes("chat do time") && !/[—–]/.test(SEM_RESPOSTA.paraOVendedor));

  const mensagem = montarPergunta({ duvida: "tem custo?", leitura: { eConversa: true, pergunta: "A aliança escureceu, tem garantia?", produto: null, detalhes: "comprou há 5 meses" }, fontes, produtos: [{ codigo: "217", nome: "Par Eternal Love", preco: 399.9, url: "https://x/eternal", diasUteis: 2, prazo: { retirada: "Chega na loja em quarta.", correios: "Postada na terça." } }] });
  confere("a mensagem ao modelo diz o estado de cada resposta da casa", mensagem.includes("[a1] (A CONFIRMAR)") && mensagem.includes("[b2] (CONFIRMADA)") && mensagem.includes("DETALHES DO PRINT: comprou há 5 meses"));
  confere("o produto vai com o preço de hoje e a data da conta do painel", mensagem.includes("preço de hoje R$") && mensagem.includes("Chega na loja em quarta.") && mensagem.includes("2 dias úteis"));
  confere("sem resposta da casa, a mensagem diz isso por escrito", montarPergunta({ duvida: "x", leitura: null, fontes: [], produtos: [] }).includes("(nenhuma resposta da casa trata disso)"));

  const catalogo = [
    { nome: "Par de Alianças de Namoro Eternal Love em Prata 950 3mm + Anel Solitário Diamond", codigo: "217", vendidos: 797 },
    { nome: "Par de Alianças de Namoro Elegance em Prata 950 2mm + Anel Solitário Brinde", codigo: "1333", vendidos: 304 },
    { nome: "Par de Alianças de Casamento em Ouro 18k Florence 4mm", codigo: "900", vendidos: 12 },
  ];
  confere("o nome do modelo aponta a peça", produtosDoTexto("par Eternal Love de 3mm com anel", catalogo).map((p) => p.codigo).join() === "217");
  confere("palavra que está em todo o catálogo não aponta peça nenhuma", produtosDoTexto("aliança de prata 3 mm com anel solitário", catalogo).length === 0 && produtosDoTexto("aliança", catalogo).length === 0);
  confere("o código do produto também acha", produtosDoTexto("florence ouro 18k", catalogo).map((p) => p.codigo).join() === "900");
}

console.log("\nHorário das lojas pelo Google");
{
  const dia = (d: string, abre: number, fecha: number, minutos = 0) => ({ openDay: d, openTime: { hours: abre }, closeDay: d, closeTime: minutos ? { hours: fecha, minutes: minutos } : { hours: fecha } });
  const doGoogle = { periods: [...["MONDAY", "TUESDAY", "WEDNESDAY", "THURSDAY", "FRIDAY", "SATURDAY"].map((d) => dia(d, 10, 22)), dia("SUNDAY", 14, 20)] };
  const faixas = faixasDoGoogle(doGoogle)!;
  confere("dias com o mesmo horário viram uma faixa só, no formato da página da loja", faixas.length === 2 && faixas[0].opens === "10:00" && faixas[0].closes === "22:00" && faixas[0].dayOfWeek.join() === "Monday,Tuesday,Wednesday,Thursday,Friday,Saturday" && faixas[1].dayOfWeek.join() === "Sunday");
  confere("o horário por extenso junta os dias seguidos", horarioEmTexto(faixas) === "seg a sáb, das 10h às 22h; dom, das 14h às 20h");
  confere("minutos aparecem, e dias soltos são listados", horarioEmTexto(faixasDoGoogle({ periods: [dia("MONDAY", 10, 21, 50), dia("WEDNESDAY", 10, 21, 50)] })) === "seg e qua, das 10h às 21h50");
  confere("meia-noite do fim do dia vira 23:59", faixasDoGoogle({ periods: [dia("FRIDAY", 10, 24)] })![0].closes === "23:59");
  confere("sem período legível, não há horário para publicar", faixasDoGoogle({ periods: [] }) === null && faixasDoGoogle(null) === null && faixasDoGoogle({ periods: [{ openDay: "FERIADO", openTime: { hours: 10 }, closeTime: { hours: 22 } }] }) === null);
  confere("portal e Google com o mesmo horário são reconhecidos como iguais", mesmoHorario(faixas, [{ opens: "10:00", closes: "22:00", dayOfWeek: ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"] }, { opens: "14:00", closes: "20:00", dayOfWeek: ["Sunday"] }]) && !mesmoHorario(faixas, null) && !mesmoHorario(null, null));
}

console.log("\nSessão");
{
  confere("limite de pedidos, serviço fora e falha de rede são falhas passageiras", falhaPassageira({ status: 429 }) && falhaPassageira({ status: 503 }) && falhaPassageira({ name: "AuthRetryableFetchError", status: 0 }));
  confere("sessão que não existe ou chave inválida não ganham segunda tentativa", !falhaPassageira({ name: "AuthSessionMissingError", status: 400 }) && !falhaPassageira({ status: 401 }) && !falhaPassageira({ status: 403 }) && !falhaPassageira(null));
}

console.log("\nAcesso de cada tela");
{
  // O menu mostra a tela para quem tem a ÁREA dela. A tela precisa conferir a mesma área, senão quem não vê o
  // item no menu abre pelo endereço. Este teste lê o código de cada página e não deixa as duas regras se separarem.
  const RAIZ = "src/app/admin/(painel)";
  const itens = SETORES.flatMap((s) => s.itens).filter((i) => i.href !== "/admin");
  const pastaDe = (href: string) => `${RAIZ}${href.replace(/^\/admin/, "")}`;
  const outrasPastas = (href: string) => itens.filter((i) => i.href !== href && i.href.startsWith(`${href}/`)).map((i) => pastaDe(i.href));

  const paginas = (pasta: string, fora: string[]): string[] =>
    readdirSync(pasta, { withFileTypes: true }).flatMap((e) => {
      const caminho = `${pasta}/${e.name}`;
      if (e.isDirectory()) return fora.includes(caminho) ? [] : paginas(caminho, fora);
      return e.name === "page.tsx" ? [caminho] : [];
    });

  // Duas exceções, cada uma com o motivo:
  // - o conector abre para toda a equipe de conteúdo, porque cada pessoa liga o próprio Claude; o que é só de administrador a página esconde por dentro.
  const EXCECOES = new Set([`${RAIZ}/conector/page.tsx`]);

  const erradas: string[] = [];
  let conferidas = 0;
  for (const item of itens) {
    for (const arquivo of paginas(pastaDe(item.href), outrasPastas(item.href))) {
      if (EXCECOES.has(arquivo)) continue;
      conferidas++;
      const codigo = readFileSync(arquivo, "utf8");
      // `requireAdmin` é mais fechado que qualquer área, e só vale em tela cuja área é de administrador.
      const ok = codigo.includes(`requireArea("${item.area}")`) || (codigo.includes("requireAdmin()") && ["equipe", "margem", "custos", "anuncios"].includes(item.area));
      if (!ok) erradas.push(`${arquivo} deveria pedir a área ${item.area}`);
    }
  }
  if (erradas.length) console.log(erradas.join("\n"));
  confere("toda tela do menu confere a mesma área que o menu pede", erradas.length === 0 && conferidas >= 40);

  const semDono = paginas(RAIZ, []).filter((a) => a !== `${RAIZ}/page.tsx` && !itens.some((i) => a.startsWith(`${pastaDe(i.href)}/`)));
  if (semDono.length) console.log(semDono.join("\n"));
  confere("não existe tela do painel fora do menu", semDono.length === 0);
}

console.log("\nLink da bio: de anúncio ou sem anúncio");
{
  // Endereços, campanhas e pedidos inventados. O formato das UTMs é o que o Instagram e os anúncios mandam.
  const daCasa = (h: string) => h === "jkaliancas.com.br";
  const noInstagram = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 350.0.0.0";
  const ler = (url: string) => lerChegada({ url, referencia: null, agente: noInstagram, daCasa, canalDaEtiqueta: canalDaOrigem })!;
  const loja = "https://www.jkaliancas.com.br";
  const anuncio = ler(`${loja}/alianca-x?utm_source=ig&utm_medium=paid&utm_campaign=%5BLoja%5D+VENDAS&utm_term=Conjunto+A&utm_content=Anuncio+1&utm_id=120210000000000001&fbclid=AAA`);
  const bio = ler(`${loja}/bio?utm_source=ig&utm_medium=social&utm_content=link_in_bio&fbclid=BBB`);
  const bioNoProduto = ler(`${loja}/alianca-y?utm_source=ig&utm_medium=social&utm_content=link_in_bio&fbclid=CCC`);
  const google = ler(`${loja}/alianca-z?gclid=Cj0abc&gad_campaignid=21000000001`);

  confere("clique em anúncio é mídia paga ou clique do Google, e o link da bio não é", ehCliqueDeAnuncio(anuncio) && ehCliqueDeAnuncio(google) && !ehCliqueDeAnuncio(bio) && !ehCliqueDeAnuncio(bioNoProduto));
  confere("cartão 101: canal google_ads sozinho não é clique de anúncio; com código de campanha, é", !ehCliqueDeAnuncio({ canal: "google_ads", medium: null, clique: null }) && ehCliqueDeAnuncio({ canal: "google_ads", medium: null, clique: null, ids: ["23123456789"] }));
  confere("chegada pela bio é a página da bio ou a marca do Instagram no link", chegouPelaBio(bio) && chegouPelaBio(bioNoProduto) && !chegouPelaBio(anuncio) && !chegouPelaBio(google));

  const herdada = comOAnuncioDeAntes(bio, anuncio);
  confere(
    "a bio de quem veio de anúncio fica com as UTMs dele e _bio no fim da mídia",
    herdada.medium === "paid_bio" && herdada.source === "ig" && herdada.canal === "meta" && herdada.campaign === anuncio.campaign && herdada.term === anuncio.term &&
      herdada.content === anuncio.content && herdada.ids.join() === "120210000000000001",
  );
  confere("o clique, a entrada e o aparelho continuam os da chegada pela bio", herdada.clique_id === "BBB" && herdada.entrada === "/bio" && herdada.aparelho === bio.aparelho);
  confere("a herdada segue sendo chegada pela bio, e não é clique novo em anúncio", chegouPelaBio(herdada) && !ehCliqueDeAnuncio(herdada));
  confere("o painel e o banco leem a herdada como anúncio", ehAnuncio({ campanhaId: null, medium: herdada.medium, clique: herdada.clique, canal: herdada.canal }));
  const doGoogle = comOAnuncioDeAntes(bio, google);
  confere("anúncio do Google sem UTM: a mídia vira cpc_bio e a origem, google", doGoogle.medium === "cpc_bio" && doGoogle.source === "google" && doGoogle.canal === "google_ads" && doGoogle.ids.includes("21000000001"));
  confere("canal desconhecido no banco não troca o canal da chegada", comOAnuncioDeAntes(bio, { ...anuncio, canal: "inventado" }).canal === bio.canal);

  const ha = (c: Chegada, haDias: number) => ({ ...c, haDias });
  confere("vale o clique em anúncio mais recente dentro de sete dias", anuncioDeAntes([ha(bio, 0.5), ha(google, 2), ha(anuncio, 5)])?.canal === "google_ads");
  confere("clique de mais de sete dias não conta", anuncioDeAntes([ha(anuncio, 7.5)]) === null && anuncioDeAntes([ha(anuncio, 6.9)]) !== null);
  confere("a herdada não renova a janela: sem o clique original, a bio volta a ser sem anúncio", anuncioDeAntes([ha(herdada, 1), ha(anuncio, 9)]) === null);
  confere("sem anúncio antes, não inventa", anuncioDeAntes([ha(bio, 1), ha(bioNoProduto, 3)]) === null && anuncioDeAntes([]) === null);

  const doMeta = new URLSearchParams(anuncioParaCookie(anuncio));
  confere(
    "o cookie leva o resumo do anúncio para a página da bio",
    doMeta.get("s") === "ig" && doMeta.get("m") === "paid" && doMeta.get("c") === anuncio.campaign && doMeta.get("t") === anuncio.term && doMeta.get("n") === anuncio.content &&
      doMeta.get("i") === "120210000000000001",
  );
  const doGoogleNoCookie = new URLSearchParams(anuncioParaCookie(google));
  confere("no cookie, o anúncio do Google sem UTM vira google e cpc", doGoogleNoCookie.get("s") === "google" && doGoogleNoCookie.get("m") === "cpc" && doGoogleNoCookie.get("i") === "21000000001" && !doGoogleNoCookie.has("c"));
  confere(
    "recarregar a bio não anota duas vezes: a repetição é conferida com a chegada já herdada",
    repeteAAnterior(herdada, { canal: herdada.canal, campaign: herdada.campaign, content: herdada.content, clique_id: "BBB", haMinutos: 5 }) &&
      !repeteAAnterior(herdada, { canal: anuncio.canal, campaign: anuncio.campaign, content: anuncio.content, clique_id: "AAA", haMinutos: 5 }),
  );

  // O que o painel mostra. O formato é o de `pedidos_com_origem` (0112).
  const base = { feito_em: "2026-11-16T12:00:00-03:00", dia: "2026-11-16", status: "A ENVIAR", ligado: true, chegadas: 2, situacao: "pago", total: 100 };
  const daBioDeAnuncio = lerPedidoComOrigem({
    ...base, pedido: 911, canal: "meta", source: "ig", medium: "paid_bio", campaign: "[Loja] VENDAS", entrada: "/bio", clique: "fbclid",
    plataforma: "meta", campanha_id: "c1", campanha_nome: "[Loja] VENDAS", campanha_por: "nome",
  })!;
  const daBio = lerPedidoComOrigem({ ...base, pedido: 912, canal: "meta", source: "ig", medium: "social", content: "link_in_bio", entrada: "/bio", clique: "fbclid" })!;
  const deAnuncio = lerPedidoComOrigem({ ...base, pedido: 913, canal: "meta", source: "ig", medium: "paid", entrada: "/alianca-x", plataforma: "meta", campanha_id: "c1", campanha_nome: "[Loja] VENDAS", campanha_por: "numero" })!;
  const anuncioDiretoNaBio = lerPedidoComOrigem({ ...base, pedido: 914, canal: "meta", source: "ig", medium: "paid", entrada: "/guias/bio" })!;
  const daBusca = lerPedidoComOrigem({ ...base, pedido: 915, canal: "google_organico", entrada: "/alianca-x" })!;
  const direto = lerPedidoComOrigem({ ...base, pedido: 916, canal: "direto", entrada: "/bioma" })!;
  const cancelado = lerPedidoComOrigem({ ...base, pedido: 917, situacao: "cancelado", canal: "meta", source: "ig", medium: "paid_bio", entrada: "/bio" })!;

  confere("pela bio: a marca na mídia, a marca do Instagram ou a página da bio", pelaBio(daBioDeAnuncio) && pelaBio(daBio) && pelaBio(anuncioDiretoNaBio) && !pelaBio(deAnuncio) && !pelaBio(direto));
  confere(
    "os quatro tipos de chegada, e nenhum para acesso direto",
    tipoDaChegada(daBioDeAnuncio) === "anuncio_pela_bio" && tipoDaChegada(anuncioDiretoNaBio) === "anuncio_pela_bio" && tipoDaChegada(daBio) === "bio" &&
      tipoDaChegada(deAnuncio) === "anuncio" && tipoDaChegada(daBusca) === "outra" && tipoDaChegada(direto) === null,
  );
  confere("cada tipo tem nome para a tela", NOME_DO_TIPO.anuncio_pela_bio === "Anúncio, pelo link da bio" && NOME_DO_TIPO.bio === "Link da bio, sem anúncio antes");
  confere(
    "a frase conta a passagem pela bio antes de dizer como ligou",
    comoLigou(daBioDeAnuncio) === "Clicou num anúncio e depois chegou pelo link da bio: as UTMs são as do anúncio, com _bio no fim da mídia. Campanha pelo nome que veio na UTM. Faltou o conjunto e o anúncio: o texto da UTM não é o nome de nenhum conjunto desta campanha." &&
      comoLigou(anuncioDiretoNaBio).startsWith("O anúncio levou direto para a bio. A chegada é de anúncio, mas") &&
      comoLigou(daBusca) === "A chegada não é de anúncio (mídia orgânica ou outro site).",
  );
  const pagos = pagosPelaBio([daBioDeAnuncio, daBio, deAnuncio, anuncioDiretoNaBio, daBusca, direto, cancelado]);
  confere("pedidos pagos pela bio, nos dois tipos, sem contar o cancelado", pagos.deAnuncio === 2 && pagos.semAnuncio === 1);

  const conta = lerChegadasPelaBio({
    chegadas: "726", visitantes: 593, de_anuncio: 91, visitantes_de_anuncio: 57,
    por_campanha: [{ campanha: "[Loja]+VENDAS", chegadas: 50, visitantes: 32 }, { campanha: "", chegadas: 41, visitantes: 26 }, { campanha: "vazia", chegadas: 0, visitantes: 0 }],
  })!;
  confere(
    "lê a conta das chegadas pela bio",
    conta.chegadas === 726 && conta.deAnuncio === 91 && conta.semAnuncio === 635 && conta.visitantesDeAnuncio === 57 && conta.porCampanha.length === 2 &&
      conta.porCampanha[0].campanha === "[Loja] VENDAS" && lerChegadasPelaBio(null) === null,
  );
  confere("a parte de anúncio nunca passa do total", lerChegadasPelaBio({ chegadas: 3, de_anuncio: 9 })!.semAnuncio === 0);

  // O script da página da bio, rodado de verdade num navegador de mentira: é ele que diz ao GA4 de onde a visita veio.
  const script = scriptDaOrigemDaBio({ cookie: COOKIE_DO_ANUNCIO, marca: MARCA_DA_BIO, midiaPaga: MIDIA_PAGA.source });
  type Saida = { origem: { rede: string; utm: Record<string, string>; pago: boolean }; pagina: URLSearchParams | null };
  const abrir = (url: string, e: { cookies?: string; agente?: string } = {}): Saida => {
    const u = new URL(url);
    const window: { jkOrigemDaBio?: Saida["origem"]; jkPaginaComOrigem?: string } = {};
    vm.runInNewContext(script, {
      window, URL, URLSearchParams,
      location: { search: u.search, pathname: u.pathname, href: u.href },
      navigator: { userAgent: e.agente ?? noInstagram },
      document: { referrer: "", cookie: e.cookies ?? "" },
    });
    return { origem: window.jkOrigemDaBio!, pagina: window.jkPaginaComOrigem ? new URL(window.jkPaginaComOrigem).searchParams : null };
  };
  // O cookie como o navegador o entrega: o valor codificado, no meio de outros.
  const comAnuncio = (c: Chegada) => `_ga=GA1.1.1; ${COOKIE_DO_ANUNCIO}=${encodeURIComponent(anuncioParaCookie(c))}; outro=1`;
  const linkDoPerfil = `${loja}/bio?utm_source=ig&utm_medium=social&utm_content=link_in_bio&fbclid=BBB`;

  const organica = abrir(linkDoPerfil);
  confere(
    "bio sem anúncio antes: fica como o Instagram mandou, com a bio no termo",
    organica.pagina?.get("utm_medium") === "social" && organica.pagina.get("utm_content") === "link_in_bio" && organica.pagina.get("utm_term") === "bio" && !organica.origem.pago,
  );
  const deQuemClicou = abrir(linkDoPerfil, { cookies: comAnuncio(anuncio) });
  confere(
    "bio de quem clicou num anúncio: o GA4 recebe as UTMs do anúncio com _bio no fim da mídia",
    deQuemClicou.pagina?.get("utm_source") === "ig" && deQuemClicou.pagina.get("utm_medium") === "paid_bio" && deQuemClicou.pagina.get("utm_campaign") === anuncio.campaign &&
      deQuemClicou.pagina.get("utm_term") === anuncio.term && deQuemClicou.pagina.get("utm_content") === anuncio.content && deQuemClicou.pagina.get("utm_id") === "120210000000000001" &&
      deQuemClicou.pagina.get("fbclid") === "BBB" && deQuemClicou.origem.pago && deQuemClicou.origem.utm.utm_medium === "paid_bio" && !("utm_id" in deQuemClicou.origem.utm),
  );
  const aposOGoogle = abrir(linkDoPerfil, { cookies: comAnuncio(google) });
  confere(
    "depois de anúncio do Google sem UTM: google e cpc_bio, e a marca do Instagram sai",
    aposOGoogle.pagina?.get("utm_source") === "google" && aposOGoogle.pagina.get("utm_medium") === "cpc_bio" && !aposOGoogle.pagina.has("utm_content") && aposOGoogle.pagina.get("utm_id") === "21000000001",
  );
  const semEtiqueta = abrir(`${loja}/bio`, { cookies: comAnuncio(anuncio) });
  confere("link da bio sem etiqueta nenhuma, de quem clicou num anúncio, também herda", semEtiqueta.pagina?.get("utm_medium") === "paid_bio" && semEtiqueta.origem.rede === "instagram");
  const semEtiquetaSemAnuncio = abrir(`${loja}/bio`);
  confere("sem etiqueta e sem anúncio: Instagram reconhecido pelo aplicativo", semEtiquetaSemAnuncio.pagina?.get("utm_source") === "instagram" && semEtiquetaSemAnuncio.pagina.get("utm_campaign") === "link_na_bio");

  const anuncioNaBio = abrir(`${loja}/bio?utm_source=ig&utm_medium=paid&utm_campaign=Campanha+X&utm_term=Conjunto+Y&utm_content=Anuncio+Z`, { cookies: comAnuncio(google) });
  confere(
    "anúncio que leva direto para a bio: as UTMs dele ficam, só a mídia ganha _bio",
    anuncioNaBio.pagina?.get("utm_medium") === "paid_bio" && anuncioNaBio.pagina.get("utm_campaign") === "Campanha X" && anuncioNaBio.pagina.get("utm_term") === "Conjunto Y" &&
      anuncioNaBio.pagina.get("utm_content") === "Anuncio Z" && !anuncioNaBio.pagina.has("utm_id") && anuncioNaBio.origem.pago,
  );
  confere("mídia que já termina em _bio não ganha a marca duas vezes", abrir(`${loja}/bio?utm_source=ig&utm_medium=paid_bio&utm_campaign=X&utm_term=Y`).pagina === null);
  const soOGoogle = abrir(`${loja}/bio?gclid=Cj0abc`, { agente: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Safari/605.1.15" });
  confere("clique do Google sem UTM na bio: não inventa etiqueta, o GA4 lê o gclid", soOGoogle.pagina === null && soOGoogle.origem.pago);

  const noGrupo = abrir(`${loja}/grupo?utm_source=ig&utm_medium=paid&utm_campaign=Grupo&utm_term=Conjunto`, { cookies: comAnuncio(anuncio) });
  confere("no /grupo o anúncio leva direto para lá: nada muda", noGrupo.pagina === null && noGrupo.origem.utm.utm_medium === "paid");
  const grupoSemEtiqueta = abrir(`${loja}/guias/grupo`, { cookies: comAnuncio(anuncio) });
  confere("no /grupo sem etiqueta o cookie do anúncio não entra", grupoSemEtiqueta.pagina?.get("utm_campaign") === "grupo_de_ofertas" && grupoSemEtiqueta.pagina.get("utm_medium") === "social");

  const estragado = abrir(linkDoPerfil, { cookies: `${COOKIE_DO_ANUNCIO}=%E0%A4%A; outro=1` });
  confere("cookie estragado não derruba o script: a visita sai como sem anúncio", estragado.pagina?.get("utm_medium") === "social" && estragado.pagina.get("utm_term") === "bio");
  const semMidia = abrir(linkDoPerfil, { cookies: `${COOKIE_DO_ANUNCIO}=${encodeURIComponent("s=ig&c=So+a+campanha")}` });
  confere("cookie sem a mídia do anúncio é ignorado", semMidia.pagina?.get("utm_medium") === "social");
  const peloWhats = abrir(`${loja}/bio?o=whatsapp`, { agente: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Safari/605.1.15" });
  confere("a etiqueta curta continua valendo", peloWhats.pagina?.get("utm_source") === "whatsapp" && !peloWhats.pagina.has("o"));
  let recusou = false;
  try {
    scriptDaOrigemDaBio({ cookie: "jk_ad)|(", marca: MARCA_DA_BIO, midiaPaga: MIDIA_PAGA.source });
  } catch {
    recusou = true;
  }
  confere("nome de cookie que quebraria a expressão é recusado", recusou);
}

console.log("\nSugestões de melhoria");
{
  const eu = "11111111-2222-4333-8444-555555555555";
  const roadmap = lerRoadmap({
    diretoria: true,
    itens: [
      { id: 3, criada_em: "2026-11-17T20:00:00Z", minha: false, autor: "Pessoa de Ensaio", tela: "/admin/consulta", tela_nome: "Vendas › Consulta", aparelho: "celular", janela: "390x844", texto: "Filtro por loja", imagens: [`${eu}/aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee.webp`, "../fora.webp", 7], estado: "nova" },
      { id: 2, criada_em: "2026-11-16T20:00:00Z", minha: true, tela: "/admin", texto: "Outra", estado: "feita", resposta: "Pronto", estado_por: "Diretoria de Ensaio" },
      { id: 0, criada_em: "2026-11-16T20:00:00Z", texto: "sem id" },
      { id: 4, criada_em: "2026-11-16T20:00:00Z", texto: "   " },
      { id: 5, criada_em: "2026-11-15T20:00:00Z", texto: "Estado desconhecido vira nova", estado: "inventado", aparelho: "tablet" },
    ],
  })!;
  confere("lê o roadmap e descarta linha sem id ou sem texto", roadmap.diretoria && roadmap.itens.map((s) => s.id).join() === "3,2,5");
  confere("só guarda caminho de print no formato do servidor", roadmap.itens[0].imagens.length === 1 && roadmap.itens[0].imagens[0].startsWith(eu));
  confere("estado e aparelho desconhecidos não passam", roadmap.itens[2].estado === "nova" && roadmap.itens[2].aparelho === null);
  confere("formato estranho não vira lista", lerRoadmap(null) === null && lerRoadmap({ itens: "x" }) === null);
  const conta = contarPorEstado(roadmap.itens);
  confere("conta por estado, e abertas são nova, planejada e em andamento", conta.nova === 2 && conta.feita === 1 && conta.recusada === 0 && ABERTAS.join() === "nova,planejada,em_andamento");
  confere("só tela do painel vira link", telaDoPainel("/admin/consulta") && telaDoPainel("/admin") && !telaDoPainel("https://outro.site/admin") && !telaDoPainel("/admin/../../x?y=1"));
  confere(
    "aceita envio do domínio da JK, da própria prévia e do computador local fora da produção",
    origemDaCasa("https://www.jkaliancas.com.br", "jk-portal.vercel.app", true) &&
      origemDaCasa("https://jk-portal-git-x.vercel.app", "jk-portal-git-x.vercel.app", true) &&
      origemDaCasa("http://localhost:3000", "localhost:3000", false),
  );
  confere(
    "recusa envio de outro site, sem origem, ou do computador local em produção",
    !origemDaCasa("https://outro.site", "jk-portal.vercel.app", true) &&
      !origemDaCasa(null, "jk-portal.vercel.app", true) &&
      !origemDaCasa("https://jkaliancas.com.br.outro.site", "jk-portal.vercel.app", true) &&
      !origemDaCasa("http://localhost:3000", "jk-portal.vercel.app", true),
  );
}

console.log("\nPadrão de UTM (Links e UTMs)");
{
  // O padrão preenchido como o Meta e o Google preenchem, lido pela MESMA regra da chegada.
  const doMeta = new URLSearchParams(
    PARAMETROS_DO_META.replace("{{site_source_name}}", "ig").replace(/\{\{campaign\.name\}\}/g, "Vendas Black").replace(/\{\{campaign\.id\}\}/g, "120200000000001")
      .replace("{{adset.name}}", "SP 25-45").replace("{{adset.id}}", "120200000000002").replace("{{ad.name}}", "Reels Kelvin").replace("{{ad.id}}", "120200000000003"),
  );
  const chegouMeta = lerChegada({
    url: `https://www.jkaliancas.com.br/?${doMeta}`,
    agente: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36",
    daCasa: (h: string) => h === "jkaliancas.com.br",
    canalDaEtiqueta: canalDaOrigem,
  });
  confere("Meta: cai no canal Instagram e Facebook", chegouMeta?.canal === "meta", String(chegouMeta?.canal));
  confere("Meta: mídia paga", MIDIA_PAGA.test(doMeta.get("utm_medium") ?? ""));
  confere("Meta: os três números entram nos códigos", ["120200000000001", "120200000000002", "120200000000003"].every((n) => chegouMeta?.ids.includes(n)), JSON.stringify(chegouMeta?.ids));
  confere("Meta: fb e an também são Instagram e Facebook", ["fb", "an", "msg"].every((s) => canalDaOrigem(s) === "meta"));
  const doGoogle = new URLSearchParams(SUFIXO_DO_GOOGLE.replace(/\{campaignid\}/g, "23000000001").replace("{keyword}", "alianca de ouro").replace("{creative}", "700000000001"));
  confere("Google: utm_source google cai em Google Ads", canalDaOrigem(doGoogle.get("utm_source")) === "google_ads");
  confere("Google: cpc é mídia paga", MIDIA_PAGA.test(doGoogle.get("utm_medium") ?? ""));

  // Link sem anúncio: nenhum atalho pode contar como anúncio, e cada um cai no canal que promete.
  for (const a of ATALHOS) {
    const l = montarLink({ destino: "https://www.jkaliancas.com.br/aliancas", source: a.source, medium: a.medium, campaign: "Black 2026" });
    confere(`atalho ${a.nome}: canal ${a.canal}, sem aviso de anúncio`, l.canal === a.canal && l.avisos.length === 0 && !MIDIA_PAGA.test(a.medium), JSON.stringify(l));
  }
  const troca = montarLink({ destino: "jkaliancas.com.br/produto?cor=ouro&utm_source=velho&utm_medium=x", source: "WhatsApp", medium: "Grupo", campaign: "Natal Ação 2026", content: "Anel @Solitário" });
  confere(
    "troca a UTM velha, mantém o resto e escreve sem acento",
    troca.url === "https://jkaliancas.com.br/produto?cor=ouro&utm_source=whatsapp&utm_medium=grupo&utm_campaign=natal_acao_2026&utm_content=anel_solitario",
    String(troca.url),
  );
  confere("meio paid num link manual vira aviso", montarLink({ destino: "jkaliancas.com.br", source: "instagram", medium: "paid", campaign: "x" }).avisos.some((a) => a.includes("ANÚNCIO")));
  confere("destino de fora da JK vira aviso", montarLink({ destino: "outro.site/x", source: "email", medium: "email", campaign: "x" }).avisos.some((a) => a.includes("não é da JK")));
  confere("sem campanha não monta", montarLink({ destino: "jkaliancas.com.br", source: "email", medium: "email", campaign: "" }).url === null);
  confere("etiqueta: '@Ana Paula ' vira 'ana_paula'", etiqueta("@Ana Paula ") === "ana_paula");
}

// Appmax: o que foi descontado de cada venda, lido da API (cartão 78). Os números são os de dois pedidos reais
// de 23/11/2026, lidos na tela "Ver taxas" da Appmax.
{
  const cartao = lerLiquido({
    data: { site: "Jk Aliancas", currency: "BRL", producer: { total_order: 500.27, total_liquid: 481.82, interest: null, installment_fee: null,
      processing_fee: [{ key: "Taxa de processamento (3.49%)", value: "17.46", internal_name: "creditcard-processing-rate" }, { key: "Taxa de Gateway e Antifraude", value: "0.99", internal_name: "gateway-antifraud" }] }, total: 481.82 },
  });
  confere("Appmax cartão: total 500,27 e líquido 481,82", cartao?.totalPedido === 500.27 && cartao?.liquido === 481.82, JSON.stringify(cartao));
  confere("Appmax cartão: descontou 18,45 (17,46 de processamento e 0,99 de gateway)", cartao?.descontado === 18.45 && cartao?.taxaProcessamento === 17.46 && cartao?.taxaGateway === 0.99, JSON.stringify(cartao));
  const pix = lerLiquido({ data: { producer: { total_order: "398.71", total_liquid: "394.17", processing_fee: [{ key: "Taxa de processamento (0.89%)", value: "3.55", internal_name: "pix-processing-rate" }, { key: "Taxa de Gateway", value: "0.99" }] } } });
  confere("Appmax Pix: valores em texto, descontou 4,54", pix?.descontado === 4.54 && pix?.taxaProcessamento === 3.55 && pix?.taxaGateway === 0.99, JSON.stringify(pix));
  const parcelado = lerLiquido({ data: { producer: { total_order: 100, total_liquid: 90, installment_fee: 4, processing_fee: [{ key: "Taxa de processamento (3.49%)", value: "3.49" }] } } });
  confere("Appmax: a taxa de parcelamento fora da lista entra", parcelado?.taxaParcelamento === 4 && parcelado?.descontado === 10, JSON.stringify(parcelado));
  confere("Appmax: resposta sem o líquido não é lida", lerLiquido({ data: { producer: { total_order: 10 } } }) === null && lerLiquido({ erro: "x" }) === null && lerLiquido(null) === null);
  const medida = taxaMedida([
    { meio: "credit_card", total_pedido: 500.27, descontado: 18.45, taxa_processamento: 17.46, taxa_gateway: 0.99, taxa_parcelamento: 0 },
    { meio: "pix", total_pedido: 398.71, descontado: 4.54, taxa_processamento: 3.55, taxa_gateway: 0.99, taxa_parcelamento: 0 },
  ]);
  confere("Appmax: taxa efetiva medida = 22,99 / 898,98 = 2,56%", medida.pedidos === 2 && Math.abs((medida.taxaEfetiva ?? 0) - 22.99 / 898.98) < 1e-9 && medida.descontadoPorVenda === 11.5, JSON.stringify(medida));
  confere("Appmax: sem venda não há taxa", taxaMedida([]).taxaEfetiva === null);

  // O número do pedido da Appmax dentro do pedido da Tray (pedido 11851, de 18/11/2026).
  const doPedido = appmaxDoPedido({
    id: "11851", store_note: "18/11/2026 20:18:14 Pedido em 7 vezes de R$ 57.10 através do Cartão de Crédito Mastercard - Appmax -", payment_method_type: "credit_card",
    Payment: [{ Payment: { method: "Cartão de Crédito - Appmax", note: "133444274 |  | 18/11/2026 20:18:20 |  |  | 133444274", unique_number: "AM-133444274" } }],
  });
  confere("Appmax: acha o 133444274, em 7 vezes, no cartão", doPedido?.id === 133444274 && doPedido?.parcelas === 7 && doPedido?.meio === "credit_card", JSON.stringify(doPedido));
  const soNota = appmaxDoPedido({ id: 1, Payment: [{ method: "Pix - Appmax", note: "133894742 | x" }], payment_method_type: "pix" });
  confere("Appmax: sem unique_number, vale o começo da nota quando o meio é Appmax", soNota?.id === 133894742 && soNota?.meio === "pix" && soNota?.parcelas === null, JSON.stringify(soNota));
  confere("Appmax: pedido pago por outro meio ou sem pagamento não tem vínculo",
    appmaxDoPedido({ Payment: [{ Payment: { method: "Boleto", note: "123456 | x" } }] }) === null && appmaxDoPedido({ Payment: [] }) === null && appmaxDoPedido({}) === null);
}

// A cascata de uma venda: do valor pago até o que sobrou (cartão 80).
{
  // Pedido de R$ 500,27 no cartão, com R$ 30,47 de frete pago pelo cliente (o de 23/11/2026): a Appmax descontou R$ 18,45.
  const base = {
    total: 500.27, freteCobrado: 30.47,
    taxaReal: { processamento: 17.46, gateway: 0.99, descontado: 18.45 },
    parametros: { taxa: 0.0232, tarifaFixa: 0.99, imposto: 0.06, frete: 25, embalagem: 10 },
    itens: [{ nome: "Par de Alianças Viena", quantidade: 1, custo: 98.5, falta: null }, { nome: "Brinco Semijoia", quantidade: 1, custo: 80, falta: null }],
    anuncioPorVenda: 25,
  };
  const c = montarCascata(base);
  const de = (t: string) => c.linhas.find((l) => l.tipo === t);
  confere("cascata: taxa real 18,45, imposto 30,02 e custo 178,50", de("taxa")?.valor === 18.45 && de("taxa")?.origem === "real" && de("imposto")?.valor === 30.02 && de("custo")?.valor === 178.5, JSON.stringify(c.linhas));
  confere("cascata: frete pago pelo cliente é repassado (30,47) e o anúncio entra", de("frete")?.valor === 30.47 && de("anuncio")?.valor === 25);
  confere("cascata: sobra = 500,27 - 292,44 = 207,83, completa", c.descontos === 292.44 && c.sobra === 207.83 && c.completa && c.faltam.length === 0, JSON.stringify({ d: c.descontos, s: c.sobra }));
  confere("cascata: a sobra sobre o total é 41,5%", Math.abs((c.fracao ?? 0) - 207.83 / 500.27) < 1e-9);

  // Sem leitura da Appmax cai na média da Margem, marcada como estimativa.
  const semLeitura = montarCascata({ ...base, taxaReal: null });
  confere("cascata: sem leitura, a taxa é a da Margem (estimada) e diz isso", semLeitura.linhas[0].origem === "estimado" && semLeitura.linhas[0].valor === Math.round((500.27 * 0.0232 + 0.99) * 100) / 100, JSON.stringify(semLeitura.linhas[0]));

  // Cartão 103: a antecipação entra por cima da taxa lida e da média, porque a Appmax não a devolve.
  const medias = { taxaFracao: 0.0252, impostoFracao: null, freteGratis: null, embalagem: null, pecasFracao: null, antecipacao: 0.01 };
  const comAntec = montarCascata({ ...base, medias });
  confere("cascata: a antecipação soma à taxa lida (18,45 + 1% de 500,27)", comAntec.linhas[0].valor === Math.round((18.45 + 5.0027) * 100) / 100 && /antecipação/.test(comAntec.linhas[0].detalhe), JSON.stringify(comAntec.linhas[0]));
  const mediaAntec = montarCascata({ ...base, taxaReal: null, medias });
  confere("cascata: e soma à média medida (2,52% + 1%)", mediaAntec.linhas[0].valor === Math.round(500.27 * 0.0352 * 100) / 100 && mediaAntec.linhas[0].origem === "media", JSON.stringify(mediaAntec.linhas[0]));

  // Frete grátis usa o médio; o que não tem número vira "falta", e a sobra deixa de ser completa.
  const vazia = montarCascata({ ...base, freteCobrado: 0, parametros: { taxa: null, tarifaFixa: null, imposto: null, frete: null, embalagem: null }, taxaReal: null, anuncioPorVenda: null,
    itens: [{ nome: "Anel", quantidade: 2, custo: null, falta: "Falta o preço do grama do ouro 18k" }] });
  confere("cascata: sem parâmetros nem custo, tudo vira falta e nada vira zero", vazia.linhas.every((l) => l.origem === "falta" && l.valor === null) && vazia.descontos === 0 && vazia.sobra === 500.27 && !vazia.completa && vazia.faltam.length === 6, JSON.stringify(vazia.faltam));
  const gratis = montarCascata({ ...base, freteCobrado: 0 });
  confere("cascata: frete grátis usa o frete médio da Margem (25)", gratis.linhas.find((l) => l.tipo === "frete")?.valor === 25 && gratis.linhas.find((l) => l.tipo === "frete")?.origem === "estimado");

  // Custo parcial: soma o que tem, marca falta e diz quantas peças faltam. Quantidade multiplica.
  const parcial = montarCascata({ ...base, itens: [{ nome: "A", quantidade: 2, custo: 50, falta: null }, { nome: "B", quantidade: 1, custo: null, falta: "Sem custo" }] });
  const custoParcial = parcial.linhas.find((l) => l.tipo === "custo");
  confere("cascata: custo parcial soma 2 x 50 = 100, é falta e diz que falta 1 de 2", custoParcial?.valor === 100 && custoParcial?.origem === "falta" && custoParcial.detalhe.includes("Falta o custo de 1 peça") && custoParcial.detalhe.includes("de 2 no pedido") && !parcial.completa, JSON.stringify(custoParcial));

  // A média de várias vendas.
  const m = mediaDasCascatas([c, montarCascata({ ...base, total: 400, freteCobrado: 0, taxaReal: { processamento: 3.55, gateway: 0.99, descontado: 4.54 } })]);
  confere("cascata: média de duas vendas soma total e sobra e conta as completas", m.vendas === 2 && m.total === 900.27 && m.completas === 2 && m.porTipo.taxa === Math.round(((18.45 + 4.54) / 2) * 100) / 100, JSON.stringify(m));
  confere("cascata: média sem venda não inventa número", mediaDasCascatas([]).fracao === null && mediaDasCascatas([]).porTipo.custo === null);

  // O que falta numa venda conta zero NELA, para as linhas e a sobra fecharem com o ticket médio.
  const semAnuncio = montarCascata({ ...base, anuncioPorVenda: null });
  const mista = mediaDasCascatas([c, semAnuncio]);
  confere("cascata: a média de uma linha divide por todas as vendas (25 em uma, falta na outra = 12,50)", mista.porTipo.anuncio === 12.5 && mista.comNumero.anuncio === 1 && mista.inteiras.anuncio === 1, JSON.stringify(mista.porTipo));
  const soma = Object.values(mista.porTipo).reduce<number>((s, v) => s + (v ?? 0), 0);
  confere("cascata: ticket médio = soma das linhas + sobra média", Math.abs(mista.total / 2 - soma - mista.sobra / 2) < 0.02, `${mista.total / 2} vs ${soma + mista.sobra / 2}`);
  confere("cascata: conta em quantas vendas cada linha está em falta (mesmo com valor parcial)", mediaDasCascatas([vazia, c]).faltaEm.custo === 1, JSON.stringify(mediaDasCascatas([vazia, c]).faltaEm));
  confere("cascata: linha que nenhuma venda tem fica nula", mediaDasCascatas([vazia]).porTipo.imposto === null && mediaDasCascatas([vazia]).inteiras.imposto === 0);
}

// Os custos da empresa como médias por venda, e o CPA ideal (cartão 81). Os números são os da lista de Custos e
// dos 217 pedidos pagos de 30 dias em 23/11/2026.
{
  const desp: DespesaParaMedia[] = [
    { nome: "Anúncios", categoria: "anuncios", tipo: "mensal", valor: 25378.68, ativo: true },
    { nome: "Frete", categoria: "frete", tipo: "mensal", valor: 4000, ativo: true },
    { nome: "Taxas de cartão", categoria: "impostos_e_taxas", tipo: "mensal", valor: 9838.26, ativo: true },
    { nome: "Impostos", categoria: "impostos_e_taxas", tipo: "mensal", valor: 5902.95, ativo: true },
    { nome: "Caixinha das alianças", categoria: "embalagem", tipo: "mensal", valor: 2068, ativo: true },
    { nome: "Caixa de envio", categoria: "embalagem", tipo: "por_pedido", valor: 3.33, ativo: true },
    { nome: "Caixa de papelão", categoria: "embalagem", tipo: "por_pedido", valor: 2.57, ativo: true },
    { nome: "Papel de seda", categoria: "embalagem", tipo: "por_pedido", valor: 0.82, ativo: true },
    { nome: "Cartão de garantia", categoria: "embalagem", tipo: "por_pedido", valor: 0.49, ativo: true },
    { nome: "Folha de pagamento", categoria: "pessoal", tipo: "mensal", valor: 21504, ativo: true },
    { nome: "Locação", categoria: "estrutura", tipo: "mensal", valor: 2000, ativo: true },
    { nome: "Tray", categoria: "plataformas", tipo: "mensal", valor: 1505.48, ativo: true },
    { nome: "Antigo", categoria: "pessoal", tipo: "mensal", valor: 520, ativo: false },
  ];
  const fator = 30 / 30.4375;
  const entrada = { despesas: desp, dias: 30, vendas: 217, faturamento: 88590.98, freteCobradoTotal: 1622.8, vendasComFreteCobrado: 40, taxaMedida: { total: 88000, descontado: 2200, pedidos: 216 }, anuncioReal: 21287.7, custoDasPecas: null };
  const m = calcularMedias(entrada);
  confere("médias: embalagem = R$ 7,21 por pedido mais a caixinha mensal rateada", m.embalagem?.porPedido === 7.21 && Math.abs((m.embalagem?.mensalRateada ?? 0) - (2068 * fator) / 217) < 0.006 && Math.abs((m.embalagem?.porVenda ?? 0) - (7.21 + (2068 * fator) / 217)) < 0.011, JSON.stringify(m.embalagem));
  const custoFrete = 4000 * fator;
  confere("médias: frete custa 3.942 no período, clientes pagaram 1.622,80", Math.abs((m.frete?.custoNoPeriodo ?? 0) - custoFrete) < 0.006 && m.frete?.cobradoNoPeriodo === 1622.8, JSON.stringify(m.frete));
  confere("médias: o frete grátis custa o que sobra do custo, por pedido de frete grátis (177)", Math.abs((m.frete?.porVendaGratis ?? 0) - (custoFrete - 1622.8) / 177) < 0.006 && Math.abs((m.frete?.liquidoPorVenda ?? 0) - (custoFrete - 1622.8) / 217) < 0.006, JSON.stringify(m.frete));
  confere("médias: imposto é o valor do período sobre o faturamento, só a linha 'Impostos'", Math.abs((m.imposto?.fracao ?? 0) - (5902.95 * fator) / 88590.98) < 1e-9, JSON.stringify(m.imposto));
  confere("médias: a taxa do cartão da lista (a estimativa de 10%) não entra, vale a medida", Math.abs((m.taxa?.fracao ?? 0) - 2200 / 88000) < 1e-9);
  confere("médias: o fixo soma pessoas, estrutura e plataformas, sem anúncio, frete, taxa nem o inativo", Math.abs((m.fixo?.noPeriodo ?? 0) - (21504 + 2000 + 1505.48) * fator) < 0.011, JSON.stringify(m.fixo));
  confere("médias: o anúncio é o gasto real dividido pelas vendas (98,10)", m.anuncio?.porVenda === 98.1, JSON.stringify(m.anuncio));
  confere("médias: ticket de R$ 408,25 e sem custo das peças fica nulo", m.ticket === 408.25 && m.pecas === null);
  const poucas = calcularMedias({ ...entrada, custoDasPecas: { vendas: 10, receita: 4000, custo: 1000 } });
  const muitas = calcularMedias({ ...entrada, custoDasPecas: { vendas: 60, receita: 24000, custo: 6000 } });
  confere("médias: peças só viram média confiável com 15 vendas e 20% de cobertura", poucas.pecas?.confiavel === false && muitas.pecas?.confiavel === true && Math.abs((muitas.pecas?.fracaoDaReceita ?? 0) - 0.25) < 1e-9, JSON.stringify([poucas.pecas, muitas.pecas]));
  confere("médias: sem despesa de frete nem de embalagem, essas médias não existem", calcularMedias({ ...entrada, despesas: desp.filter((d) => d.categoria !== "frete" && d.categoria !== "embalagem") }).frete === null && calcularMedias({ ...entrada, despesas: [] }).embalagem === null);
  const semCaixinha = calcularMedias({ ...entrada, caixinhaNoProduto: true });
  confere("médias: com a caixinha no custo do produto (cartão 82), ela sai da embalagem e o resto fica", semCaixinha.embalagem?.porVenda === 7.21 && semCaixinha.embalagem?.mensalRateada === 0 && semCaixinha.fixo?.noPeriodo === m.fixo?.noPeriodo, JSON.stringify(semCaixinha.embalagem));
  confere("médias: sem venda nada é dividido", calcularMedias({ ...entrada, vendas: 0, faturamento: 0 }).embalagem === null && calcularMedias({ ...entrada, vendas: 0, faturamento: 0 }).ticket === null);
  // Cartão 99: a venda por fora divide o fixo, a embalagem rateada, o imposto e o anúncio; o frete e o ticket ficam na loja.
  const comPorFora = calcularMedias({ ...entrada, porFora: { vendas: 43, valor: 18000 } });
  confere("por fora: o fixo e o anúncio se dividem por 260 vendas, não 217", comPorFora.vendasTotais === 260 && Math.abs((comPorFora.fixo?.porVenda ?? 0) - (m.fixo!.noPeriodo / 260)) < 0.006 && comPorFora.anuncio?.porVenda === Math.round((21287.7 / 260) * 100) / 100, JSON.stringify([comPorFora.fixo, comPorFora.anuncio]));
  confere("por fora: o imposto é sobre o faturamento somado", Math.abs((comPorFora.imposto?.fracao ?? 0) - (5902.95 * fator) / (88590.98 + 18000)) < 1e-9);
  confere("por fora: o frete e o ticket continuam da loja", JSON.stringify(comPorFora.frete) === JSON.stringify(m.frete) && comPorFora.ticket === m.ticket && comPorFora.faturamentoTotal === Math.round((88590.98 + 18000) * 100) / 100);
  confere("por fora: sem venda por fora, nada muda", JSON.stringify(calcularMedias({ ...entrada, porFora: { vendas: 0, valor: 0 } }).fixo) === JSON.stringify(m.fixo) && m.vendasTotais === 217 && m.porFora === null);

  // O CPA ideal: o ticket menos o que muda com a venda. O fixo só entra no CPA de lucro.
  const base = { ticket: 408.25, pecas: 150, taxa: 10.25, imposto: 27.2, frete: 18.43, embalagem: 16.6, fixo: 179.5, margemMinima: 0.1, cpaReal: 98.1 };
  const cpa = calcularCpaIdeal(base);
  confere("CPA: contribuição = 408,25 - 222,48 = 185,77 e o CPA de empate é ela", cpa.contribuicao === 185.77 && cpa.cpaDeEmpate === 185.77 && !cpa.parcial, JSON.stringify(cpa));
  confere("CPA: com a margem mínima de 10% sobra 185,77 - 40,83", Math.abs((cpa.cpaComMargem ?? 0) - (185.77 - 40.825)) < 0.011, String(cpa.cpaComMargem));
  confere("CPA: o de lucro desconta o fixo (185,77 - 179,50 = 6,27)", Math.abs((cpa.cpaDeLucro ?? 0) - 6.27) < 0.011, String(cpa.cpaDeLucro));
  confere("CPA: o real de 98,10 está entre o ideal e o de empate", cpa.situacao === "acima_do_ideal" && Math.abs((cpa.roasReal ?? 0) - 408.25 / 98.1) < 1e-9);
  confere("CPA: ROAS de empate = ticket / CPA de empate", Math.abs((cpa.roasDeEmpate ?? 0) - 408.25 / 185.77) < 1e-9);
  confere("CPA: real acima do empate é ruim, abaixo do ideal é dentro, sem gasto não compara",
    calcularCpaIdeal({ ...base, cpaReal: 200 }).situacao === "acima_do_empate" && calcularCpaIdeal({ ...base, cpaReal: 5 }).situacao === "dentro" && calcularCpaIdeal({ ...base, cpaReal: null }).situacao === "sem_gasto");
  const parcial = calcularCpaIdeal({ ...base, pecas: null, embalagem: null });
  confere("CPA: sem o custo das peças e da embalagem fica parcial e diz o que falta", parcial.parcial && parcial.faltam.join() === "custo das peças,embalagem" && parcial.contribuicao === 408.25 - (10.25 + 27.2 + 18.43), JSON.stringify(parcial.faltam));
  // A meta de anúncio (cartão 97): 15% do ticket, contra o real.
  const meta = calcularCpaDaMeta(cpa, { anuncio: 0.15, margemIdeal: 0.25, margemMinima: 0.1 })!;
  confere("meta: 15% de 408,25 = 61,24 por venda, ROAS 6,7", meta.cpaMeta === 61.24 && Math.abs(meta.roasMeta - 1 / 0.15) < 1e-9, JSON.stringify(meta));
  confere("meta: o real de 98,10 passa da meta em 36,86", meta.passou === 36.86, String(meta.passou));
  confere("meta: sobra = contribuição - meta, e o lucro desconta o fixo", meta.sobra === 124.53 && meta.lucro === Math.round((124.53 - 179.5) * 100) / 100, JSON.stringify([meta.sobra, meta.lucro]));
  confere("meta: sem meta gravada não há conta", calcularCpaDaMeta(cpa, { anuncio: null, margemIdeal: 0.25, margemMinima: 0.1 }) === null);
  // O volume (cartão 98): quantas vendas fazem o fixo caber.
  const comVolume = calcularCpaIdeal({ ...base, vendas: 200 });
  confere("volume: fixo do período = fixo por venda x vendas", comVolume.volume?.fixoNoPeriodo === 35900 && comVolume.volume?.vendas === 200, JSON.stringify(comVolume.volume));
  confere("volume: com o anúncio de hoje, 35.900 / (185,77 - 98,10) vendas", comVolume.volume?.vendasParaOFixo === Math.ceil(35900 / (185.77 - 98.1)));
  const metaComVolume = calcularCpaDaMeta(comVolume, { anuncio: 0.15, margemIdeal: 0.25, margemMinima: 0.1 })!;
  confere("volume na meta: 35.900 / sobra de 124,53, e a verba é a meta x vendas", metaComVolume.volume?.vendasParaOFixo === Math.ceil(35900 / 124.53) && metaComVolume.verba?.naMeta === 12248 && metaComVolume.verba?.hoje === 19620, JSON.stringify([metaComVolume.volume, metaComVolume.verba]));
  confere("volume: sem vendas não há conta", calcularCpaIdeal(base).volume === null);
  confere("CPA: sem custo fixo e sem margem mínima, o ideal é o de empate (nada vira zero)", calcularCpaIdeal({ ...base, fixo: null, margemMinima: null }).cpaDeLucro === null && calcularCpaIdeal({ ...base, fixo: null, margemMinima: null }).cpaComMargem === null);

  // A cascata de um pedido SEM leitura: tudo o que não tem o exato vem da média, e diz que é média.
  const sem = montarCascata({
    total: 400, freteCobrado: 0, taxaReal: null,
    parametros: { taxa: null, tarifaFixa: null, imposto: null, frete: null, embalagem: null },
    itens: [{ nome: "Aliança", quantidade: 2, custo: null, falta: "Sem custo", preco: 150 }, { nome: "Anel", quantidade: 1, custo: 40, falta: null, preco: 100 }],
    anuncioPorVenda: 98.1,
    medias: { taxaFracao: 0.025, impostoFracao: 0.0666, freteGratis: 13.1, embalagem: 16.6, pecasFracao: 0.25 },
  });
  const l = (t: string) => sem.linhas.find((x) => x.tipo === t);
  confere("cascata com médias: taxa 2,5% = 10,00, imposto 6,66% = 26,64, frete grátis 13,10, embalagem 16,60",
    l("taxa")?.valor === 10 && l("imposto")?.valor === 26.64 && l("frete")?.valor === 13.1 && l("embalagem")?.valor === 16.6 && ["taxa", "imposto", "frete", "embalagem"].every((t) => l(t)?.origem === "media"), JSON.stringify(sem.linhas));
  confere("cascata com médias: a peça sem custo entra pela média (2 x 150 x 25% = 75) somada ao custo exato de 40", l("custo")?.valor === 115 && l("custo")?.origem === "media", JSON.stringify(l("custo")));
  confere("cascata com médias: sem nenhuma linha em falta a sobra é completa", sem.completa && sem.faltam.length === 0, JSON.stringify(sem.faltam));
  const comParametro = montarCascata({ total: 400, freteCobrado: 0, taxaReal: null, parametros: { taxa: null, tarifaFixa: null, imposto: 0.05, frete: 20, embalagem: 5 }, itens: [], anuncioPorVenda: null, medias: { taxaFracao: 0.025, impostoFracao: 0.0666, freteGratis: 13.1, embalagem: 16.6, pecasFracao: null } });
  const lp = (t: string) => comParametro.linhas.find((x) => x.tipo === t);
  confere("cascata: o parâmetro da Margem vence a média, e vem como estimado", lp("imposto")?.valor === 20 && lp("imposto")?.origem === "estimado" && lp("frete")?.valor === 20 && lp("embalagem")?.valor === 5);
  const semCobertura = montarCascata({ total: 400, freteCobrado: 0, taxaReal: null, parametros: { taxa: null, tarifaFixa: null, imposto: null, frete: null, embalagem: null }, itens: [{ nome: "A", quantidade: 1, custo: null, falta: "Sem custo", preco: 100 }], anuncioPorVenda: null, medias: { taxaFracao: null, impostoFracao: null, freteGratis: null, embalagem: null, pecasFracao: null } });
  confere("cascata: sem cobertura mínima a peça sem custo continua em falta", semCobertura.linhas.find((x) => x.tipo === "custo")?.origem === "falta");

  // Os parâmetros que a conta usa: o da Margem vence, o vazio cai na média da lista de Custos.
  const efet = parametrosComMedias(
    { cotacao18k: null, cotacao10k: null, cotacaoPrata: null, prataGramasPorMm: null, prataResto: null, taxa: 0.0232, imposto: null, frete: 5, embalagem: null, margemMinima: null },
    { imposto: 0.0666, frete: 10.95, embalagem: 16.6 },
  );
  confere("parâmetros: imposto e embalagem vazios caem na lista de Custos, o frete preenchido vence",
    efet.efetivos.imposto === 0.0666 && efet.efetivos.embalagem === 16.6 && efet.efetivos.frete === 5 && efet.origens.imposto === "custos" && efet.origens.frete === "margem" && efet.origens.embalagem === "custos", JSON.stringify(efet.origens));
  confere("parâmetros: sem média e sem valor continua vazio", parametrosComMedias({ cotacao18k: null, cotacao10k: null, cotacaoPrata: null, prataGramasPorMm: null, prataResto: null, taxa: null, imposto: null, frete: null, embalagem: null, margemMinima: null }, null).efetivos.imposto === null);
}

console.log("\nOnde o cliente conheceu a JK (cartão 118)");
{
  confere("resposta: só as da lista", lerResposta("instagram") === "instagram" && lerResposta("orkut") === null && lerResposta(undefined) === null);
  confere("resposta x UTM: Instagram bate com Meta e com o link da bio; Google com o anúncio e com o orgânico",
    bateComAUtm("instagram", "meta") === true && bateComAUtm("instagram", "bio") === true && bateComAUtm("google", "google_organico") === true && bateComAUtm("instagram", "google_ads") === false);
  confere("resposta sem canal (indicação, loja) não é conferida", bateComAUtm("indicacao", "direto") === null && bateComAUtm("loja", null) === null);
  const lidas = lerRespostasDoBanco([
    { pedido: 1, resposta: "instagram", situacao: "pago", canal: "google_ads" },
    { pedido: 2, resposta: "instagram", situacao: "pago", canal: "meta" },
    { pedido: 3, resposta: "instagram", situacao: "aguardando", canal: "google_ads" },
    { pedido: 4, resposta: "indicacao", situacao: "pago", canal: "direto" },
    { pedido: 5, resposta: "xyz", situacao: "pago", canal: "meta" },
    { pedido: 0, resposta: "google", situacao: "pago", canal: "google_ads" },
  ]);
  confere("respostas do banco: resposta fora da lista e pedido inválido ficam de fora", lidas.length === 4);
  const cruz = cruzarRespostas(lidas);
  const insta = cruz.find((l) => l.resposta === "instagram")!;
  confere("cruzamento: a resposta mais dada primeiro, com pagos, quantas batem e o canal da UTM nos outros",
    cruz[0].resposta === "instagram" && insta.pedidos === 3 && insta.pagos === 2 && insta.batem === 1 && insta.utmMaisComum?.canal === "google_ads" && insta.utmMaisComum.pedidos === 2, JSON.stringify(insta));
  confere("cruzamento: indicação não tem conferência com a UTM", cruz.find((l) => l.resposta === "indicacao")!.batem === null);
  confere("respostas sem travessão", !RESPOSTAS.some((r) => /[—–]/.test(r.nome)));
  // A lista do coletor (public/o.js) é a mesma da lib e do check do banco: mudou uma, mudam as três.
  const coletor = (await import("node:fs")).readFileSync(new URL("../public/o.js", import.meta.url), "utf8");
  const doColetor = [...(coletor.match(/var RESPOSTAS = \[([\s\S]*?)\];/)?.[1] ?? "").matchAll(/\["([a-z_]+)",/g)].map((m) => m[1]).sort().join();
  confere("as respostas do coletor são as mesmas da lib", doColetor === RESPOSTAS.map((r) => r.chave).sort().join(), doColetor);
}

// Fila da fábrica: período e ordem escolhidos (cartão 123).
{
  const b = { cliente: null, cidade: null, entrega: null, rastreio: null, nota: null, pecas: [] as { nome: string; referencia: string | null; info: string | null }[], etapa: "a_produzir" };
  // Chegam na ordem de chegada, como a função do banco devolve.
  const fila = [
    { ...b, pedido: 1, dia: "2026-11-01", os: 1003 },
    { ...b, pedido: 2, dia: "2026-11-01", os: null, prazo: "2026-11-20" },
    { ...b, pedido: 3, dia: "2026-11-05", os: 1001, prioridade: "urgente" as const },
    { ...b, pedido: 4, dia: "2026-11-09", os: 1002, prazo: "2026-11-12" },
    { ...b, pedido: 5, dia: "2026-11-12", os: null },
  ];
  const ids = (o: Parameters<typeof ordenarComo>[1], final = false) => ordenarComo(fila, o, final).map((p) => p.pedido).join(",");
  confere("ordem mais antigo: pelo dia, o mesmo dia pela chegada, sem urgente furando", ids("antigo") === "1,2,3,4,5", ids("antigo"));
  confere("ordem mais recente: o contrário exato", ids("recente") === "5,4,3,2,1", ids("recente"));
  confere("ordem por prazo: data interna mais perto, sem prazo no fim pela chegada", ids("prazo") === "4,2,1,3,5", ids("prazo"));
  confere("ordem por OS: da menor para a maior, sem OS no fim", ids("os") === "3,4,1,2,5", ids("os"));
  confere("ordem da bancada: urgente em cima; nas finais, a mais recente primeiro", ids("bancada").startsWith("3,") && ids("bancada", true) === "5,4,3,2,1");
  confere("ordenar não mexe na lista original", fila.map((p) => p.pedido).join(",") === "1,2,3,4,5");
  confere("ordem desconhecida vira a da bancada", lerOrdem("xx") === "bancada" && lerOrdem("os") === "os");
  const hoje = "2026-11-30";
  confere("período: padrão 15 dias, e o endereço antigo ?dias= ainda vale",
    lerPeriodoDaFabrica(undefined) === "15d" && lerPeriodoDaFabrica(undefined, "60") === "60d" && lerPeriodoDaFabrica("lixo", "999") === "15d" && lerPeriodoDaFabrica("ontem", "60") === "ontem");
  const i15 = intervaloDaFabrica("15d", hoje);
  confere("15 dias: hoje e os 14 anteriores", i15.de === "2026-11-16" && i15.ate === hoje, JSON.stringify(i15));
  const io = intervaloDaFabrica("ontem", hoje);
  confere("ontem e hoje são um dia só", io.de === "2026-11-29" && io.ate === "2026-11-29" && intervaloDaFabrica("hoje", hoje).de === hoje);
  const ip = intervaloDaFabrica(lerPeriodoDaFabrica("2026-12-10_2026-11-20"), hoje);
  confere("personalizado: pontas trocadas se acertam e o futuro fecha em hoje", ip.de === "2026-11-20" && ip.ate === hoje, JSON.stringify(ip));
  confere("personalizado inválido ou maior que um ano cai no padrão", lerPeriodoDaFabrica("2026-02-30_2026-03-01") === "15d" && lerPeriodoDaFabrica("2024-01-01_2026-01-01") === "15d");
  confere("o período em frase", periodoEmFrase("15d", hoje) === "nos últimos 15 dias" && periodoEmFrase("hoje", hoje) === "hoje" && periodoEmFrase("2026-11-01_2026-11-10", hoje) === "de 01/11 a 10/11" && periodoEmFrase("2026-11-03_2026-11-03", hoje) === "em 03/11");
}

// A conferência das falhas é a ÚLTIMA coisa do arquivo, de propósito. Ela ficou meses no meio dele
// (depois do mapa de gargalos), e todo bloco escrito abaixo imprimia ERRO, terminava em "Tudo certo"
// e saía com zero: o build passava com teste falhando. Bloco novo entra ACIMA desta linha.
// Cartão 109: comparar com o mesmo período do ano passado.
{
  confere("um ano antes, com o 29 de fevereiro virando 28", umAnoAntes("2026-11-29") === "2025-11-29" && umAnoAntes("2028-02-29") === "2027-02-28" && umAnoAntes("2027-01-01") === "2026-01-01");
  const mes = intervaloDoPeriodo("mes", "2026-11-29");
  const ano = contraOAnoPassado(mes);
  confere("a Black contra a Black: os mesmos dias do ano passado", ano.de === mes.de && ano.ate === mes.ate && ano.anteriorDe === "2025-11-01" && ano.anteriorAte === "2025-11-29" && ano.comparacao === "sobre o mesmo período de 2025");
  confere("sem pedir, a comparação é a de sempre", JSON.stringify(intervaloComparado("7d", "2026-11-29", "anterior")) === JSON.stringify(intervaloDoPeriodo("7d", "2026-11-29")) && lerContra("x") === "anterior" && lerContra("ano") === "ano");
}

// Cartão 125: a etiqueta de envio da fábrica.
{
  const tray = {
    Customer: {
      name: "Cliente Cadastro", address: "Rua do Cadastro", number: "1", zip_code: "00000-000", city: "Cadastro", state: "rj",
      CustomerAddresses: [
        { CustomerAddress: { type: "0", active: "1", address: "Rua da Cobrança", number: "9", city: "X", state: "SP", zip_code: "11111111" } },
        { CustomerAddress: { type: "1", active: "1", recipient: "Quem Recebe", address: "Rua  das   Flores", number: "120", complement: "Apto 3", neighborhood: "Centro", city: "Campinas", state: "sp", zip_code: "13010-001" } },
      ],
    },
  };
  const e = enderecoDaTray(tray);
  confere("etiqueta: a Tray usa o endereço de ENTREGA (type 1) e o destinatário dele", e?.destinatario === "Quem Recebe" && e.linhas.join("|") === "Rua das Flores, 120|Apto 3|Centro" && e.uf === "SP" && e.cep === "13010001", JSON.stringify(e));
  const semEntrega = enderecoDaTray({ Customer: { name: "Ana", address: "Rua A", number: "2", zip_code: "1234567", city: "Osasco", state: "SP", CustomerAddresses: [] } });
  confere("etiqueta: sem endereço de entrega vale o do cadastro, e CEP de 7 números não é CEP", semEntrega?.destinatario === "Ana" && semEntrega.cep === null && faltaNaEtiqueta(semEntrega).join() === "CEP");
  confere("etiqueta: pedido sem endereço nenhum não inventa", enderecoDaTray({ Customer: { name: "Ana" } }) === null && enderecoDaTray({}) === null);
  const escrito = enderecoEscrito("Bruno", "Av. Paulista, 1000, ap 52\nBela Vista CEP: 01310-100", "São Paulo", "sp");
  confere("etiqueta: endereço escrito à mão tira o CEP do texto", escrito?.cep === "01310100" && escrito.linhas.join("|") === "Av. Paulista, 1000, ap 52|Bela Vista" && escrito.uf === "SP", JSON.stringify(escrito));
  confere("etiqueta: sem texto não há etiqueta", enderecoEscrito("Bruno", "  ", null, null) === null && enderecoEscrito(null, "Rua", null, null) === null);
  confere("etiqueta: CEP com traço e remetente padrão", cepComTraco("01310100") === "01310-100" && lerCep("01.310-100") === "01310100" && lerRemetente(null).nome === "JK Alianças" && lerRemetente({ nome: "", linhas: "Rua X" }).linhas === "Rua X");
}

// Cartão 149: as skills da JK no painel, e o script de instalar.
{
  const sha = "a".repeat(64);
  const url = "https://x.supabase.co/storage/v1/object/sign/skills/jk-criativos/a.zip?token=abc.def";
  const script = scriptDeInstalar([{ nome: "jk-criativos", url, sha256: sha }], "https://www.jkaliancas.com.br/guias");
  confere("skills: o script instala cada skill pelo link e confere o sha256", script.includes(`instalar 'jk-criativos' '${url}' '${sha}'`) && script.startsWith("#!/bin/sh") && script.includes("set -eu"));
  confere("skills: o script não leva a chave de ninguém", !/jk_[A-Za-z0-9]/.test(script));
  const ruins = scriptDeInstalar([
    { nome: "../etc", url, sha256: sha },
    { nome: "boa", url: "https://x.co/a'; rm -rf ~; '", sha256: sha },
    { nome: "outra", url, sha256: "nao-e-sha" },
    { nome: "http", url: "http://x.co/a.zip", sha256: sha },
  ], "x");
  confere("skills: nome fora do padrão, link com aspas ou sem https e sha estranho não entram no script", !ruins.includes("instalar '") && ruins.includes("exit 1"));
  confere("skills: o erro vira script que avisa e sai com 1, sem deixar aspas escaparem", scriptDeErro("chave 'x' $(rm)") === "#!/bin/sh\necho 'Skills da JK: chave  x   (rm)' >&2\nexit 1\n");
  confere("skills: ?so= aceita só nomes de skill", JSON.stringify(lerFiltro("jk-criativos, ../x,jkaliancas-feed")) === JSON.stringify(["jk-criativos", "jkaliancas-feed"]) && lerFiltro("") === null && lerFiltro("../") === null);
  confere("skills: comando com a chave e o endereço do painel", comandoDeInstalar("https://www.jkaliancas.com.br/guias", "jk_abc") === 'curl -fsSL -H "Authorization: Bearer jk_abc" https://www.jkaliancas.com.br/guias/api/skills/instalar | sh');
  confere("skills: description de uma linha e em bloco", descricaoDoSkillMd("---\nname: a\ndescription: Faz X. Use para Y.\n---\n# A") === "Faz X. Use para Y." && descricaoDoSkillMd("---\nname: a\ndescription: >\n  Faz X\n  e Y.\nlicense: z\n---\n") === "Faz X e Y." && descricaoDoSkillMd("# sem cabeçalho") === null);
  confere("skills: as quatro da JK têm nome válido", SKILLS_DA_JK.length === 4 && SKILLS_DA_JK.every(nomeValido));
}

if (falhas > 0) {
  console.error(`\n${falhas} falha(s).`);
  process.exit(1);
}
console.log("\nTudo certo.");
