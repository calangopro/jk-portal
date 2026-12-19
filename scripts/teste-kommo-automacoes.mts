// Teste das automações que escrevem na Kommo (cartão 49, 0173): a conta pura
// (`automacoes-regra.ts`) e o caminho único de escrita (`escrever.ts`) com um
// cliente da Kommo de MENTIRA e um banco de mentira. Nada aqui fala com a Kommo
// de verdade.
//
// Um gancho de carga troca o `server-only` por um módulo vazio e completa o
// `.ts` dos imports relativos, para carregar `escrever.ts` como o Next carrega.
import { readFileSync, readdirSync } from "node:fs";
import { register } from "node:module";
import {
  AUTOMACOES,
  CAMPO_PRODUTO_DO_ECOMMERCE,
  ETAPA_GANHO,
  ETAPA_PERDIDO,
  camposParaKommo,
  conferirConfig,
  corpoDoSeguimento,
  decidirSeguimento,
  motivoParaNaoSeguir,
  DIAS_PARA_PERDER,
  TAG_GANHO_VAZIO,
  dentroDoHorario,
  etapaDoTipo,
  meioDePagamento,
  reais,
  tipoDaRecuperacao,
  contatosDoCliente,
  corpoDaTarefa,
  corpoDoMovimento,
  corpoDoNegocio,
  decidirPosVenda,
  decidirRecuperacao,
  decidirSac,
  decidirTarefa,
  estadoDoErro,
  etapaDoMarco,
  marcoDoPedido,
  meioDiaEmSaoPaulo,
  motivoParaNaoMover,
  telefoneDoPainel,
  escolherVendedor,
  lerFila,
  vendedorDoContato,
  vezDaFila,
  type Acao,
  type Configuracao,
  type FilaDeVendedores,
} from "../src/lib/kommo/automacoes-regra.ts";
import * as conta from "../src/lib/kommo/conta.ts";
import { SETORES } from "../src/lib/painel/setores.ts";
import { ROTINAS } from "../src/lib/painel/saude.ts";

register(
  "data:text/javascript," +
    encodeURIComponent(`
      export async function resolve(especificador, contexto, proximo) {
        if (especificador === "server-only") return { url: "data:text/javascript,", shortCircuit: true };
        try { return await proximo(especificador, contexto); }
        catch (e) {
          if (/^\\.\\.?\\//.test(especificador) && !/\\.[cm]?[jt]s$/.test(especificador)) return proximo(especificador + ".ts", contexto);
          throw e;
        }
      }`),
);

let falhas = 0;
function confere(nome: string, ok: boolean, detalhe = "") {
  if (ok) console.log(`  ok  ${nome}`);
  else {
    falhas++;
    console.log(`  ERRO  ${nome}${detalhe ? `: ${detalhe}` : ""}`);
  }
}

const FUNIL = 900;
const funis = [
  { id: FUNIL, etapas: [{ id: 1, ordem: 0, tipo: "entrada" }, { id: 10, ordem: 10, tipo: "aberta" }, { id: 20, ordem: 20, tipo: "aberta" }, { id: 30, ordem: 30, tipo: "aberta" }, { id: 40, ordem: 40, tipo: "aberta" }, { id: 142, ordem: 1000, tipo: "ganho" }, { id: 143, ordem: 1001, tipo: "perdido" }] },
];
const ordem: Record<number, number> = Object.fromEntries(funis[0].etapas.map((e) => [e.id, e.ordem]));
const base = (id: Configuracao["id"], extra: Partial<Configuracao> = {}): Configuracao => ({ id, funilId: FUNIL, etapaId: 10, etapas: {}, responsavelId: null, esperaMin: 60, limitePorHora: 10, ...extra });

console.log("\nCópias de conta.ts");
{
  confere("ganho e perdido iguais aos do espelho", ETAPA_GANHO === conta.ETAPA_GANHO && ETAPA_PERDIDO === conta.ETAPA_PERDIDO);
  const amostras = ["(11) 98765-4321", "+55 11 98765-4321", "11987654321", "991914363", "011 3333-4444", "5511333344445", "", null, "21 2222-3333", "11 8765-4321"];
  confere("o telefone normaliza igual ao do espelho", amostras.every((a) => telefoneDoPainel(a) === conta.telefoneDoPainel(a)));
}

console.log("\nConfiguração");
{
  confere("recuperação sem funil não liga", conferirConfig(base("recuperacao", { funilId: null }), funis) !== null);
  confere("recuperação sem etapa não liga", conferirConfig(base("recuperacao", { etapaId: null }), funis) !== null);
  confere("recuperação não nasce em ganho", conferirConfig(base("recuperacao", { etapaId: 142 }), funis) !== null);
  confere("recuperação completa liga", conferirConfig(base("recuperacao"), funis) === null);
  confere("pós-venda sem marco não liga", conferirConfig(base("pos_venda", { etapaId: null }), funis) !== null);
  confere("pós-venda fora de ordem não liga", conferirConfig(base("pos_venda", { etapas: { pago: 30, enviado: 20 } }), funis) !== null);
  confere("pós-venda em ordem liga", conferirConfig(base("pos_venda", { etapas: { pago: 20, enviado: 30, entregue: 40 } }), funis) === null);
  confere("pós-venda com um marco só liga", conferirConfig(base("pos_venda", { etapas: { entregue: 40 } }), funis) === null);
  confere("tarefas sem funil liga (qualquer funil)", conferirConfig(base("tarefas", { funilId: null, etapaId: null }), funis) === null);
  confere("teto fora da faixa não liga", conferirConfig(base("sac", { limitePorHora: 0 }), funis) !== null);
  confere("as quatro automações estão descritas", AUTOMACOES.map((a) => a.id).join() === "recuperacao,pos_venda,sac,tarefas");
  confere("nenhum texto da tela com travessão", !AUTOMACOES.some((a) => /[—–]/.test(a.nome + a.quando + a.efeito)));
}

console.log("\nRecuperação");
{
  const c = { cliente: "5511987654321", pedido: 11735, tentativas: 2, valor: 1399.9, nome: "Ana Souza", telefone: "5511987654321", email: "ANA@x.com", aguardando: true, itens: "Par de Alianças" };
  const a = decidirRecuperacao(c, base("recuperacao"));
  confere("cria negócio com chave do pedido", a?.tipo === "criar_negocio" && a.chave === "recuperacao:pedido:11735");
  confere("leva o valor arredondado e a etapa escolhida", a?.tipo === "criar_negocio" && a.negocio.preco === 1400 && a.negocio.etapaId === 10 && a.negocio.funilId === FUNIL);
  confere("e-mail em minúscula", a?.tipo === "criar_negocio" && a.contato.email === "ana@x.com");
  confere("sem telefone nem e-mail não cria", decidirRecuperacao({ ...c, telefone: null, email: null }, base("recuperacao")) === null);
  confere("automação errada não decide", decidirRecuperacao(c, base("sac")) === null);
  confere("nome do negócio sem travessão", a?.tipo === "criar_negocio" && !/[—–]/.test(decidirRecuperacao({ ...c, itens: "A — B" }, base("recuperacao"))!.rotulo + (decidirRecuperacao({ ...c, itens: "A — B" }, base("recuperacao")) as Extract<Acao, { tipo: "criar_negocio" }>).negocio.nome));
}

console.log("\nRecuperação por tipo (cartão 151)");
{
  confere("meio: Pix, boleto e cartão pelo texto da Tray", meioDePagamento("Pix - Appmax") === "pix" && meioDePagamento("Boleto - Appmax") === "boleto" && meioDePagamento("Cartão Visa") === "cartao" && meioDePagamento("Cartão de Crédito - Mercado Pago") === "cartao" && meioDePagamento(null) === null);
  confere("tipo: esperando pagamento é pendente", tipoDaRecuperacao("aguardando", "Pix - Appmax", false) === "pendente");
  confere("tipo: cancelado no cartão é recusa", tipoDaRecuperacao("cancelado", "Cartão de Crédito - Appmax", false) === "cartao");
  confere("tipo: cancelado no Pix ou boleto é vencido", tipoDaRecuperacao("cancelado", "Pix - Appmax", false) === "vencido" && tipoDaRecuperacao("cancelado", "Boleto - Appmax", false) === "vencido");
  confere("tipo: cancelado sem meio conhecido é vencido", tipoDaRecuperacao("cancelado", null, false) === "vencido");
  confere("tipo: cancelado com pagamento é pago e cancelado", tipoDaRecuperacao("cancelado", "Cartão Visa", true) === "pago_cancelado");
  confere("tipo: pago não é recuperação", tipoDaRecuperacao("pago", "Pix - Appmax", true) === null && tipoDaRecuperacao("pago", "Pix - Appmax", false) === null);

  const cfg = base("recuperacao", { etapaId: 10, etapas: { cartao: 20, pago_cancelado: 40 }, responsavelId: 16073687 });
  confere("etapa: o tipo com etapa própria vai para ela", etapaDoTipo("cartao", cfg) === 20);
  confere("etapa: o tipo sem etapa cai na geral", etapaDoTipo("vencido", cfg) === 10 && etapaDoTipo("pendente", cfg) === 10);
  confere("etapa: pago e cancelado sem etapa própria não entra", etapaDoTipo("pago_cancelado", { etapaId: 10, etapas: {} }) === null);
  confere("configuração: etapa de tipo fora do funil não liga", conferirConfig(base("recuperacao", { etapas: { cartao: 999 } }), funis) !== null);
  confere("configuração: etapa de tipo em ganho não liga", conferirConfig(base("recuperacao", { etapas: { vencido: 142 } }), funis) !== null);
  confere("configuração: etapas de tipo abertas ligam", conferirConfig(base("recuperacao", { etapas: { cartao: 20, pago_cancelado: 40 } }), funis) === null);

  const c = { cliente: "5511987654321", pedido: 12241, tentativas: 3, valor: 1399.9, nome: "Ana Souza", telefone: "5511987654321", email: null, aguardando: false, itens: "Par de Alianças Elegance 2mm", situacao: "cancelado", status: "CANCELADO AUT", pagamento_tipo: "Cartão de Crédito - Appmax", pago: false };
  const a = decidirRecuperacao(c, cfg) as Extract<Acao, { tipo: "criar_negocio" }>;
  confere("cartão recusado vai para a etapa do cartão, com o responsável escolhido", a?.negocio.etapaId === 20 && a.negocio.responsavelId === 16073687);
  confere("o nome do negócio diz o tipo e o pedido", a?.negocio.nome === "Cartão recusado: pedido 12241, Par de Alianças Elegance 2mm");
  confere("tags: Painel JK, Recuperação e o tipo", JSON.stringify(a?.negocio.tags) === JSON.stringify(["Painel JK", "Recuperação", "Cartão recusado"]));
  confere("campos: Pedido Tray, Produto pelo número, Loja e Método", a?.negocio.campos?.["Pedido Tray"] === "12241" && a.negocio.campos?.[`#${CAMPO_PRODUTO_DO_ECOMMERCE}`] === "Par de Alianças Elegance 2mm" && a.negocio.campos?.Loja === "E-commerce" && a.negocio.campos?.["Método de pagamento"] === "Pagamento com cartão");
  confere("a nota diz o motivo, o valor e as tentativas", Boolean(a?.nota?.includes("cartão recusado") && a.nota.includes("R$ 1.399,90") && a.nota.includes("Tentativas nos últimos 14 dias: 3")));
  confere("chave da recuperação comum é por pedido", a?.chave === "recuperacao:pedido:12241");
  const v = decidirRecuperacao({ ...c, pagamento_tipo: "Pix - Appmax" }, cfg) as Extract<Acao, { tipo: "criar_negocio" }>;
  confere("Pix vencido sem etapa própria cai na geral, método Pix", v?.negocio.etapaId === 10 && v.negocio.campos?.["Método de pagamento"] === "Pix");
  const b = decidirRecuperacao({ ...c, pagamento_tipo: "Boleto - Appmax" }, cfg) as Extract<Acao, { tipo: "criar_negocio" }>;
  confere("boleto não preenche método (a Kommo não tem a opção)", b?.negocio.campos?.["Método de pagamento"] === undefined);
  const p = decidirRecuperacao({ ...c, status: "CANCELADO", pago: true }, cfg) as Extract<Acao, { tipo: "criar_negocio" }>;
  confere("pago e cancelado: etapa própria, chave por pedido e aviso de estorno", p?.negocio.etapaId === 40 && p.chave === "recuperacao:pago_cancelado:12241" && Boolean(p.nota?.includes("estorno")));
  confere("só o pago e cancelado cria com outro negócio aberto", p?.mesmoComAberto === true && a?.mesmoComAberto === undefined && v?.mesmoComAberto === undefined);
  confere("pago e cancelado sem etapa própria: não cria", decidirRecuperacao({ ...c, pago: true }, base("recuperacao")) === null);
  confere("pedido pago (não cancelado) nunca vira recuperação", decidirRecuperacao({ ...c, situacao: "pago", pago: true }, cfg) === null);
  confere("nenhum texto do negócio com travessão", ![a, v, p].some((x) => /[—–]/.test(x.negocio.nome + x.rotulo + (x.nota ?? "") + JSON.stringify(x.negocio.campos))));

  confere("valor em reais", reais(1399.9) === "R$ 1.399,90" && reais(13180.09) === "R$ 13.180,09" && reais(39.9) === "R$ 39,90");
  confere("horário: 8h59 de São Paulo está fora", !dentroDoHorario(new Date("2026-12-18T11:59:00Z")));
  confere("horário: 9h de São Paulo está dentro", dentroDoHorario(new Date("2026-12-18T12:00:00Z")));
  confere("horário: 19h59 está dentro, 20h está fora", dentroDoHorario(new Date("2026-12-18T22:59:00Z")) && !dentroDoHorario(new Date("2026-12-18T23:00:00Z")));

  const defs = [
    { id: 3173632, nome: "Produto", tipo: "text", opcoes: [] },
    { id: 3176760, nome: "Produto", tipo: "text", opcoes: [] },
    { id: 3104016, nome: "Método de pagamento", tipo: "select", opcoes: [{ id: 5, valor: "Pix" }, { id: 6, valor: "Pagamento com cartão" }] },
  ];
  const porNumero = camposParaKommo({ "#3176760": "Par", "Método de pagamento": "Pix" }, defs);
  confere("campo pelo número vai ao campo certo, e não ao primeiro com o mesmo nome", JSON.stringify(porNumero.valores) === JSON.stringify([{ field_id: 3176760, values: [{ value: "Par" }] }, { field_id: 3104016, values: [{ enum_id: 5 }] }]));
  confere("campo pelo nome continua pegando o primeiro (o balcão não muda)", (camposParaKommo({ Produto: "x" }, defs).valores[0] as { field_id: number }).field_id === 3173632);
  confere("número que a Kommo não tem fica em faltaram", camposParaKommo({ "#1": "x" }, defs).faltaram[0] === "#1");
}

console.log("\nSeguimento da recuperação (fase 2)");
{
  // Funil de teste: 10 é a geral, 20 o cartão, 30 o segundo contato, 40 uma etapa de pessoa ("Thiago em contato").
  const cfg = base("recuperacao", { etapaId: 10, etapas: { cartao: 20, segundo: 30 }, responsavelId: 16073687 });
  const agora = new Date("2026-12-19T15:00:00Z"); // 12h de São Paulo
  const neg = (extra: Partial<Parameters<typeof decidirSeguimento>[0]> = {}) => ({
    negocio_id: 501, etapa_id: 20, criado_em: "2026-12-18T15:00:00Z", cliente: "5511987654321", pedido_ref: 12241, nome: "Ana", pago: null, ajudou: null, ...extra,
  });
  type Seguir = Extract<Acao, { tipo: "seguir_negocio" }>;

  const s = decidirSeguimento(neg(), cfg, agora, 36097263) as Seguir;
  confere("no dia seguinte, da etapa onde nasceu vai para o segundo contato", s?.paraEtapaId === 30 && s.chave === "recuperacao:segundo:501" && JSON.stringify(s.deEtapas?.sort()) === JSON.stringify([10, 20]));
  confere("no mesmo dia não anda", decidirSeguimento(neg({ criado_em: "2026-12-19T12:00:00Z" }), cfg, agora, 36097263) === null);
  confere("criado às 23h de ontem (São Paulo) já anda de manhã", (decidirSeguimento(neg({ criado_em: "2026-12-19T02:00:00Z" }), cfg, agora, 36097263) as Seguir)?.paraEtapaId === 30);
  confere("sem etapa de segundo contato escolhida, não anda", decidirSeguimento(neg(), base("recuperacao", { etapaId: 10, etapas: { cartao: 20 } }), agora, 1) === null);
  confere("já no segundo contato, não volta a andar", decidirSeguimento(neg({ etapa_id: 30 }), cfg, agora, 1) === null);

  const velho = neg({ criado_em: "2026-12-11T15:00:00Z", etapa_id: 30 });
  const p = decidirSeguimento(velho, cfg, agora, 36097263) as Seguir;
  confere(`com ${DIAS_PARA_PERDER} dias, perde "Sem retorno"`, p?.paraEtapaId === ETAPA_PERDIDO && p.motivoPerdaId === 36097263 && p.chave === "recuperacao:perdido:501");
  confere("perdido só sai das etapas do painel", JSON.stringify(p?.deEtapas?.sort()) === JSON.stringify([10, 20, 30]));
  confere("negócio que uma pessoa levou para outra etapa não perde sozinho", decidirSeguimento(neg({ criado_em: velho.criado_em, etapa_id: 40 }), cfg, agora, 1) === null);
  confere("com conversa de vendedor, não perde nem anda", decidirSeguimento({ ...velho, ajudou: { usuario_id: 16073687, nome: "Thiago", em: "2026-12-12T15:00:00Z", por: "kommo" } }, cfg, agora, 1) === null);

  const pago = { pedido: 12250, total: 489.9, quando: "2026-12-19T13:00:00Z" };
  const g = decidirSeguimento(neg({ etapa_id: 40, pago, ajudou: { usuario_id: 15000001, nome: "Pedro", em: "2026-12-19T12:00:00Z", por: "kommo" } }), cfg, agora, 1) as Seguir;
  confere("pagou com ajuda: ganho no nome de quem ajudou, de qualquer etapa", g?.paraEtapaId === ETAPA_GANHO && g.responsavelId === 15000001 && g.deEtapas === null && g.chave === "recuperacao:ganho:501");
  confere("o ganho leva o valor e o Pedido Tray do pedido pago", g?.preco === 490 && g.campos?.["Pedido Tray"] === "12250" && Boolean(g.nota?.includes("Pedro")));
  const v = decidirSeguimento(neg({ pago }), cfg, agora, 1) as Seguir;
  confere("pagou sozinho: ganho vazio, sem trocar o responsável", v?.paraEtapaId === ETAPA_GANHO && v.chave === "recuperacao:ganho_vazio:501" && v.responsavelId === undefined && v.tags?.[0] === TAG_GANHO_VAZIO);
  confere("ganho vazio também leva o Pedido Tray", v?.campos?.["Pedido Tray"] === "12250");
  const semKommo = decidirSeguimento(neg({ pago, ajudou: { usuario_id: null, nome: "Kevyn", em: "2026-12-19T12:00:00Z", por: "falei" } }), cfg, agora, 1) as Seguir;
  confere("ajudou pela lista e não tem usuário na Kommo: ganho vazio (a venda se marca no painel)", semKommo?.chave === "recuperacao:ganho_vazio:501");
  confere("negócio já fechado não mexe", decidirSeguimento(neg({ etapa_id: ETAPA_GANHO, pago }), cfg, agora, 1) === null);
  confere("nenhum texto do seguimento com travessão", ![s, p, g, v].some((x) => /[—–]/.test(x.rotulo + (x.nota ?? ""))));

  const corpo = corpoDoSeguimento(g, [{ field_id: 1, values: [{ value: "12250" }] }]) as Record<string, unknown>;
  confere("PATCH do ganho: etapa, valor, responsável, campos e tag", corpo.status_id === 142 && corpo.price === 490 && corpo.responsible_user_id === 15000001 && Array.isArray(corpo.custom_fields_values) && JSON.stringify(corpo.tags_to_add) === '[{"name":"Recuperado"}]');
  const corpoP = corpoDoSeguimento(p) as Record<string, unknown>;
  confere("PATCH do perdido leva o motivo e não mexe no responsável", corpoP.status_id === 143 && corpoP.loss_reason_id === 36097263 && !("responsible_user_id" in corpoP) && !("price" in corpoP));

  const lido = (etapaId: number, extra = {}) => ({ id: 501, funilId: FUNIL, etapaId, responsavelId: 1, fechado: etapaId === 142 || etapaId === 143, apagado: false, ...extra });
  confere("seguir: ninguém mexeu, vai", motivoParaNaoSeguir(s, lido(20)) === null);
  confere("seguir: uma pessoa já moveu, desiste", motivoParaNaoSeguir(s, lido(40)) !== null);
  confere("seguir: já fechado, desiste", motivoParaNaoSeguir(g, lido(142)) !== null);
  confere("ganho: de qualquer etapa aberta", motivoParaNaoSeguir(g, lido(40)) === null);

  const cfgPos = base("pos_venda", { etapas: { pago: 20, enviado: 30, criar_em: 10 } });
  const pp = { pedido: 12250, cliente: "5511987654321", nome: "Ana", situacao: "pago", status: "A ENVIAR", negocio: null, do_pedido: null, telefone: "5511987654321", email: null, total: 489.9, itens: "Par Elegance", quantidade: 2 };
  const criar = decidirPosVenda(pp, cfgPos, ordem) as Extract<Acao, { tipo: "criar_negocio" }>;
  confere("pós-venda: pedido pago sem negócio dele cria na etapa escolhida", criar?.tipo === "criar_negocio" && criar.automacao === "pos_venda" && criar.negocio.etapaId === 10 && criar.chave === "pos_venda:criar:12250");
  confere("pós-venda: um por pedido, mesmo com outro negócio aberto do cliente", criar?.mesmoComAberto === true);
  confere("pós-venda: leva Pedido Tray, Produto, Loja e Quantidade", criar?.negocio.campos?.["Pedido Tray"] === "12250" && criar.negocio.campos?.[`#${CAMPO_PRODUTO_DO_ECOMMERCE}`] === "Par Elegance" && criar.negocio.campos?.["Quantidade de produtos"] === "2" && criar.negocio.preco === 490);
  const doPedido = { id: 77, funil_id: FUNIL, etapa_id: 10, responsavel_id: null, ordem: 10 };
  const mover = decidirPosVenda({ ...pp, do_pedido: doPedido }, cfgPos, ordem) as Extract<Acao, { tipo: "mover_negocio" }>;
  confere("pós-venda: com o negócio do pedido, é ele que anda", mover?.tipo === "mover_negocio" && mover.negocioId === 77 && mover.paraEtapaId === 20);
  const outro = { id: 66, funil_id: FUNIL, etapa_id: 10, responsavel_id: null, ordem: 10 };
  confere("pós-venda: com criar ligado, não mexe no negócio de outro pedido", (decidirPosVenda({ ...pp, negocio: outro, do_pedido: doPedido }, cfgPos, ordem) as Extract<Acao, { tipo: "mover_negocio" }>)?.negocioId === 77);
  confere("pós-venda sem criar: continua como antes (move o negócio do cliente)", (decidirPosVenda({ ...pp, negocio: outro }, base("pos_venda", { etapas: { pago: 20 } }), ordem) as Extract<Acao, { tipo: "mover_negocio" }>)?.negocioId === 66);
  confere("pós-venda: pedido não pago não cria", decidirPosVenda({ ...pp, situacao: "cancelado" }, cfgPos, ordem) === null);
  confere("configuração: etapa de criar fora do funil não liga", conferirConfig(base("pos_venda", { etapas: { pago: 20, criar_em: 999 } }), funis) !== null);
  confere("configuração: segundo contato em ganho não liga", conferirConfig(base("recuperacao", { etapas: { segundo: 142 } }), funis) !== null);
}

console.log("\nPós-venda");
{
  confere("marco: A ENVIAR é pago", marcoDoPedido("pago", "A ENVIAR") === "pago");
  confere("marco: ENVIADO é enviado", marcoDoPedido("pago", "ENVIADO") === "enviado");
  confere("marco: FINALIZADO é entregue", marcoDoPedido("pago", "FINALIZADO") === "entregue");
  confere("marco: não pago é nada", marcoDoPedido("cancelado", "CANCELADO") === null);
  confere("marco sem etapa cai no anterior que tem", etapaDoMarco("entregue", { pago: 20, enviado: 30 })?.etapaId === 30);
  const cfg = base("pos_venda", { etapas: { pago: 20, enviado: 30, entregue: 40 } });
  const neg = { id: 77, funil_id: FUNIL, etapa_id: 10, responsavel_id: 5, ordem: 10 };
  const p = { pedido: 11800, cliente: "x", nome: "Bia", situacao: "pago", status: "ENVIADO", negocio: neg };
  const a = decidirPosVenda(p, cfg, ordem);
  confere("enviado move para a etapa do enviado", a?.tipo === "mover_negocio" && a.paraEtapaId === 30 && a.chave === "pos_venda:11800:enviado");
  confere("sem negócio não cria", decidirPosVenda({ ...p, negocio: null }, cfg, ordem) === null);
  confere("não move para trás", decidirPosVenda({ ...p, status: "A ENVIAR", negocio: { ...neg, etapa_id: 30, ordem: 30 } }, cfg, ordem) === null);
  confere("não mexe na mesma etapa", decidirPosVenda({ ...p, negocio: { ...neg, etapa_id: 30, ordem: 30 } }, cfg, ordem) === null);
  confere("não mexe em negócio fechado", decidirPosVenda({ ...p, negocio: { ...neg, etapa_id: 142 } }, cfg, ordem) === null);
  confere("não mexe em negócio de outro funil", decidirPosVenda({ ...p, negocio: { ...neg, funil_id: 1 } }, cfg, ordem) === null);
  confere("pedido não pago não move", decidirPosVenda({ ...p, situacao: "aguardando" }, cfg, ordem) === null);
  const mov = a as Extract<Acao, { tipo: "mover_negocio" }>;
  const lido = (etapaId: number, extra = {}) => ({ id: 77, funilId: FUNIL, etapaId, responsavelId: 5, fechado: etapaId === 142 || etapaId === 143, apagado: false, ...extra });
  confere("na hora de mover, a Kommo ainda atrás: move", motivoParaNaoMover(mov, lido(10)) === null);
  confere("na hora de mover, alguém já adiantou: desiste", motivoParaNaoMover(mov, lido(40)) !== null);
  confere("na hora de mover, fechado: desiste", motivoParaNaoMover(mov, lido(142)) !== null);
  confere("na hora de mover, mudou de funil: desiste", motivoParaNaoMover(mov, lido(10, { funilId: 1 })) !== null);
  confere("na hora de mover, sumiu: desiste", motivoParaNaoMover(mov, null) !== null);
  confere("o PATCH só leva funil e etapa", JSON.stringify(corpoDoMovimento(mov)) === JSON.stringify({ pipeline_id: FUNIL, status_id: 30 }));
}

console.log("\nSAC");
{
  const c = { caso: 12, assunto: "pedra", urgente: true, pedido: 11735, nome: "Caio", telefone: "11987654321", email: null, no_sac: null };
  const a = decidirSac(c, base("sac"));
  confere("cria negócio no SAC com chave do caso", a?.tipo === "criar_negocio" && a.chave === "sac:caso:12" && a.automacao === "sac");
  confere("telefone vai no formato do painel", a?.tipo === "criar_negocio" && a.contato.telefone === "5511987654321");
  confere("cliente já com negócio aberto no SAC: não cria outro", decidirSac({ ...c, no_sac: { id: 1, funil_id: FUNIL, etapa_id: 10, responsavel_id: null, ordem: 10 } }, base("sac")) === null);
  confere("sem contato não cria", decidirSac({ ...c, telefone: "991914363" }, base("sac")) === null);
  const corpo = corpoDoNegocio(a as Extract<Acao, { tipo: "criar_negocio" }>, null) as { pipeline_id: number; status_id: number; responsible_user_id?: number; _embedded: { contacts: { first_name?: string; custom_fields_values?: { values: { value: string }[] }[] }[] } }[];
  confere("contato novo leva o telefone com +55", corpo[0]._embedded.contacts[0].custom_fields_values?.[0].values[0].value === "+5511987654321");
  confere("sem responsável escolhido, o corpo não troca o responsável", corpo[0].responsible_user_id === undefined);
  const comContato = corpoDoNegocio(a as Extract<Acao, { tipo: "criar_negocio" }>, 555) as { _embedded: { contacts: unknown[] } }[];
  confere("contato que já existe vai só pelo id", JSON.stringify(comContato[0]._embedded.contacts) === JSON.stringify([{ id: 555 }]));
}

console.log("\nTarefas");
{
  const o = { ref: "p11735", tipo: "aniversario", ocorrencia: "2026-11-21", emDias: 3, motivo: "Aniversário da Ana", oferecer: "Convide para polir", cliente: "Ana Souza", telefone: "5511987654321" };
  const neg = { id: 88, funil_id: FUNIL, etapa_id: 10, responsavel_id: 7, ordem: 10 };
  const a = decidirTarefa(o, neg, base("tarefas", { funilId: null }), "2026-11-18");
  confere("vira tarefa no negócio, para o responsável dele", a?.tipo === "criar_tarefa" && a.negocioId === 88 && a.responsavelId === 7);
  confere("chave por cliente, tipo e dia", a?.chave === "tarefa:p11735:aniversario:2026-11-21");
  confere("prazo ao meio-dia de São Paulo do dia", a?.tipo === "criar_tarefa" && a.prazo === meioDiaEmSaoPaulo("2026-11-21") && new Date(a.prazo * 1000).toISOString() === "2026-11-21T15:00:00.000Z");
  confere("sem negócio, não cria", decidirTarefa(o, null, base("tarefas"), "2026-11-18") === null);
  confere("negócio fechado, não cria", decidirTarefa(o, { ...neg, etapa_id: 143 }, base("tarefas"), "2026-11-18") === null);
  confere("longe demais, ainda não", decidirTarefa({ ...o, emDias: 20 }, neg, base("tarefas"), "2026-11-18") === null);
  confere("já passou: prazo vira amanhã", decidirTarefa({ ...o, ocorrencia: "2026-11-17", emDias: -1 }, neg, base("tarefas", { funilId: null }), "2026-11-18")?.tipo === "criar_tarefa");
  confere("funil escolhido e negócio em outro: não cria", decidirTarefa(o, { ...neg, funil_id: 1 }, base("tarefas"), "2026-11-18") === null);
  const corpo = corpoDaTarefa(a as Extract<Acao, { tipo: "criar_tarefa" }>) as { entity_type: string; entity_id: number; task_type_id: number }[];
  confere("a tarefa vai no negócio, tipo contato", corpo[0].entity_type === "leads" && corpo[0].entity_id === 88 && corpo[0].task_type_id === 1);
}

console.log("\nLeitura da Kommo");
{
  const busca = { _embedded: { contacts: [
    { id: 1, custom_fields_values: [{ field_code: "PHONE", values: [{ value: "+55 (11) 98765-4321" }] }], _embedded: { leads: [{ id: 50 }] } },
    { id: 2, custom_fields_values: [{ field_code: "PHONE", values: [{ value: "11 98765-0000" }] }], _embedded: { leads: [{ id: 60 }] } },
  ] } };
  const achados = contatosDoCliente(busca, { nome: "Ana", telefone: "5511987654321", email: null });
  confere("da busca, fica só o contato com o mesmo telefone", achados.length === 1 && achados[0].id === 1 && achados[0].negocios[0] === 50);
  confere("4xx é recusa, 429 e 5xx são erro", estadoDoErro(400) === "recusada" && estadoDoErro(429) === "erro" && estadoDoErro(500) === "erro" && estadoDoErro(null) === "erro");
}

// ------------------------------------------------------------------ escrever.ts com cliente e banco de mentira

type Chamada = { caminho: string; metodo: string; corpo?: unknown };

function bancoDeMentira(opcoes: { reserva?: Record<string, unknown>; ultimo?: number | null } = {}) {
  const rpcs: { nome: string; args: Record<string, unknown> }[] = [];
  const db = {
    rpcs,
    rpc: async (nome: string, args: Record<string, unknown>) => {
      rpcs.push({ nome, args });
      if (nome === "kommo_escrita_reservar") return { data: opcoes.reserva ?? { ok: true, id: 1, feita_por: "autor" }, error: null };
      if (nome === "kommo_escrita_terminar") return { data: { ok: true }, error: null };
      if (nome === "kommo_fila_ultimo") return { data: opcoes.ultimo ?? null, error: null };
      if (nome === "kommo_fila_marcar") return { data: null, error: null };
      return { data: null, error: { message: "inesperado" } };
    },
  };
  return db;
}

function kommoDeMentira(respostas: (c: Chamada) => unknown) {
  const chamadas: Chamada[] = [];
  const pedir = async <T,>(caminho: string, o: { metodo?: string; corpo?: unknown; busca?: URLSearchParams } = {}): Promise<T | null> => {
    const c = { caminho: caminho + (o.busca ? `?${o.busca}` : ""), metodo: o.metodo ?? "GET", corpo: o.corpo };
    chamadas.push(c);
    const r = respostas(c);
    if (r instanceof Error) throw r;
    return (r ?? null) as T | null;
  };
  return { pedir, chamadas };
}

class ErroHttp extends Error {
  status: number;
  constructor(status: number, m: string) {
    super(m);
    this.status = status;
  }
}

const { escreverNaKommo, esquecerCamposDaKommo } = await import("../src/lib/kommo/escrever.ts");
const terminou = (db: ReturnType<typeof bancoDeMentira>) => db.rpcs.find((r) => r.nome === "kommo_escrita_terminar")?.args ?? {};

console.log("\nEscrita: mover negócio");
{
  const cfg = base("pos_venda", { etapas: { pago: 20, enviado: 30 } });
  const acao = decidirPosVenda({ pedido: 1, cliente: "x", nome: "Bia", situacao: "pago", status: "ENVIADO", negocio: { id: 77, funil_id: FUNIL, etapa_id: 10, responsavel_id: 5, ordem: 10 } }, cfg, ordem)!;
  let etapa = 10;
  const k = kommoDeMentira((c) => {
    if (c.metodo === "PATCH") {
      etapa = (c.corpo as { status_id: number }).status_id;
      return { id: 77 };
    }
    return { id: 77, pipeline_id: FUNIL, status_id: etapa, responsible_user_id: 5 };
  });
  const db = bancoDeMentira();
  const r = await escreverNaKommo(db as never, k.pedir as never, acao);
  confere("reserva antes de qualquer chamada à Kommo", db.rpcs[0].nome === "kommo_escrita_reservar" && k.chamadas.length > 0);
  confere("lê, grava e lê de novo, nesta ordem", k.chamadas.map((c) => c.metodo).join(",") === "GET,PATCH,GET");
  confere("termina como feito, com antes e depois", r.estado === "ok" && (terminou(db).p_antes as { etapaId: number }).etapaId === 10 && (terminou(db).p_depois as { etapaId: number }).etapaId === 30);

  const k2 = kommoDeMentira(() => ({ id: 77, pipeline_id: FUNIL, status_id: 40 }));
  const db2 = bancoDeMentira();
  const r2 = await escreverNaKommo(db2 as never, k2.pedir as never, acao);
  confere("alguém já adiantou na Kommo: desiste sem gravar", r2.estado === "desistiu" && !k2.chamadas.some((c) => c.metodo !== "GET"));

  const k3 = kommoDeMentira((c) => (c.metodo === "PATCH" ? new ErroHttp(400, "Kommo respondeu 400") : { id: 77, pipeline_id: FUNIL, status_id: 10 }));
  const db3 = bancoDeMentira();
  const r3 = await escreverNaKommo(db3 as never, k3.pedir as never, acao);
  confere("a Kommo recusou: registra a recusa com o código", r3.estado === "recusada" && terminou(db3).p_http === 400 && String(terminou(db3).p_erro).includes("400"));

  const k4 = kommoDeMentira((c) => (c.metodo === "PATCH" ? { id: 77 } : { id: 77, pipeline_id: FUNIL, status_id: 10 }));
  const db4 = bancoDeMentira();
  const r4 = await escreverNaKommo(db4 as never, k4.pedir as never, acao);
  confere("a Kommo disse ok e não mudou: é erro, não feito", r4.estado === "erro");
}

console.log("\nEscrita: travas da reserva");
{
  const acao = decidirSac({ caso: 9, assunto: "ajuste", urgente: false, pedido: null, nome: "Caio", telefone: "11987654321", email: null, no_sac: null }, base("sac"))!;
  for (const motivo of ["desligada", "sem_autor", "ja", "teto"]) {
    const k = kommoDeMentira(() => ({}));
    const db = bancoDeMentira({ reserva: { ok: false, motivo } });
    const r = await escreverNaKommo(db as never, k.pedir as never, acao);
    confere(`reserva recusada (${motivo}): nenhuma chamada à Kommo`, r.estado === "pulada" && k.chamadas.length === 0);
  }
  const k = kommoDeMentira(() => ({}));
  const db = bancoDeMentira({ reserva: { ok: true, id: 3 } });
  const r = await escreverNaKommo(db as never, k.pedir as never, acao);
  confere("reserva sem autor: não grava", r.estado === "pulada" && k.chamadas.length === 0);
}

console.log("\nEscrita: criar negócio");
{
  const acao = decidirSac({ caso: 9, assunto: "ajuste", urgente: false, pedido: null, nome: "Caio", telefone: "11987654321", email: null, no_sac: null }, base("sac"))!;
  const contatoExistente = { _embedded: { contacts: [{ id: 555, custom_fields_values: [{ field_code: "PHONE", values: [{ value: "11987654321" }] }], _embedded: { leads: [{ id: 70 }] } }] } };
  const k = kommoDeMentira((c) => {
    if (c.caminho.startsWith("/api/v4/contacts")) return contatoExistente;
    if (c.caminho.startsWith("/api/v4/leads?")) return { _embedded: { leads: [{ id: 70, pipeline_id: 1, status_id: 5 }] } };
    if (c.caminho === "/api/v4/leads/complex") return [{ id: 999, contact_id: 555 }];
    if (c.caminho === "/api/v4/leads/999") return { id: 999, pipeline_id: FUNIL, status_id: 10 };
    return null;
  });
  const db = bancoDeMentira();
  const r = await escreverNaKommo(db as never, k.pedir as never, acao);
  const post = k.chamadas.find((c) => c.metodo === "POST");
  confere("usa o contato que já existe na Kommo", JSON.stringify((post?.corpo as { _embedded: { contacts: unknown[] } }[])[0]._embedded.contacts) === JSON.stringify([{ id: 555 }]));
  confere("negócio aberto do cliente em OUTRO funil não impede", r.estado === "ok" && r.negocioId === 999);
  confere("busca o contato pelo número sem o 55", k.chamadas[0].caminho.includes("query=11987654321"));

  const k2 = kommoDeMentira((c) => {
    if (c.caminho.startsWith("/api/v4/contacts")) return contatoExistente;
    if (c.caminho.startsWith("/api/v4/leads?")) return { _embedded: { leads: [{ id: 70, pipeline_id: FUNIL, status_id: 20 }] } };
    return [{ id: 1 }];
  });
  const db2 = bancoDeMentira();
  const r2 = await escreverNaKommo(db2 as never, k2.pedir as never, acao);
  confere("cliente já com negócio aberto no funil: desiste, sem POST", r2.estado === "desistiu" && !k2.chamadas.some((c) => c.metodo === "POST"));

  const k3 = kommoDeMentira((c) => (c.metodo === "POST" ? new Error("timeout") : null));
  const db3 = bancoDeMentira();
  const r3 = await escreverNaKommo(db3 as never, k3.pedir as never, acao);
  confere("sem resposta da Kommo: erro, e a chave fica gasta (não repete)", r3.estado === "erro" && db3.rpcs.filter((x) => x.nome === "kommo_escrita_reservar").length === 1);
}

console.log("\nEscrita: negócio da recuperação, com campos, tags e nota");
{
  const cfg = base("recuperacao", { etapaId: 10, etapas: { cartao: 20 }, responsavelId: 16073687 });
  const acao = decidirRecuperacao({ cliente: "5511987654321", pedido: 12241, tentativas: 1, valor: 488.4, nome: "Ana", telefone: "5511987654321", email: null, aguardando: false, itens: "Par Elegance", situacao: "cancelado", status: "CANCELADO AUT", pagamento_tipo: "Cartão de Crédito - Appmax", pago: false }, cfg)!;
  const definicoes = { _embedded: { custom_fields: [
    { id: 3173632, name: "Produto", type: "text" },
    { id: 3176760, name: "Produto", type: "text" },
    { id: 3179312, name: "Pedido Tray", type: "text" },
    { id: 3185306, name: "Loja", type: "select", enums: [{ id: 77, value: "E-commerce" }] },
    { id: 3104016, name: "Método de pagamento", type: "select", enums: [{ id: 88, value: "Pagamento com cartão" }] },
  ] } };
  const k = kommoDeMentira((c) => {
    if (c.caminho.startsWith("/api/v4/contacts")) return { _embedded: { contacts: [] } };
    if (c.caminho.startsWith("/api/v4/leads/custom_fields")) return definicoes;
    if (c.caminho === "/api/v4/leads/complex") return [{ id: 1001 }];
    if (c.caminho === "/api/v4/leads/1001") return { id: 1001, pipeline_id: FUNIL, status_id: 20, responsible_user_id: 16073687 };
    if (c.caminho === "/api/v4/leads/notes") return { _embedded: { notes: [{ id: 5 }] } };
    return null;
  });
  const db = bancoDeMentira();
  const r = await escreverNaKommo(db as never, k.pedir as never, acao);
  const negocio = (k.chamadas.find((c) => c.caminho === "/api/v4/leads/complex")?.corpo as { status_id: number; responsible_user_id: number; custom_fields_values: { field_id: number; values: unknown[] }[]; _embedded: { tags: { name: string }[] } }[])[0];
  confere("cria na etapa do tipo, para o Thiago", r.estado === "ok" && negocio.status_id === 20 && negocio.responsible_user_id === 16073687);
  const ids = negocio.custom_fields_values.map((f) => f.field_id).sort();
  confere("leva Pedido Tray, Produto (3176760), Loja e Método", JSON.stringify(ids) === JSON.stringify([3104016, 3176760, 3179312, 3185306].sort()));
  confere("leva as tags do tipo", negocio._embedded.tags.map((t) => t.name).join() === "Painel JK,Recuperação,Cartão recusado");
  confere("deixa a nota depois de conferir o negócio", k.chamadas.findIndex((c) => c.caminho === "/api/v4/leads/notes") > k.chamadas.findIndex((c) => c.caminho === "/api/v4/leads/1001"));
  confere("com tudo certo, nada vai no erro do registro", terminou(db).p_erro === null);

  // A nota que falha não desfaz o negócio: fica escrito no registro.
  const k2 = kommoDeMentira((c) => {
    if (c.caminho.startsWith("/api/v4/contacts")) return { _embedded: { contacts: [] } };
    if (c.caminho.startsWith("/api/v4/leads/custom_fields")) return definicoes;
    if (c.caminho === "/api/v4/leads/complex") return [{ id: 1002 }];
    if (c.caminho === "/api/v4/leads/1002") return { id: 1002, pipeline_id: FUNIL, status_id: 20 };
    if (c.caminho === "/api/v4/leads/notes") return new ErroHttp(500, "Kommo fora");
    return null;
  });
  const db2 = bancoDeMentira();
  const r2 = await escreverNaKommo(db2 as never, k2.pedir as never, acao);
  confere("nota que falha: o negócio fica, e o registro diz", r2.estado === "ok" && String(terminou(db2).p_erro).includes("nota"));

  // A lista de campos que não vem não perde o caso: o negócio sai sem campos e o registro diz.
  esquecerCamposDaKommo();
  const k3 = kommoDeMentira((c) => {
    if (c.caminho.startsWith("/api/v4/contacts")) return { _embedded: { contacts: [] } };
    if (c.caminho.startsWith("/api/v4/leads/custom_fields")) return new ErroHttp(429, "Kommo respondeu 429");
    if (c.caminho === "/api/v4/leads/complex") return [{ id: 1003 }];
    if (c.caminho === "/api/v4/leads/1003") return { id: 1003, pipeline_id: FUNIL, status_id: 20 };
    if (c.caminho === "/api/v4/leads/notes") return { _embedded: { notes: [{ id: 6 }] } };
    return null;
  });
  const db3 = bancoDeMentira();
  const r3 = await escreverNaKommo(db3 as never, k3.pedir as never, acao);
  const corpo3 = (k3.chamadas.find((c) => c.caminho === "/api/v4/leads/complex")?.corpo as Record<string, unknown>[] | undefined)?.[0];
  confere("lista de campos fora do ar: cria sem campos, com a nota", r3.estado === "ok" && corpo3 !== undefined && !("custom_fields_values" in corpo3) && k3.chamadas.some((c) => c.caminho === "/api/v4/leads/notes"));
  confere("lista de campos fora do ar: o registro diz que os campos ficaram de fora", String(terminou(db3).p_erro).includes("campos não foram preenchidos") && !String(terminou(db3).p_erro).includes("contato"));
  esquecerCamposDaKommo();

  // Negócio aberto do cliente no mesmo funil: a recuperação comum desiste, o pago e cancelado cria à parte.
  const contatoComAberto = { _embedded: { contacts: [{ id: 556, custom_fields_values: [{ field_code: "PHONE", values: [{ value: "+5511987654321" }] }], _embedded: { leads: [{ id: 71 }] } }] } };
  const comAberto = (id: number) =>
    kommoDeMentira((c) => {
      if (c.caminho.startsWith("/api/v4/contacts")) return contatoComAberto;
      if (c.caminho.startsWith("/api/v4/leads?")) return { _embedded: { leads: [{ id: 71, pipeline_id: FUNIL, status_id: 20 }] } };
      if (c.caminho.startsWith("/api/v4/leads/custom_fields")) return definicoes;
      if (c.caminho === "/api/v4/leads/complex") return [{ id, contact_id: 556 }];
      if (c.caminho === `/api/v4/leads/${id}`) return { id, pipeline_id: FUNIL, status_id: 40 };
      if (c.caminho === "/api/v4/leads/notes") return { _embedded: { notes: [{ id: 7 }] } };
      return null;
    });
  const k4 = comAberto(1004);
  const r4 = await escreverNaKommo(bancoDeMentira() as never, k4.pedir as never, acao);
  confere("recuperação comum com negócio aberto no funil: desiste", r4.estado === "desistiu" && !k4.chamadas.some((c) => c.metodo === "POST"));
  const cfgPC = base("recuperacao", { etapaId: 10, etapas: { pago_cancelado: 40 }, responsavelId: 16073687 });
  const pc = decidirRecuperacao({ cliente: "5511987654321", pedido: 11641, tentativas: 1, valor: 342.28, nome: "Ana", telefone: "5511987654321", email: null, aguardando: false, itens: "Par Elegance", situacao: "cancelado", status: "CANCELADO", pagamento_tipo: "Pix - Appmax", pago: true }, cfgPC)!;
  const k5 = comAberto(1005);
  const db5 = bancoDeMentira();
  const r5 = await escreverNaKommo(db5 as never, k5.pedir as never, pc);
  confere("pago e cancelado com negócio aberto no funil: cria à parte, no contato que já existe", r5.estado === "ok" && (k5.chamadas.find((c) => c.caminho === "/api/v4/leads/complex")?.corpo as { _embedded: { contacts: { id: number }[] } }[])[0]._embedded.contacts[0].id === 556);
  confere("pago e cancelado com negócio aberto: o registro diz qual era", String(terminou(db5).p_erro).includes("71"));
}

console.log("\nEscrita: seguimento da recuperação");
{
  const cfg = base("recuperacao", { etapaId: 10, etapas: { cartao: 20, segundo: 30 } });
  const agora = new Date("2026-12-19T15:00:00Z");
  const pago = { pedido: 12250, total: 489.9, quando: "2026-12-19T13:00:00Z" };
  const vazio = decidirSeguimento({ negocio_id: 501, etapa_id: 20, criado_em: "2026-12-18T15:00:00Z", cliente: "x", pedido_ref: 12241, nome: "Ana", pago, ajudou: null }, cfg, agora, 1)!;
  const defs = { _embedded: { custom_fields: [{ id: 3179312, name: "Pedido Tray", type: "text" }] } };
  esquecerCamposDaKommo();
  let etapa = 20;
  const k = kommoDeMentira((c) => {
    if (c.caminho.startsWith("/api/v4/leads/custom_fields")) return defs;
    if (c.caminho === "/api/v4/leads/501" && c.metodo === "PATCH") {
      etapa = (c.corpo as { status_id: number }).status_id;
      return { id: 501 };
    }
    if (c.caminho === "/api/v4/leads/501") return { id: 501, pipeline_id: FUNIL, status_id: etapa };
    if (c.caminho === "/api/v4/leads/notes") return { _embedded: { notes: [{ id: 9 }] } };
    return null;
  });
  const db = bancoDeMentira();
  const r = await escreverNaKommo(db as never, k.pedir as never, vazio);
  const patch = k.chamadas.find((c) => c.metodo === "PATCH")?.corpo as Record<string, unknown>;
  confere("ganho vazio: lê, grava num PATCH só, lê de novo e deixa a nota", r.estado === "ok" && k.chamadas.map((c) => c.metodo).join(",") === "GET,GET,PATCH,GET,POST");
  confere("ganho vazio: o PATCH leva etapa, Pedido Tray e a tag", patch.status_id === 142 && JSON.stringify(patch.custom_fields_values).includes("3179312") && JSON.stringify(patch.tags_to_add).includes(TAG_GANHO_VAZIO));
  confere("no registro é mover_negocio, com o negócio", db.rpcs[0].args.p_acao === "mover_negocio" && db.rpcs[0].args.p_negocio === 501);

  // A Kommo sem o campo Pedido Tray: o ganho não fecha (contaria a venda duas vezes).
  esquecerCamposDaKommo();
  const k2 = kommoDeMentira((c) => {
    if (c.caminho.startsWith("/api/v4/leads/custom_fields")) return { _embedded: { custom_fields: [] } };
    if (c.caminho === "/api/v4/leads/501") return { id: 501, pipeline_id: FUNIL, status_id: 20 };
    return null;
  });
  const db2 = bancoDeMentira();
  const r2 = await escreverNaKommo(db2 as never, k2.pedir as never, vazio);
  confere("sem o campo Pedido Tray, o ganho não fecha", r2.estado === "erro" && !k2.chamadas.some((c) => c.metodo === "PATCH"));
  esquecerCamposDaKommo();

  // Uma pessoa já levou o negócio para outra etapa: o segundo contato desiste sem gravar.
  const segundo = decidirSeguimento({ negocio_id: 502, etapa_id: 20, criado_em: "2026-12-18T15:00:00Z", cliente: "x", pedido_ref: 12241, nome: "Ana", pago: null, ajudou: null }, cfg, agora, 1)!;
  const k3 = kommoDeMentira(() => ({ id: 502, pipeline_id: FUNIL, status_id: 40 }));
  const r3 = await escreverNaKommo(bancoDeMentira() as never, k3.pedir as never, segundo);
  confere("segundo contato: alguém já moveu, desiste sem gravar", r3.estado === "desistiu" && !k3.chamadas.some((c) => c.metodo !== "GET"));

  // A Kommo disse ok e a etapa não mudou: é erro.
  const k4 = kommoDeMentira((c) => (c.metodo === "PATCH" ? { id: 502 } : { id: 502, pipeline_id: FUNIL, status_id: 20 }));
  const r4 = await escreverNaKommo(bancoDeMentira() as never, k4.pedir as never, segundo);
  confere("segundo contato: a Kommo disse ok e não mudou, é erro", r4.estado === "erro");
}

console.log("\nEscrita: tarefa");
{
  const acao = decidirTarefa({ ref: "p1", tipo: "um_ano", ocorrencia: "2026-11-20", emDias: 2, motivo: "Um ano da compra", oferecer: "Convide para polir", cliente: "Ana", telefone: "5511987654321" }, { id: 88, funil_id: FUNIL, etapa_id: 10, responsavel_id: 7, ordem: 10 }, base("tarefas", { funilId: null }), "2026-11-18")!;
  const k = kommoDeMentira((c) => {
    if (c.caminho === "/api/v4/leads/88") return { id: 88, pipeline_id: FUNIL, status_id: 10, responsible_user_id: 9 };
    if (c.caminho === "/api/v4/tasks") return { _embedded: { tasks: [{ id: 4321 }] } };
    if (c.caminho === "/api/v4/tasks/4321") return { id: 4321, entity_id: 88 };
    return null;
  });
  const db = bancoDeMentira();
  const r = await escreverNaKommo(db as never, k.pedir as never, acao);
  const post = k.chamadas.find((c) => c.metodo === "POST")?.corpo as { responsible_user_id: number }[];
  confere("a tarefa vai para o responsável de AGORA na Kommo", post[0].responsible_user_id === 9);
  confere("confere que a tarefa apareceu no negócio", r.estado === "ok");
  const k2 = kommoDeMentira(() => ({ id: 88, pipeline_id: FUNIL, status_id: 142 }));
  const r2 = await escreverNaKommo(bancoDeMentira() as never, k2.pedir as never, acao);
  confere("negócio fechado na Kommo: desiste", r2.estado === "desistiu" && !k2.chamadas.some((c) => c.metodo === "POST"));
}

console.log("\nFila dos vendedores da recuperação");
{
  // 19/12/2026 é sábado; São Paulo é UTC-3.
  const em = (iso: string) => new Date(iso);
  confere("seg 10h é a fila", vezDaFila(em("2026-12-21T13:00:00Z")) === "fila");
  confere("seg 18h30 é fora do horário", vezDaFila(em("2026-12-21T21:30:00Z")) === "fora");
  confere("seg 7h (madrugada) é a fila", vezDaFila(em("2026-12-21T10:00:00Z")) === "fila");
  confere("sex 16h é a fila, sex 17h30 é fora", vezDaFila(em("2026-12-18T19:00:00Z")) === "fila" && vezDaFila(em("2026-12-18T20:30:00Z")) === "fora");
  confere("sáb 10h é a fila de sábado, sáb 17h é fora", vezDaFila(em("2026-12-19T13:00:00Z")) === "sabado" && vezDaFila(em("2026-12-19T20:00:00Z")) === "fora");
  confere("dom 10h é fora, dom 7h é a fila", vezDaFila(em("2026-12-20T13:00:00Z")) === "fora" && vezDaFila(em("2026-12-20T10:00:00Z")) === "fila");

  const fila: FilaDeVendedores = {
    membros: [{ id: 1, nome: "Kevyn", sabado: true }, { id: 2, nome: "Thiago", sabado: true }, { id: 3, nome: "Pedro", sabado: false }],
    foraDoHorario: 2,
    funilDono: 77,
  };
  const seg = em("2026-12-21T13:00:00Z");
  const ctx = { interno: false, donosNoFunil: [] as number[], campoVendedor: null as string | null, ultimo: null as number | null, agora: seg };
  const quem = (v: ReturnType<typeof escolherVendedor>) => ("desistir" in v ? `x:${v.desistir}` : `${v.id}:${v.por}`);
  confere("contato interno: não abre negócio", "desistir" in escolherVendedor(fila, { ...ctx, interno: true }));
  confere("negócio aberto no WhatsApp com um vendedor: fica com ele, até no sábado", quem(escolherVendedor(fila, { ...ctx, donosNoFunil: [99, 3], agora: em("2026-12-19T13:00:00Z") })) === "3:whats");
  confere("dono que não é da fila não conta", quem(escolherVendedor(fila, { ...ctx, donosNoFunil: [99] })) === "1:fila");
  confere("campo Vendedor do contato, sem caixa nem acento", quem(escolherVendedor(fila, { ...ctx, campoVendedor: "thiago" })) === "2:campo");
  confere("a vez começa no primeiro", quem(escolherVendedor(fila, ctx)) === "1:fila");
  confere("a vez anda depois do último", quem(escolherVendedor(fila, { ...ctx, ultimo: 1 })) === "2:fila" && quem(escolherVendedor(fila, { ...ctx, ultimo: 2 })) === "3:fila");
  confere("a vez volta ao começo", quem(escolherVendedor(fila, { ...ctx, ultimo: 3 })) === "1:fila");
  confere("último que saiu da fila: começa do primeiro", quem(escolherVendedor(fila, { ...ctx, ultimo: 999 })) === "1:fila");
  confere("no sábado pula quem não trabalha no sábado", quem(escolherVendedor(fila, { ...ctx, ultimo: 2, agora: em("2026-12-19T13:00:00Z") })) === "1:fila");
  confere("fora do horário vai para o escolhido", quem(escolherVendedor(fila, { ...ctx, agora: em("2026-12-21T21:30:00Z") })) === "2:fora");
  confere("sem o do fora do horário, a fila continua", quem(escolherVendedor({ ...fila, foraDoHorario: null }, { ...ctx, ultimo: 1, agora: em("2026-12-21T21:30:00Z") })) === "2:fila");
  confere("ninguém pode no sábado e sem fora do horário: fica sem responsável", quem(escolherVendedor({ membros: [{ id: 3, nome: "Pedro", sabado: false }], foraDoHorario: null, funilDono: null }, { ...ctx, agora: em("2026-12-19T13:00:00Z") })) === "null:ninguem");

  const contato = { custom_fields_values: [{ field_name: "Vendedor", values: [{ value: "Pedro" }] }, { field_name: "Contato interno", values: [{ value: "Sim" }] }] };
  const lido = vendedorDoContato(contato);
  confere("lê o Vendedor e o Contato interno do contato", lido.campoVendedor === "Pedro" && lido.interno);
  confere("contato sem os campos", JSON.stringify(vendedorDoContato({})) === JSON.stringify({ campoVendedor: null, interno: false }));

  const usuarios = [{ id: 1, nome: "Kevyn", ativo: true }, { id: 2, nome: "Thiago", ativo: true }, { id: 3, nome: "Pedro", ativo: true }, { id: 4, nome: "Saiu", ativo: false }];
  const guardada = { membros: [{ id: 1, sabado: true }, { id: 4, sabado: true }, { id: 3, sabado: false }, { id: 1, sabado: true }], fora_do_horario: 4, funil_dono: 77 };
  const f = lerFila(guardada, usuarios)!;
  confere("a fila lida tira quem saiu da Kommo e o repetido, e põe o nome", JSON.stringify(f.membros) === JSON.stringify([{ id: 1, nome: "Kevyn", sabado: true }, { id: 3, nome: "Pedro", sabado: false }]));
  confere("fora do horário inativo não vale", f.foraDoHorario === null && f.funilDono === 77);
  confere("sem fila guardada, não há fila", lerFila(null, usuarios) === null);
  confere("fila sem vendedor não liga", conferirConfig(base("recuperacao", { fila: { membros: [], foraDoHorario: null, funilDono: null } }), funis) !== null);

  const cfg = base("recuperacao", { etapaId: 10, fila: { membros: [{ id: 1, nome: "Kevyn", sabado: true }, { id: 2, nome: "Thiago", sabado: true }], foraDoHorario: null, funilDono: 77 } });
  const caso = { cliente: "5511987654321", pedido: 12241, tentativas: 1, valor: 488.4, nome: "Ana Souza", telefone: "5511987654321", email: null, aguardando: false, itens: "Par Elegance", situacao: "cancelado", status: "CANCELADO AUT", pagamento_tipo: "Cartão de Crédito - Appmax", pago: false };
  const acao = decidirRecuperacao(caso, cfg)!;
  confere("o caso leva a fila e a tarefa", acao.tipo === "criar_negocio" && acao.fila?.membros.length === 2 && acao.tarefa?.texto.startsWith("Chamar Ana") === true);
  const seg2 = decidirSeguimento({ negocio_id: 503, etapa_id: 10, criado_em: "2026-12-18T15:00:00Z", cliente: "x", pedido_ref: 12241, nome: "Ana", pago: null, ajudou: null }, base("recuperacao", { etapaId: 10, etapas: { segundo: 30 } }), em("2026-12-19T15:00:00Z"), 1)!;
  confere("o segundo contato leva tarefa", seg2.tipo === "seguir_negocio" && seg2.tarefa?.texto.startsWith("Segundo contato") === true);

  // Escrita: a vez anda (sem sábado de fora e sem fora do horário, vale a qualquer hora em que o teste rode).
  const negocioCriado = (contatos: unknown, leads: unknown[]) =>
    kommoDeMentira((c) => {
      if (c.caminho.startsWith("/api/v4/contacts")) return contatos;
      if (c.caminho.startsWith("/api/v4/leads?")) return { _embedded: { leads } };
      if (c.caminho.startsWith("/api/v4/leads/custom_fields")) return { _embedded: { custom_fields: [] } };
      if (c.caminho === "/api/v4/leads/complex") return [{ id: 2001 }];
      if (c.caminho === "/api/v4/leads/2001") return { id: 2001, pipeline_id: FUNIL, status_id: 10, responsible_user_id: 2 };
      return null;
    });
  esquecerCamposDaKommo();
  const k = negocioCriado({ _embedded: { contacts: [] } }, []);
  const db = bancoDeMentira({ ultimo: 1 });
  const r = await escreverNaKommo(db as never, k.pedir as never, acao);
  const corpo = (k.chamadas.find((c) => c.caminho === "/api/v4/leads/complex")?.corpo as { responsible_user_id: number }[])[0];
  const tarefa = (k.chamadas.find((c) => c.caminho === "/api/v4/tasks")?.corpo as { responsible_user_id: number; entity_id: number; complete_till: number }[] | undefined)?.[0];
  confere("pela vez: depois do Kevyn, o Thiago", r.estado === "ok" && corpo.responsible_user_id === 2);
  confere("a vez guardada é a do Thiago", db.rpcs.find((x) => x.nome === "kommo_fila_marcar")?.args.p_usuario === 2);
  confere("a tarefa vai para o Thiago, no negócio criado, com prazo de 1 hora", tarefa?.responsible_user_id === 2 && tarefa.entity_id === 2001 && Math.abs(tarefa.complete_till - (Date.now() / 1000 + 3600)) < 60);
  confere("o registro diz para quem foi", String(terminou(db).p_erro).includes("Thiago, pela vez da fila"));

  const comDono = { _embedded: { contacts: [{ id: 600, custom_fields_values: [{ field_code: "PHONE", values: [{ value: "11987654321" }] }], _embedded: { leads: [{ id: 80 }] } }] } };
  const k2 = negocioCriado(comDono, [{ id: 80, pipeline_id: 77, status_id: 5, responsible_user_id: 1 }]);
  const db2 = bancoDeMentira({ ultimo: 1 });
  const r2 = await escreverNaKommo(db2 as never, k2.pedir as never, acao);
  const corpo2 = (k2.chamadas.find((c) => c.caminho === "/api/v4/leads/complex")?.corpo as { responsible_user_id: number }[])[0];
  confere("cliente com negócio aberto no WhatsApp: fica com o vendedor dele, e a vez não anda", r2.estado === "ok" && corpo2.responsible_user_id === 1 && !db2.rpcs.some((x) => x.nome === "kommo_fila_marcar"));

  const interno = { _embedded: { contacts: [{ id: 601, custom_fields_values: [{ field_code: "PHONE", values: [{ value: "11987654321" }] }, { field_name: "Contato interno", values: [{ value: "Sim" }] }] }] } };
  const k3 = negocioCriado(interno, []);
  const r3 = await escreverNaKommo(bancoDeMentira() as never, k3.pedir as never, acao);
  confere("contato interno: desiste sem criar", r3.estado === "desistiu" && !k3.chamadas.some((c) => c.metodo === "POST"));

  const k4 = kommoDeMentira((c) => {
    if (c.caminho.startsWith("/api/v4/contacts")) return { _embedded: { contacts: [] } };
    if (c.caminho.startsWith("/api/v4/leads/custom_fields")) return { _embedded: { custom_fields: [] } };
    if (c.caminho === "/api/v4/leads/complex") return [{ id: 2002 }];
    if (c.caminho === "/api/v4/leads/2002") return { id: 2002, pipeline_id: FUNIL, status_id: 10 };
    if (c.caminho === "/api/v4/tasks") return new ErroHttp(400, "Kommo respondeu 400");
    return null;
  });
  const r4 = await escreverNaKommo(bancoDeMentira() as never, k4.pedir as never, acao);
  confere("tarefa recusada: o negócio fica, e o registro diz", r4.estado === "ok" && r4.detalhe?.includes("tarefa") === true);

  // Segundo contato: a tarefa vai para o responsável de agora.
  let etapa = 10;
  const k5 = kommoDeMentira((c) => {
    if (c.caminho === "/api/v4/leads/503" && c.metodo === "PATCH") {
      etapa = (c.corpo as { status_id: number }).status_id;
      return { id: 503 };
    }
    if (c.caminho === "/api/v4/leads/503") return { id: 503, pipeline_id: FUNIL, status_id: etapa, responsible_user_id: 3 };
    return null;
  });
  const r5 = await escreverNaKommo(bancoDeMentira() as never, k5.pedir as never, seg2);
  const t5 = (k5.chamadas.find((c) => c.caminho === "/api/v4/tasks")?.corpo as { responsible_user_id: number }[] | undefined)?.[0];
  confere("segundo contato: move e cria a tarefa para quem cuida agora", r5.estado === "ok" && t5?.responsible_user_id === 3);
  esquecerCamposDaKommo();
}

console.log("\nTela, rotina e banco");
{
  const item = SETORES.flatMap((s) => s.itens).find((i) => i.href === "/admin/kommo/automacoes");
  confere("a tela está no Sistema, só para a diretoria", item?.area === "equipe" && SETORES.find((s) => s.id === "sistema")?.itens.includes(item!) === true);
  const pagina = readFileSync("src/app/admin/(painel)/kommo/automacoes/page.tsx", "utf8");
  confere("a página pede diretoria", pagina.includes("requireAdmin()"));
  const r = ROTINAS.find((x) => x.id === "kommo-avisos");
  confere("o passo tem pulso na Saúde", Boolean(r && r.origem === "pulso"));
  const rota = readFileSync("src/app/api/cron/kommo/route.ts", "utf8");
  confere("a rotina deixa o pulso dos avisos", rota.includes('registrarPulso(db, "kommo-avisos"'));
  const sql = readFileSync("supabase/migrations/0173_kommo_escrita.sql", "utf8");
  confere("0173 sem policy", !/create policy/i.test(sql));
  confere("as automações nascem desligadas", /ativa\s+boolean not null default false/.test(sql) && !/insert into public\.kommo_automacoes[^;]*true/.test(sql));
  confere("uma escrita por evento (chave única)", /chave\s+text not null unique/.test(sql));
  confere("escrita sem autor não existe", /feita_por\s+uuid not null/.test(sql));
  confere("salvar desliga", /ativa = false, ativada_por = null, ativada_em = null/.test(sql));
  confere("as funções da tela conferem a diretoria em coalesce", (sql.match(/coalesce\(public\.is_admin\(\), false\)/g) ?? []).length >= 4);
  confere("as da rodada são só da chave de serviço", /grant execute on function public\.kommo_avisos_candidatos\(\)[\s\S]*?to service_role;/.test(sql) && !/kommo_escrita_reservar[^;]*to authenticated/.test(sql));
  confere("nenhum texto com travessão na migration", !/[—–]/.test(sql));

  const m = readFileSync("supabase/migrations/0261_recuperacao_por_tipo.sql", "utf8");
  confere("0261 sem policy e sem travessão", !/create policy/i.test(m) && !/[—–]/.test(m));
  confere("0261: a rodada continua só da chave de serviço", /revoke execute on function public\.kommo_avisos_candidatos\(\) from public, anon, authenticated/.test(m) && /grant execute on function public\.kommo_avisos_candidatos\(\) to service_role/.test(m));
  confere("0261: salvar continua desligando", /ativa = false, ativada_por = null, ativada_em = null/.test(m));
  confere("0261: o pago e cancelado sai da recuperação comum", /situacao in \('cancelado', 'aguardando'\) and pagamento_em is null/.test(m));
  confere("0261: pago e cancelado só com a etapa dele", /jsonb_typeof\(rec\.etapas -> 'pago_cancelado'\) = 'number'/.test(m));
  confere("0261: as chaves das etapas batem com os tipos do código", ["pendente", "cartao", "vencido", "pago_cancelado"].every((t) => m.includes(`'${t}'`)));
  const rodada = readFileSync("src/lib/kommo/automacoes.ts", "utf8");
  confere("a rodada lê a lista do pago e cancelado e respeita o horário", rodada.includes("recuperacao_pago_cancelado") && rodada.includes("dentroDoHorario("));
  confere("a rodada põe o pago e cancelado na frente, depois o seguimento, depois os casos novos", (() => {
    const a = rodada.indexOf("cru.recuperacao_pago_cancelado ??"), b = rodada.indexOf("cru.recuperacao_seguimento ??"), c = rodada.indexOf("cru.recuperacao ??");
    return a > 0 && a < b && b < c;
  })());

  const m2 = readFileSync("supabase/migrations/0262_recuperacao_segue_e_fecha.sql", "utf8");
  confere("0262 sem policy e sem travessão", !/create policy/i.test(m2) && !/[—–]/.test(m2));
  confere("0262: a rodada continua só da chave de serviço", /revoke execute on function public\.kommo_avisos_candidatos\(\) from public, anon, authenticated/.test(m2) && /grant execute on function public\.kommo_avisos_candidatos\(\) to service_role/.test(m2));
  confere("0262: salvar continua desligando", /ativa = false, ativada_por = null, ativada_em = null/.test(m2));
  confere("0262: o ganho vazio não vira venda", m2.includes("'recuperacao:ganho_vazio:' || n.id") && m2.includes("kommo_vendas_candidatos"));
  confere("0262: as chaves do código batem com as do banco", ["'segundo'", "'criar_em'", "recuperacao:ganho:", "recuperacao:perdido:", "recuperacao_seguimento", "motivo_sem_retorno", "do_pedido"].every((t) => m2.includes(t)));
  confere("0262: o funil de venda é a mesma expressão de vendas.ts", m2.includes("f.nome ~* '^\\s*ecomm.*(whats|recupera)' and f.nome !~* '(p[oó]s|sac|pdv)'"));

  const m3 = readFileSync("supabase/migrations/0263_fila_da_recuperacao.sql", "utf8");
  confere("0263 sem policy e sem travessão", !/create policy/i.test(m3) && !/[—–]/.test(m3));
  confere("0263: a vez é só da chave de serviço", /grant execute on function public\.kommo_fila_ultimo\(text\) to service_role/.test(m3) && /grant execute on function public\.kommo_fila_marcar\(text, bigint\) to service_role/.test(m3) && !/kommo_fila_[a-z]+\([^)]*\) to authenticated/.test(m3));
  confere("0263: salvar continua desligando", /ativa = false, ativada_por = null, ativada_em = null/.test(m3));
  confere("0263: as chaves da fila batem com o código", ["'membros'", "'sabado'", "'fora_do_horario'", "'funil_dono'"].every((t) => m3.includes(t)));
  confere("a rodada e a escrita usam as funções da vez", rodada.includes('"kommo_automacoes"') && readFileSync("src/lib/kommo/escrever.ts", "utf8").includes('"kommo_fila_marcar"'));
}

console.log("\nSó escrever.ts escreve na Kommo");
{
  const arquivos = readdirSync("src/lib/kommo").filter((f) => f.endsWith(".ts"));
  const escritas = arquivos.flatMap((f) => [...readFileSync(`src/lib/kommo/${f}`, "utf8").matchAll(/metodo: "(POST|PATCH|DELETE)"/g)].map((m) => `${f}:${m[1]}`));
  const fora = escritas.filter((e) => !e.startsWith("escrever.ts:") && e !== "webhook.ts:POST");
  confere("POST e PATCH só em escrever.ts (e o cadastro do webhook)", fora.length === 0, fora.join(","));
  confere("escrever.ts nunca apaga nada na Kommo", !escritas.includes("escrever.ts:DELETE"));
}

if (falhas > 0) {
  console.error(`\n${falhas} ${falhas === 1 ? "conferência falhou" : "conferências falharam"}.`);
  process.exit(1);
}
console.log("\nTudo certo.");
