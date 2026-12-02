/**
 * Confere as contas da ficha do cliente e das oportunidades de venda. Roda sem
 * banco e sem navegador:
 *   node --experimental-strip-types scripts/teste-clientes.mts
 *
 * Os textos de gravação daqui têm a FORMA dos que a loja recebe (medida em
 * 14/11/2026: "nome 18/07/26", "nome 03.12.18", "12.06", "1 Cor 13:4-7"), com
 * nomes inventados. Nenhum cliente de verdade mora neste arquivo.
 */
import {
  chaveDoCliente, interpretarBusca, lerRef, nomeArrumado, normalizarTelefone, primeiroNome, refDoPedido,
} from "../src/lib/clientes/identidade.ts";
import {
  CARENCIA_DA_GRAVACAO, DIAS_DEPOIS, MARCOS_EM_MESES, TIPOS,
  dataPorExtenso, datasNaGravacao, diasEntre, interpretarDataDigitada, lerDataParcial, listaQueVale, lojaParaConvidar,
  ocorrenciaNoAno, oportunidadesDoCliente, prazoEmPalavra, somarMeses, sugestoesDaGravacao, tipoDaPeca, tomDoPrazo,
  type ClienteParaConta, type CompraParaConta, type FichaParaConta,
  DIAS_DO_AVISO, ENDERECO_DAS_OPORTUNIDADES, separarParaOAviso,
} from "../src/lib/clientes/oportunidades.ts";
import { ITENS_POR_VEZ, cortar, instanteDoEvento, lerLinhaDoTempo, montarLinhaDoTempo, negociosDoBloco, type FichaParaALinha } from "../src/lib/clientes/linha-do-tempo.ts";
import { lerEvento } from "../src/lib/pedidos/historico.ts";
import {
  ESPERA, JANELAS as JANELAS_DA_LISTA, POR_DIA, PRAZO_DO_CHAMADO_DIAS, RESULTADOS, TETO_POR_FONTE, OPCOES_DE_RESULTADO, SEM_INTERESSE, deOndeCuida, textoDeQuemCuida, situacaoDoChamado, fotoDoItem, arosDoPedido, linkDoWhatsapp, mesesDesde, montarListaDoDia, quemCuida,
  pecaCurta, pesoDe, textos, type Candidato, type ContatoDeHoje, PESO_DO_TOQUE,
  PRAZO_DA_ATRIBUICAO, lerPlacar, taxaDeConversa,
} from "../src/lib/clientes/prospeccao.ts";

let falhas = 0;
function confere(nome: string, ok: boolean, detalhe = "") {
  if (ok) console.log(`  ok  ${nome}`);
  else {
    falhas++;
    console.error(`  ERRO ${nome}${detalhe ? `\n       ${detalhe}` : ""}`);
  }
}
const igual = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

console.log("Quem é o cliente");
{
  confere("telefone com máscara vira 55 mais DDD e número", normalizarTelefone("(11) 98888-7777") === "5511988887777");
  confere("telefone que já veio com +55 não ganha outro 55", normalizarTelefone("+55 11 98888-7777") === "5511988887777");
  confere("fixo de dez dígitos vale", normalizarTelefone("11 3333-4444") === "551133334444");
  confere("número curto ou vazio não é telefone", normalizarTelefone("98888-7777") === null && normalizarTelefone("") === null && normalizarTelefone(null) === null);
  confere("a chave é o telefone, depois o e-mail, depois o código", chaveDoCliente({ telefone: "5511988887777", email: "a@b.com", codigo: "123" }) === "5511988887777"
    && chaveDoCliente({ telefone: null, email: "a@b.com", codigo: "123" }) === "a@b.com"
    && chaveDoCliente({ codigo: "123" }) === "123" && chaveDoCliente({}) === null);

  confere("referência de pedido", igual(lerRef("p48213"), { tipo: "pedido", pedido: 48213 }) && refDoPedido(48213) === "p48213");
  confere("referência de venda por fora e de cadastro no grupo", lerRef("v0f8fad5b-d9cb-469f-a165-70867728950e")?.tipo === "venda" && lerRef("l0f8fad5b-d9cb-469f-a165-70867728950e")?.tipo === "lead");
  confere("telefone, e-mail e lixo não são referência", lerRef("5511988887777") === null && lerRef("a@b.com") === null && lerRef("p0") === null && lerRef("pabc") === null && lerRef("vnao-e-uuid") === null && lerRef(undefined) === null);

  confere("busca vazia ou de uma letra não busca nada", interpretarBusca("") === null && interpretarBusca(" a ") === null);
  confere("número curto é pedido e também pedaço de telefone", igual(interpretarBusca("48213"), { nome: null, telefone: "48213", email: null, pedido: 48213 }));
  confere("três dígitos é só pedido", igual(interpretarBusca("482"), { nome: null, telefone: null, email: null, pedido: 482 }));
  confere("telefone digitado com máscara e +55 perde o país", interpretarBusca("+55 (11) 98888-7777")?.telefone === "11988887777" && interpretarBusca("+55 (11) 98888-7777")?.pedido === null);
  confere("telefone sem DDD também busca", interpretarBusca("98888-7777")?.telefone === "988887777");
  confere("com arroba é e-mail, em minúsculas", interpretarBusca("Ana.Souza@Gmail.com")?.email === "ana.souza@gmail.com");
  confere("nome vira palavras sem acento", igual(interpretarBusca("  João   da Conceição ")?.nome, ["joao", "da", "conceicao"]));
  confere("curinga digitado no nome não chega ao banco", igual(interpretarBusca("ma%ria_")?.nome, ["ma", "ria"]));

  confere("nome em maiúsculas é arrumado, com as partículas em minúscula", nomeArrumado("MARIA APARECIDA DA SILVA") === "Maria Aparecida da Silva");
  confere("nome em minúsculas é arrumado", nomeArrumado("joão e maria dos santos") === "João e Maria dos Santos");
  confere("nome já misto fica como está", nomeArrumado("Ana McDonald") === "Ana McDonald");
  confere("primeiro nome", primeiroNome("CARLOS EDUARDO") === "Carlos" && primeiroNome("  ana  paula souza") === "Ana");
  confere("nome vazio é null", nomeArrumado("  ") === null && primeiroNome(null) === null);
}

console.log("\nDatas");
{
  confere("data com ano e sem ano", igual(lerDataParcial("2024-06-12"), { ano: 2024, mes: 6, dia: 12 }) && igual(lerDataParcial("06-12"), { ano: null, mes: 6, dia: 12 }));
  confere("dia que não existe é recusado", lerDataParcial("02-30") === null && lerDataParcial("2025-02-29") === null && lerDataParcial("04-31") === null && lerDataParcial("13-01") === null);
  confere("29 de fevereiro vale sem ano e em ano bissexto", lerDataParcial("02-29") !== null && lerDataParcial("2024-02-29") !== null);
  confere("por extenso", dataPorExtenso("2024-06-12") === "12/06/2024" && dataPorExtenso("06-12") === "12/06" && dataPorExtenso("lixo") === "");

  confere("digitado: dia e mês", interpretarDataDigitada("12/06", 2026) === "06-12" && interpretarDataDigitada("5.3", 2026) === "03-05");
  confere("digitado: com ano de quatro e de dois dígitos", interpretarDataDigitada("12/06/2024", 2026) === "2024-06-12" && interpretarDataDigitada("12-06-24", 2026) === "2024-06-12");
  confere("digitado: ano de dois dígitos do século passado", interpretarDataDigitada("03/09/88", 2026) === "1988-09-03");
  confere("digitado: vazio apaga, torto pede correção", interpretarDataDigitada("  ", 2026) === null && interpretarDataDigitada("31/02", 2026) === undefined && interpretarDataDigitada("amanhã", 2026) === undefined && interpretarDataDigitada("12/06/1820", 2026) === undefined);

  confere("somar meses não estoura o mês", somarMeses("2026-04-30", 10) === "2027-02-28" && somarMeses("2027-04-30", 10) === "2028-02-29" && somarMeses("2026-05-12", 12) === "2027-05-12" && somarMeses("2026-11-30", 3) === "2027-02-28");
  confere("dias entre datas", diasEntre("2026-11-14", "2026-11-21") === 7 && diasEntre("2026-11-14", "2026-11-10") === -4 && diasEntre("2026-12-30", "2027-01-02") === 3);
  confere("29 de fevereiro cai em 28 no ano comum", ocorrenciaNoAno("02-29", 2027) === "2027-02-28" && ocorrenciaNoAno("02-29", 2028) === "2028-02-29");
}

console.log("\nData na gravação");
{
  const d = (t: string, ano = 2026) => datasNaGravacao(t, ano);
  confere("nome e data com barra e ano de dois dígitos", igual(d("Ana 18/07/26"), ["2026-07-18"]));
  confere("data com ponto e ano antigo", igual(d("Leo 03.12.18"), ["2018-12-03"]));
  confere("data com ano de quatro dígitos", igual(d("Bia 24/10/2026"), ["2026-10-24"]) && igual(d("10/05/2008"), ["2008-05-10"]));
  confere("só dia e mês", igual(d("André 12.06"), ["06-12"]) && igual(d("31/10"), ["10-31"]) && igual(d("Rui 27-03"), ["03-27"]));
  confere("data antes do nome e com enfeite", igual(d("14.02.2026 - Lia &#9825; Gil"), ["2026-02-14"]) && igual(d("08/06/26 &#9825;Nei&#9825;"), ["2026-06-08"]));
  confere("um dígito no dia e no mês", igual(d("Eva | 8.5"), ["05-08"]));
  confere("data no futuro próximo do pedido continua neste século", igual(d("Ivo 02.01.2027"), ["2027-01-02"]) && igual(d("Ivo 02.01.27"), ["2027-01-02"]));
  confere("versículo não é data", igual(d("1 Cor 13:4-7"), []) && igual(d("Rute 1:16-17"), []) && igual(d("Ct 8:7 &#9825;"), []) && igual(d("Ec 4:12"), []));
  confere("mês que não existe não é data", igual(d("Edu.&#10084; 12.26"), []) && igual(d("45/60"), []));
  confere("só nome não tem data", igual(d("Paulo Victor"), []) && igual(d(""), []) && igual(d(null), []));
  confere("ano absurdo cai fora e fica o dia e o mês", igual(d("12/06/1820"), ["06-12"]));
  confere("a mesma data duas vezes conta uma", igual(d("12.06 e 12/06"), ["06-12"]));
  confere("duas datas no mesmo texto", igual(d("12/06/2020 e 20/11/2026"), ["2020-06-12", "2026-11-20"]));
}

console.log("\nO que a peça é");
{
  confere("par de namoro com solitário de brinde é namoro, não noivado", tipoDaPeca("Par de Alianças de Namoro Elegance em Prata 950 2mm + Anel Solitário Brinde (Ref. JK9015A)") === "namoro");
  confere("namoro e compromisso é namoro", tipoDaPeca("Par de Alianças de Prata Elegance + Anel Solitário Brinde para Namoro e Compromisso 2mm") === "namoro");
  confere("casamento", tipoDaPeca("Par de Alianças de Casamento Banhada a Ouro 18k Tradicional 3mm + Anel Brinde") === "casamento");
  confere("noivado", tipoDaPeca("Anel de Noivado em Ouro 18k") === "noivado");
  confere("aliança que o nome não diz para quê", tipoDaPeca("Par de Alianças de Moeda Antiga Banhada a Ouro 18k 4mm + Anel Solitário Brinde") === "alianca");
  confere("anel solto", tipoDaPeca("Anel Solitário de Prata - Modelo Diamond") === "anel" && tipoDaPeca("Anel de Formatura em Prata Pedra Oval") === "anel");
  confere("o resto", tipoDaPeca("Caixinha para Alianças e Anel - Formato de Rosa") === "outra" && tipoDaPeca("Brinco Semijoia Banhado a Ouro 18k") === "outra" && tipoDaPeca("Gargantilha Charm") === "outra" && tipoDaPeca(null) === "outra");
}

console.log("\nOportunidades");
{
  const HOJE = "2026-11-14";
  const LOJAS = [
    { nome: "Osasco Plaza Shopping", cidade: "Osasco" },
    { nome: "Shopping União de Osasco", cidade: "Osasco" },
    { nome: "Grand Plaza Shopping", cidade: "Santo André" },
  ];
  const ficha = (f: Partial<FichaParaConta> = {}): FichaParaConta => ({
    fase: "nao_sei", parNome: null, aniversario: null, aniversarioPar: null, dataNamoro: null, dataCasamento: null, datasRecusadas: [], ...f,
  });
  const compra = (dia: string, nome: string, gravacoes: string[] = [], extra: Partial<CompraParaConta> = {}): CompraParaConta => ({
    pedido: 1000, dia, frete: "CORREIOS SEDEX", cidade: "Curitiba", uf: "PR", pecas: [{ nome, gravacoes }], ...extra,
  });
  const cliente = (c: Partial<ClienteParaConta> = {}): ClienteParaConta => ({ nome: "Ana", ficha: null, compras: [], marcadas: [], ...c });
  const NAMORO = "Par de Alianças de Namoro em Prata 950 3mm + Anel Solitário Brinde";
  const CASAMENTO = "Par de Alianças de Casamento Banhada a Ouro 18k 4mm + Anel Brinde";
  const conta = (c: ClienteParaConta, dias = 30, hoje = HOJE) => oportunidadesDoCliente(c, hoje, dias, LOJAS);
  const tipos = (c: ClienteParaConta, dias = 30, hoje = HOJE) => conta(c, dias, hoje).map((o) => `${o.tipo}@${o.ocorrencia}`);

  confere("cliente sem ficha e sem compra não gera nada", conta(cliente()).length === 0);

  // Aniversários
  const comAniversario = cliente({ ficha: ficha({ aniversario: "11-20", aniversarioPar: "1995-12-01", parNome: "Leo" }) });
  confere("aniversário do cliente e do par dentro da janela", igual(tipos(comAniversario), ["aniversario_cliente@2026-11-20", "aniversario_par@2026-12-01"]));
  confere("fora da janela não aparece", igual(tipos(comAniversario, 5), []));
  confere("os dias até a data", conta(comAniversario)[0].emDias === 6 && conta(comAniversario)[0].origem === "ficha");
  confere("o texto usa o nome do par", conta(comAniversario)[1].motivo === "Aniversário de Leo, par de Ana." && conta(comAniversario)[1].oferecer.startsWith("Presente para Leo"));
  confere("aniversário que passou há pouco continua, marcado como atrasado", igual(tipos(cliente({ ficha: ficha({ aniversario: "11-10" }) })), ["aniversario_cliente@2026-11-10"]) && conta(cliente({ ficha: ficha({ aniversario: "11-10" }) }))[0].emDias === -4);
  confere("aniversário que passou há mais de uma semana some", igual(tipos(cliente({ ficha: ficha({ aniversario: "11-01" }) })), []));
  confere("a janela atravessa o ano", igual(tipos(cliente({ ficha: ficha({ aniversario: "01-05" }) }), 90), ["aniversario_cliente@2027-01-05"]));
  confere("aniversário em 29 de fevereiro cai em 28 no ano comum", igual(tipos(cliente({ ficha: ficha({ aniversario: "02-29" }) }), 30, "2027-02-10"), ["aniversario_cliente@2027-02-28"]));

  // Marcar
  const marcado = { ...comAniversario, marcadas: [{ tipo: "aniversario_cliente" as const, ocorrencia: "2026-11-20", decisao: "falei" as const }] };
  confere("o que foi marcado como já falei não volta", igual(tipos(marcado), ["aniversario_par@2026-12-01"]));
  confere("a do ano seguinte volta", igual(tipos(marcado, 30, "2027-11-01"), ["aniversario_cliente@2027-11-20", "aniversario_par@2027-12-01"]));
  confere("não vale também tira", igual(tipos({ ...comAniversario, marcadas: [{ tipo: "aniversario_par", ocorrencia: "2026-12-01", decisao: "nao_vale" }] }), ["aniversario_cliente@2026-11-20"]));
  confere("marca reaberta volta para a lista", tipos({ ...comAniversario, marcadas: [{ tipo: "aniversario_cliente", ocorrencia: "2026-11-20", decisao: "reaberta" }] }).length === 2);

  // Namoro pela ficha
  const namoraHaTres = cliente({ ficha: ficha({ fase: "namoro", dataNamoro: "2023-11-25" }) });
  confere("aniversário de namoro com os anos", igual(tipos(namoraHaTres), ["aniversario_namoro@2026-11-25"]) && conta(namoraHaTres)[0].motivo === "3 anos de namoro.");
  confere("com dois anos ou mais, a sugestão fala de noivado", conta(namoraHaTres)[0].oferecer.includes("noivado"));
  confere("com um ano, a sugestão não fala de noivado", !conta(cliente({ ficha: ficha({ fase: "namoro", dataNamoro: "2025-11-25" }) }))[0].oferecer.includes("noivado") && conta(cliente({ ficha: ficha({ dataNamoro: "2025-11-25" }) }))[0].motivo === "1 ano de namoro.");
  confere("namoro sem ano não diz quantos anos", conta(cliente({ ficha: ficha({ dataNamoro: "11-25" }) }))[0].motivo === "Aniversário de namoro.");
  confere("a própria data do namoro, no ano em que começou, não é aniversário", igual(tipos(cliente({ ficha: ficha({ dataNamoro: "2026-11-25" }) })), []));

  // Namoro pela gravação
  const gravou = cliente({ compras: [compra("2026-06-01", NAMORO, ["Ana 25/11/2023", "Leo 25/11/2023"])] });
  confere("data gravada vira oportunidade sugerida", igual(tipos(gravou), ["aniversario_namoro@2026-11-25"]) && conta(gravou)[0].origem === "gravacao");
  confere("o texto da sugestão diz que é palpite", conta(gravou)[0].motivo === "A aliança foi gravada com 25/11/2023. Pode ser o aniversário de namoro, de 3 anos.");
  confere("a mesma data nos dois aros conta uma vez", sugestoesDaGravacao(gravou).length === 1 && sugestoesDaGravacao(gravou)[0].campo === "data_namoro");
  confere("com a data confirmada na ficha, vale a ficha e a sugestão some", conta({ ...gravou, ficha: ficha({ dataNamoro: "2023-11-25" }) })[0].origem === "ficha" && sugestoesDaGravacao({ ...gravou, ficha: ficha({ dataNamoro: "2023-11-25" }) }).length === 0);
  confere("data recusada não é sugerida nem vira oportunidade", sugestoesDaGravacao({ ...gravou, ficha: ficha({ datasRecusadas: ["2023-11-25"] }) }).length === 0 && tipos({ ...gravou, ficha: ficha({ datasRecusadas: ["2023-11-25"] }) }).length === 0);
  const acabouDeComprar = cliente({ compras: [compra("2026-11-05", NAMORO, ["Ana 20/11"])] });
  confere(`data gravada a menos de ${CARENCIA_DA_GRAVACAO} dias da compra não gera oportunidade`, tipos(acabouDeComprar).length === 0 && sugestoesDaGravacao(acabouDeComprar).length === 1);
  confere("a mesma gravação gera oportunidade no ano seguinte", tipos(acabouDeComprar, 30, "2027-11-01").includes("aniversario_namoro@2027-11-20"));
  confere("versículo gravado não gera nada", tipos(cliente({ compras: [compra("2026-06-01", NAMORO, ["1 Cor 13:4-7"])] })).length === 0);

  // Casamento
  const vaiCasar = cliente({ ficha: ficha({ fase: "casamento_marcado", dataCasamento: "2026-12-05" }), compras: [compra("2026-10-20", NAMORO)] });
  confere("casamento chegando para quem não comprou aliança de casamento", igual(tipos(vaiCasar), ["casamento_chegando@2026-12-05"]) && conta(vaiCasar)[0].motivo.includes("05/12/2026"));
  confere("quem já comprou a de casamento não entra", tipos({ ...vaiCasar, compras: [compra("2026-10-20", CASAMENTO)] }).length === 0);
  confere("casamento que já passou não é mais casamento chegando", tipos(cliente({ ficha: ficha({ fase: "casamento_marcado", dataCasamento: "2026-11-10" }) })).length === 0);
  confere("casamento sem ano e fase diferente de casado é casamento chegando", igual(tipos(cliente({ ficha: ficha({ fase: "noivado", dataCasamento: "12-05" }) })), ["casamento_chegando@2026-12-05"]));
  confere("casamento sem ano e fase casado é aniversário", igual(tipos(cliente({ ficha: ficha({ fase: "casado", dataCasamento: "12-05" }) })), ["aniversario_casamento@2026-12-05"]));
  const casadoHaCinco = cliente({ ficha: ficha({ fase: "casado", dataCasamento: "2021-11-30" }) });
  confere("aniversário de casamento com os anos", igual(tipos(casadoHaCinco), ["aniversario_casamento@2026-11-30"]) && conta(casadoHaCinco)[0].motivo === "5 anos de casamento.");
  const gravouCasamento = cliente({ compras: [compra("2025-03-01", CASAMENTO, ["Ana e Leo 22/11/2025"])] });
  confere("data gravada na aliança de casamento sugere aniversário de casamento", igual(tipos(gravouCasamento), ["aniversario_casamento@2026-11-22"]) && sugestoesDaGravacao(gravouCasamento)[0].campo === "data_casamento");
  confere("no ano do próprio casamento gravado, não há aniversário", tipos(gravouCasamento, 30, "2025-11-01").length === 0);

  // Namoro sem noivado
  const namoroAntigo = cliente({ compras: [compra("2026-01-20", NAMORO)] });
  confere("dez meses da aliança de namoro, sem noivado nem casamento", igual(tipos(namoroAntigo), ["namoro_sem_noivado@2026-11-20"]) && conta(namoroAntigo)[0].motivo.startsWith("Comprou aliança de namoro há 10 meses"));
  confere("antes de dez meses não aparece", tipos(cliente({ compras: [compra("2026-03-20", NAMORO)] })).length === 0);
  confere("quem comprou de casamento depois não entra", tipos({ ...namoroAntigo, compras: [...namoroAntigo.compras, compra("2026-09-01", CASAMENTO)] }).every((t) => !t.startsWith("namoro_sem_noivado")));
  confere("aliança sem finalidade no nome também tira da lista", tipos({ ...namoroAntigo, compras: [...namoroAntigo.compras, compra("2026-09-01", "Par de Alianças de Moeda Antiga Banhada a Ouro 18k")] }).every((t) => !t.startsWith("namoro_sem_noivado")));
  confere("ficha dizendo casado tira da lista", tipos({ ...namoroAntigo, ficha: ficha({ fase: "casado" }) }).length === 0);
  confere("vale a compra de namoro mais recente", tipos({ ...namoroAntigo, compras: [...namoroAntigo.compras, compra("2026-08-01", NAMORO)] }).length === 0);
  confere(`o marco de dez meses espera ${DIAS_DEPOIS.namoro_sem_noivado} dias e some`, tipos(namoroAntigo, 30, "2027-01-04").includes("namoro_sem_noivado@2026-11-20") && tipos(namoroAntigo, 30, "2027-01-05").every((t) => !t.startsWith("namoro_sem_noivado")));
  confere("o marco volta um ano depois, aos 22 meses", tipos(namoroAntigo, 30, "2027-11-01").includes("namoro_sem_noivado@2027-11-20") && conta(namoroAntigo, 30, "2027-11-01").some((o) => o.motivo.includes("há 22 meses")));

  // Um ano da compra
  const umAno = cliente({ compras: [compra("2025-11-28", NAMORO, [], { pedido: 4321 })] });
  const polir = conta(umAno).find((o) => o.tipo === "um_ano_da_compra");
  confere("um ano da compra", polir?.ocorrencia === "2026-11-28" && polir.motivo === "Um ano da compra (pedido 4321).");
  confere("cliente de cidade sem loja não é convidado para a loja", polir?.oferecer.startsWith("Cliente de Curitiba (PR), sem loja da JK na cidade") === true);
  const retirou = cliente({ compras: [compra("2025-11-28", NAMORO, [], { frete: "Retire na loja do Shopping Plaza - Osasco", cidade: "São Paulo", uf: "SP" })] });
  confere("quem retirou na loja é convidado para a mesma loja", conta(retirou).find((o) => o.tipo === "um_ano_da_compra")?.oferecer.includes("na loja do Shopping Plaza, Osasco, onde retirou o pedido") === true);
  const deOsasco = cliente({ compras: [compra("2025-11-28", NAMORO, [], { cidade: "OSASCO", uf: "SP" })] });
  confere("cidade com mais de uma loja lista as lojas", conta(deOsasco).find((o) => o.tipo === "um_ano_da_compra")?.oferecer.includes("em uma das lojas de OSASCO: Osasco Plaza Shopping, Shopping União de Osasco") === true);
  const deSantoAndre = cliente({ compras: [compra("2025-11-28", NAMORO, [], { cidade: "santo andre", uf: "SP" })] });
  confere("cidade com uma loja, mesmo escrita sem acento", conta(deSantoAndre).find((o) => o.tipo === "um_ano_da_compra")?.oferecer.includes("na loja Grand Plaza Shopping") === true);
  confere("nenhum convite promete serviço grátis nem prazo", conta(retirou).every((o) => !/gr[aá]tis|gratuit|desconto|%/i.test(o.oferecer)));
  confere("brinco e caixinha sozinhos não pedem polimento", tipos(cliente({ compras: [compra("2025-11-28", "Brinco Semijoia Banhado a Ouro 18k")] })).length === 0);
  const semItens = cliente({ compras: [{ pedido: 77, dia: "2025-11-28", frete: null, cidade: null, uf: null, pecas: null }] });
  confere("pedido sem os itens no painel entra no um ano da compra, com aviso", conta(semItens).length === 1 && conta(semItens)[0].tipo === "um_ano_da_compra" && conta(semItens)[0].oferecer.includes("não estão no painel"));
  confere("pedido sem os itens não conta como namoro", tipos(cliente({ compras: [{ pedido: 77, dia: "2026-01-20", frete: null, cidade: null, uf: null, pecas: null }] })).length === 0);
  confere("dois anos da compra", conta(umAno, 30, "2027-11-10").some((o) => o.tipo === "um_ano_da_compra" && o.motivo.startsWith("2 anos da compra")));
  confere("a loja de retirada é lida do frete", igual(lojaParaConvidar(retirou.compras[0], LOJAS), { retirada: "Shopping Plaza, Osasco", daCidade: [] }));

  // Geral
  const tudo = cliente({
    ficha: ficha({ aniversario: "11-16", dataNamoro: "2024-11-15" }),
    compras: [compra("2026-01-20", NAMORO)],
  });
  confere("a lista sai por ordem de data", igual(tipos(tudo), ["aniversario_namoro@2026-11-15", "aniversario_cliente@2026-11-16", "namoro_sem_noivado@2026-11-20"]));
  const frases = conta(tudo).flatMap((o) => [o.motivo, o.oferecer]).concat(conta(vaiCasar).flatMap((o) => [o.motivo, o.oferecer]), conta(retirou).flatMap((o) => [o.motivo, o.oferecer]), TIPOS.map((t) => t.nome));
  confere("nenhum texto com travessão", frases.every((f) => !/[—–]/.test(f)));
  confere("os marcos que o banco usa para separar candidatos são os da conta", igual(MARCOS_EM_MESES, [10, 12]));

  confere("prazo em palavra", prazoEmPalavra(0) === "hoje" && prazoEmPalavra(1) === "amanhã" && prazoEmPalavra(12) === "em 12 dias" && prazoEmPalavra(-1) === "ontem" && prazoEmPalavra(-3) === "há 3 dias");
  confere("a cor do prazo", tomDoPrazo(-2) === "ruim" && tomDoPrazo(0) === "atencao" && tomDoPrazo(1) === "atencao" && tomDoPrazo(5) === "neutro");
}

console.log("\nA lista na tela, sem esperar o redesenho da página");
{
  const o = (id: string, ocorrencia: string) => ({ id, ocorrencia });
  const A = o("a", "2026-11-20"), B = o("b", "2026-11-25"), C = o("c", "2026-12-01");
  const ids = (l: { id: string }[]) => l.map((x) => x.id).join();
  const vale = (servidor: typeof A[], marcadas: typeof A[], reabertas: typeof A[]) => ids(listaQueVale(servidor, marcadas, reabertas, (x) => x.id));
  confere("sem nada feito na visita, vale a lista do servidor", vale([A, B, C], [], []) === "a,b,c");
  confere("marcada agora sai, mesmo que o servidor ainda a devolva", vale([A, B, C], [B], []) === "a,c");
  confere("marcada agora e o servidor já sem ela: continua fora", vale([A, C], [B], []) === "a,c");
  confere("reaberta agora volta, mesmo que o servidor ainda não a devolva", vale([A, C], [], [B]) === "a,b,c");
  confere("reaberta agora e o servidor já com ela: não aparece duas vezes", vale([A, B, C], [], [B]) === "a,b,c");
  confere("marcar de novo o que foi reaberto tira da lista", vale([A, C], [B], [B]) === "a,c");
  confere("a que voltou entra na ordem da data, não no fim", vale([C], [], [A]) === "a,c");
}

console.log("\nO número do menu e o cartão do Início");
{
  const em = (dias: number[]) => dias.map((emDias) => ({ emDias }));
  const r = separarParaOAviso(em([-10, -1, 0, 3, 7, 8, 30]));
  confere("vence em até sete dias, com hoje dentro e o oitavo dia fora", r.daSemana.map((o) => o.emDias).join() === "0,3,7");
  confere("o que passou da data e ninguém marcou conta como atrasada", r.atrasadas === 2);
  confere("o número do menu é a soma das duas partes", r.total === 5);
  confere("sem nada aberto, o número é zero e o cartão some", separarParaOAviso([]).total === 0 && separarParaOAviso(em([9, 40])).total === 0);
  confere("a janela é de sete dias e o número mora no endereço da tela", DIAS_DO_AVISO === 7 && ENDERECO_DAS_OPORTUNIDADES === "/admin/oportunidades");
}

console.log("\nLinha do tempo do cliente (cartão 54)");
{
  // A forma do que `linha_do_tempo_do_cliente` devolve, com dados inventados.
  const cru = {
    ok: true,
    kommo: {
      lido_em: "2026-11-18T22:00:00Z",
      contatos: 1,
      negocios: [
        { id: 10, nome: "Negócio A", funil: "WHATS", etapa: "Atendimento", fase: "esperando_vendedor", aberto: true, ganho: false, perdido: false, apagado: false,
          etapa_desde: "2026-11-18T20:00:00Z", criado_em: "2026-11-10T12:00:00Z", fechado_em: null, esperando_desde: "2026-11-18T21:00:00Z",
          responsavel: "Usuário Kommo", pessoa: null, meu: false, valor: null, pedido_tray: null, link: "https://x.kommo.com/leads/detail/10" },
        { id: 11, nome: "Negócio B", funil: "WHATS", etapa: "Venda ganha", fase: "ganho", aberto: false, ganho: true, perdido: false, apagado: false,
          etapa_desde: "2026-11-12T12:00:00Z", criado_em: "2026-11-11T12:00:00Z", fechado_em: "2026-11-12T12:00:00Z", esperando_desde: "2026-11-18T21:00:00Z",
          responsavel: "Outro", pessoa: "Caio", meu: true, valor: 990, pedido_tray: "500", link: "https://x.kommo.com/leads/detail/11" },
        { id: 12, nome: "Apagado", aberto: false, apagado: true, criado_em: "2026-11-01T12:00:00Z", link: "https://x.kommo.com/leads/detail/12" },
        { id: 13, nome: "Sem link" },
      ],
      eventos: [
        { id: "e1", tipo: "lead_added", em: "2026-11-10T12:00:00Z", negocio: 10, quem: null, robo: true },
        { id: "e2", tipo: "lead_status_changed", em: "2026-11-18T20:00:00Z", negocio: 10, quem: "Caio", robo: false,
          etapa_de: { funil: "WHATS", etapa: "Novo" }, etapa_para: { funil: "WHATS", etapa: "Atendimento" } },
        { id: "e3", tipo: "incoming_chat_message", em: "2026-11-18T21:00:00Z", negocio: 10 },
      ],
    },
    pedidos: [
      { pedido: 500, eventos: [
          { tipo: "criado", em: "2026-11-12T10:00:00-03:00" },
          { tipo: "chegada", em: "2026-11-12T09:00:00-03:00", canal: "meta" },
          { tipo: "pago", dia: "2026-11-12" },
          { tipo: "venda_fora", em: "2026-11-12T11:00:00-03:00", valor: null },
          { tipo: "fabrica", em: "2026-11-13T10:00:00-03:00", de: "a_produzir", para: "em_producao", quem: "Ana" },
          { tipo: "vendedor", em: "2026-11-12T12:00:00-03:00", quem: "Caio", por: "Caio", proprio: true },
        ],
        origem: { origem: { chegou_em: "2026-11-12T09:00:00-03:00", canal: "meta", plataforma: "meta", campanha_nome: "Campanha X", anuncio_nome: "Anúncio Y" },
                  chegadas: [ { em: "2026-11-12T09:00:00-03:00", canal: "meta" }, { em: "2026-11-11T09:00:00-03:00", canal: "google_organico" } ] } },
      { pedido: 499, eventos: [
          { tipo: "criado", em: "2026-11-11T10:00:00-03:00" },
          { tipo: "chegada", em: "2026-11-11T09:00:00-03:00", canal: "google_organico" },
          { tipo: "chegada", em: "2026-11-05T09:00:00-03:00", canal: "bio", plataforma: null, campanha: null },
        ], origem: null },
    ],
    vendas: { fabrica: [{ tipo: "fabrica", em: "2026-11-14T10:00:00-03:00", de: null, para: "a_produzir", quem: "Ana" }], suporte: [] },
  };
  const d = lerLinhaDoTempo(cru, lerEvento);
  confere("a leitura descarta negócio sem link e evento de mensagem", d !== null && d.kommo.negocios.length === 3 && d.kommo.eventos.length === 2);
  confere("sem acesso (nulo) ou ok falso não vira linha", lerLinhaDoTempo(null, lerEvento) === null && lerLinhaDoTempo({ ok: false }, lerEvento) === null);

  const ficha: FichaParaALinha = {
    pedidos: [
      { pedido: 500, feitoEm: "2026-11-12T10:00:00-03:00", dia: "2026-11-12", status: "A ENVIAR", situacao: "pago", total: 990, pagamento: null, frete: null, cidade: null, uf: null, rastreio: null, itens: [] },
      { pedido: 499, feitoEm: "2026-11-11T10:00:00-03:00", dia: "2026-11-11", status: "CANCELADO", situacao: "cancelado", total: 990, pagamento: null, frete: null, cidade: null, uf: null, rastreio: null, itens: [] },
    ],
    porFora: [{ id: "v1", dia: "2026-11-12", valor: 100, forma: "pix", canal: "whatsapp", produto: null, vendedor: "Caio", estornada: false }],
    cadastros: [{ criadoEm: "data ruim", origem: null, campanha: null, momento: null, entrouNoGrupoEm: null }],
    recuperacao: [],
  };
  const l = montarLinhaDoTempo(ficha, d);
  const tipos = l.map((i) => i.tipo);
  const datas = l.map((i) => Date.parse(i.em));
  confere("da mais nova para a mais antiga", datas.every((t, i) => i === 0 || datas[i - 1] >= t));
  confere("o pedido entra uma vez, pelo cartão da ficha, sem o \"criado\" do histórico", tipos.filter((t) => t === "pedido").length === 2 &&
    !l.some((i) => i.tipo === "do_pedido" && i.evento.tipo === "criado"));
  confere("venda por fora e recuperação do histórico não repetem a ficha", !l.some((i) => i.tipo === "do_pedido" && (i.evento.tipo === "venda_fora" || i.evento.tipo === "recuperacao")));
  const chegadas = l.filter((i): i is Extract<typeof i, { tipo: "chegada" }> => i.tipo === "chegada");
  confere("a mesma chegada vista em dois pedidos aparece uma vez", chegadas.filter((c) => c.canal === "google_organico").length === 1);
  confere("a chegada que levou a venda vem com campanha e anúncio", chegadas.some((c) => c.levou && c.campanha === "Campanha X" && c.anuncio === "Anúncio Y"));
  confere("pedido sem a origem completa fica com a chegada do histórico", chegadas.some((c) => c.canal === "bio" && !c.levou));
  confere("pago vale o fim do dia de São Paulo", instanteDoEvento({ tipo: "pago", dia: "2026-11-12" }) === "2026-11-12T23:59:00-03:00");
  confere("item com data que não se lê sai da linha", !tipos.includes("cadastro"));
  confere("negócio criado e fechado na Kommo entram, \"lead_added\" do mesmo negócio não", tipos.filter((t) => t === "kommo_criado").length === 3 &&
    tipos.filter((t) => t === "kommo_fechado").length === 1 && !l.some((i) => i.tipo === "kommo_evento" && i.evento.tipo === "lead_added"));
  confere("mudança de etapa leva o nome do negócio", l.some((i) => i.tipo === "kommo_evento" && i.evento.tipo === "lead_status_changed" && i.negocio?.nome === "Negócio A"));
  confere("fábrica da venda por fora entra sem pedido", l.some((i) => i.tipo === "do_pedido" && i.pedido === null && i.evento.tipo === "fabrica"));
  confere("nenhuma chave repetida", new Set(l.map((i) => i.chave)).size === l.length);
  confere("na mesma hora, a chegada fica abaixo do pedido", (() => {
    const mesmo = montarLinhaDoTempo({ ...ficha, porFora: [] }, { kommo: { lidoEm: null, contatos: 0, negocios: [], eventos: [] },
      pedidos: [{ pedido: 500, eventos: [], origem: { chegouEm: null, canal: null, plataforma: null, campanha: null, conjunto: null, anuncio: null, chegadas: [{ em: "2026-11-12T10:00:00-03:00", canal: "meta", source: null, campaign: null, clique: null }] } }], vendas: [] });
    return mesmo[0].tipo === "pedido" && mesmo[1].tipo === "chegada";
  })());
  confere("sem os dados da Kommo, a linha é a da ficha", montarLinhaDoTempo(ficha, null).length === 3);

  const muitos = Array.from({ length: 75 }, (_, i) => i);
  const c1 = cortar(muitos);
  confere("mostra 30 e diz quantos sobram", ITENS_POR_VEZ === 30 && c1.visiveis.length === 30 && c1.resto === 45 && cortar(muitos, 90).resto === 0);

  const agora = Date.parse("2026-11-18T22:00:00Z");
  const bloco = negociosDoBloco(d?.kommo.negocios ?? [], agora);
  confere("o bloco tira o apagado e põe o aberto na frente", bloco.length === 2 && bloco[0].id === 10 && bloco[1].id === 11);
  confere("o aberto diz há quanto espera e há quanto está na etapa", bloco[0].esperandoMin === 60 && bloco[0].naEtapaMin === 120);
  confere("negócio fechado não está esperando resposta", bloco[1].esperandoMin === null);
}

console.log("\nLista do dia (cartão 106)");
{
  const HOJE = "2026-11-29";
  confere("lê os aros do pedido e deixa o solitário de fora", arosDoPedido("Numeração Anel Solitário: 17<br />Numeração - Aro 01: 17<br />Gravação - Aro 01: Ana<br />Numeração - Aro 02: 22<br />").join(",") === "17,22");
  confere("meses inteiros, como se conta de cabeça", mesesDesde("2026-05-01", HOJE) === 6 && mesesDesde("2026-05-30", HOJE) === 5 && mesesDesde("2025-11-29", HOJE) === 12);
  confere("nome curto da peça", pecaCurta("Par de Alianças de Prata Eternal Love + Anel Solitário Modelo Diamond para Namoro - 3mm (Disponibilidade: 2 dias)") === "o par de alianças Eternal Love", pecaCurta("Par de Alianças de Prata Eternal Love + Anel"));
  confere("pedido feito à mão não vira nome de modelo", pecaCurta("PEDIDO PERSONALIZADO SITE") === "a peça personalizada");
  confere("quem cuida é só o vendedor ativo, na ordem ficha, pedido, venda por fora, Kommo", quemCuida({ ficha: "b", kommo: "a" }, ["a", "b"]) === "b" && quemCuida({ ficha: "gm", kommo: "a" }, ["a", "b"]) === "a" && quemCuida({}, ["a"]) === null);

  const op = (chave: string, tipo: "casamento_chegando" | "aniversario_cliente" | "um_ano_da_compra", emDias: number, dono = "a"): Candidato => ({
    fonte: "oportunidade", chave, ref: `p${chave.slice(-4)}`, cliente: "Ana Souza", telefone: chave, donos: { ficha: dono }, tipo,
    ocorrencia: "2026-12-01", emDias, titulo: tipo, motivo: "Motivo.", oferecer: "Oferta.",
  });
  const escada = (chave: string, dono = "a", dia = "2026-05-01"): Candidato => ({
    fonte: "escada", chave, ref: `p${chave.slice(-4)}`, cliente: "Bruno Lima", telefone: chave, donos: { ficha: dono }, dia,
    pecas: [{ pedido: 6187, dia, nome: "Par de Alianças de Prata Modelo para Namoro - 3mm", info: "Numeração - Aro 01: 17<br />Numeração - Aro 02: 20<br />" }],
  });
  const contato = (chave: string, dono = "a", dias = 2): Candidato => ({
    fonte: "contato_sem_compra", chave, ref: "l00000000-0000-4000-8000-000000000001", cliente: "Carla", telefone: chave, donos: { ficha: dono },
    criadoEm: `2026-11-${String(29 - dias).padStart(2, "0")}T12:00:00Z`, momento: "casamento", origem: "loja", campanha: "black",
  });
  const kommo = (chave: string, dono = "a"): Candidato => ({
    fonte: "kommo_perdido", chave, ref: "k123", cliente: null, telefone: chave, donos: { kommo: dono }, criadoEm: "2026-10-12T20:00:00Z", motivoCompra: "Namoro", perda: "Sem retorno",
  });
  const prata = (chave: string, dono = "a"): Candidato => ({
    fonte: "prata_para_ouro", chave, ref: `p${chave.slice(-4)}`, cliente: "Dora", telefone: chave, donos: { ficha: dono }, dia: "2026-05-20",
    pecas: [{ pedido: 6400, dia: "2026-05-20", nome: "Par de Alianças de Prata Paris Abaulada - 5mm", info: null }],
  });

  confere("casamento chegando vem antes de tudo", pesoDe(op("5511900000001", "casamento_chegando", 10), HOJE) > pesoDe(contato("5511900000002", "a", 1), HOJE));
  confere("contato novo vem antes da escada, a escada antes da Kommo, a Kommo antes da prata",
    pesoDe(contato("1", "a", 3), HOJE) > pesoDe(escada("2"), HOJE) && pesoDe(escada("2"), HOJE) > pesoDe(kommo("3"), HOJE) && pesoDe(kommo("3"), HOJE) > pesoDe(prata("4"), HOJE));

  // Cartão 121: a lista é UMA para o time; qualquer vendedor atende qualquer cliente.
  const vendedores = [{ id: "a", nome: "Ana" }, { id: "b", nome: "Beto" }];
  const hojeFeito: ContatoDeHoje = { id: 1, chave: "5511900000099", fonte: "escada", tipo: null, ref: "p1", ocorrencia: null, resultado: "falei", cliente: "X", motivo: null, vendedor: "a", em: "2026-11-29T12:00:00Z" };
  const l = montarListaDoDia({
    hoje: HOJE, eu: "Ana", euId: "a", vendedores,
    candidatos: [
      escada("5511900000001"), op("5511900000001", "casamento_chegando", 3),
      contato("5511900000002"), escada("5511900000003", "b"), prata("5511900000004"), kommo("5511900000005"),
      escada("5511900000006"), escada("5511900000099"), escada("5511900000007"),
    ],
    fora: ["5511900000006"],
    contatosDeHoje: [hojeFeito],
    porDia: 2,
  });
  confere("um nome por cliente, com a base de maior peso", l.pendentes.filter((i) => i.chave === "5511900000001").length === 1 && l.pendentes[0].fonte === "oportunidade");
  confere("quem está esperando não entra", !l.pendentes.some((i) => i.chave === "5511900000006"));
  confere("quem já foi chamado hoje não entra de novo", !l.pendentes.some((i) => i.chave === "5511900000099"));
  confere("o tamanho é o padrão por vendedor vezes os vendedores, e o feito hoje conta", l.tamanho === 4 && l.pendentes.length === 3, `${l.pendentes.length}`);
  const grande = montarListaDoDia({ hoje: HOJE, eu: "Ana", euId: "a", vendedores, candidatos: [escada("5511900000003", "b"), escada("5511900000008")], fora: [], contatosDeHoje: [], porDia: 5 });
  confere("a lista é uma só: o cliente que o Beto já atendeu aparece para a Ana, com a informação de quem cuida", grande.pendentes.some((i) => i.chave === "5511900000003" && i.cuida === "b") && grande.pendentes.length === 2);
  confere("o que não coube fica como sobra", l.sobra === 3, String(l.sobra));
  confere("a ordem é a do peso", l.pendentes.every((i, k) => k === 0 || l.pendentes[k - 1].peso >= i.peso));
  confere("o que cada um fez hoje é contado", l.feitosPor.a === 1 && !l.feitosPor.b);

  const AGORA = Date.parse("2026-11-29T15:00:00Z");
  const HORA = 3_600_000;
  const comReserva = (vendedor: string, horas: number, euId = "a", dia: string | null = null) => montarListaDoDia({
    hoje: HOJE, eu: "Ana", euId, vendedores, candidatos: [escada("5511900000201"), escada("5511900000202")], fora: [], contatosDeHoje: [], porDia: 5, agora: AGORA,
    reservas: [{ chave: "5511900000201", vendedor, em: new Date(AGORA - horas * HORA).toISOString(), dia }],
  });
  const r1 = comReserva("b", 0.1);
  confere("cliente que outro vendedor chamou sai da lista e vai para os chamados dos outros", !r1.pendentes.some((i) => i.chave === "5511900000201") && r1.emAtendimento[0]?.vendedor === "b");
  // Cartão 139: o chamado segura o cliente até o resultado, no máximo PRAZO_DO_CHAMADO_DIAS.
  confere("o chamado de outro vendedor segura por dias, não por minutos", !comReserva("b", 2 * 24).pendentes.some((i) => i.chave === "5511900000201"));
  confere(`chamado com mais de ${PRAZO_DO_CHAMADO_DIAS} dias não segura mais`, comReserva("b", PRAZO_DO_CHAMADO_DIAS * 24 + 1).pendentes.some((i) => i.chave === "5511900000201"));
  const meu = comReserva("a", 0.1);
  confere("o chamado da própria pessoa sai da lista dela (está na aba Chamei) e é contado", !meu.pendentes.some((i) => i.chave === "5511900000201") && meu.emAtendimento.length === 0 && meu.meusChamados === 1);
  confere("o chamado antigo da própria pessoa também fica só na aba", !comReserva("a", 5 * 24).pendentes.some((i) => i.chave === "5511900000201"));
  const vagaHoje = (dia: string | null) => montarListaDoDia({
    hoje: HOJE, eu: "Ana", euId: "a", vendedores: [{ id: "a", nome: "Ana" }], candidatos: [escada("5511900000211"), escada("5511900000212"), escada("5511900000213")],
    fora: [], contatosDeHoje: [], porDia: 2, agora: AGORA, reservas: [{ chave: "5511900000211", vendedor: "a", em: new Date(AGORA).toISOString(), dia }],
  });
  confere("o chamado de hoje ocupa vaga: chamar não enche a lista de novo", vagaHoje(HOJE).pendentes.length === 1 && vagaHoje("2026-11-28").pendentes.length === 2);
  confere("o prazo do chamado é o da espera do sem resposta", PRAZO_DO_CHAMADO_DIAS === ESPERA.sem_resposta);
  const sit = situacaoDoChamado({ em: new Date(AGORA - 2 * 24 * HORA).toISOString() }, AGORA);
  confere("o chamado diz até quando segura", sit.segura && Date.parse(sit.seguraAte) === AGORA + 24 * HORA && !situacaoDoChamado({ em: new Date(AGORA - 4 * 24 * HORA).toISOString() }, AGORA).segura);
  const semInteresse = OPCOES_DE_RESULTADO.find((o) => o.chave === "sem_interesse");
  confere("sem interesse é uma conversa (falei), anotada", semInteresse?.resultado === "falei" && semInteresse.nota === SEM_INTERESSE && OPCOES_DE_RESULTADO.every((o) => RESULTADOS.includes(o.resultado)));
  const foto = fotoDoItem(r1.pendentes[0]);
  confere("a fotografia do chamado leva o que a aba mostra e o que o registro pede", foto.fonte === "escada" && !!foto.frase && !!foto.motivo && "telefone" in foto);
  confere("quem cuida diz de onde vem", deOndeCuida({ pedido: "b", kommo: "a" }, ["a", "b"])?.por === "pedido" && deOndeCuida({ ficha: "gm" }, ["a"]) === null);
  const frase = textoDeQuemCuida("Kevyn", "pedido");
  confere("a frase de quem cuida explica e não parece que chamou hoje", /Kevyn vendeu o último pedido/.test(frase) && /Não quer dizer que chamou hoje/.test(frase) && !/[—–]/.test(frase), frase);

  const so = montarListaDoDia({
    hoje: HOJE, eu: "Ana", vendedores: [{ id: "a", nome: "Ana" }],
    candidatos: Array.from({ length: 12 }, (_, k) => escada(`55119000001${String(k).padStart(2, "0")}`)).concat([prata("5511900000300")]),
    fora: [], contatosDeHoje: [], porDia: 8,
  });
  confere(`no máximo ${TETO_POR_FONTE} da mesma base por vendedor, e a base cheia não deixa a lista curta`,
    so.pendentes.length === 8 && so.pendentes.filter((i) => i.fonte === "prata_para_ouro").length === 1);

  const todos = [op("5511900000001", "aniversario_cliente", 0), op("5511900000001", "um_ano_da_compra", 2), escada("5511900000003"), contato("5511900000002"), kommo("5511900000005"), prata("5511900000004")];
  const t = todos.map((c) => textos(c, HOJE, "Ana"));
  confere("nenhum texto tem travessão", t.every((x) => !/[—–]/.test(x.frase + x.motivo + x.oferecer + x.titulo)));
  confere("a frase se apresenta com o nome de quem manda", t.every((x) => /Aqui é Ana da JK Alianças\./.test(x.frase)));
  // Cartão 121: a frase sai com o nome de quem abriu a tela (é quem vai mandar), seja qual for o vendedor que já cuida do cliente.
  const lista121 = montarListaDoDia({
    hoje: HOJE, eu: "Kevyn", euId: "k", vendedores: [{ id: "t", nome: "Thiago Souza" }, { id: "k", nome: "Kevyn" }],
    candidatos: [escada("5511900000401", "t")], fora: [], contatosDeHoje: [],
  });
  confere("a frase sai com o nome de quem abriu a tela, mesmo em cliente que outro vendedor já atendeu",
    /Aqui é Kevyn da JK Alianças\./.test(lista121.pendentes[0]?.frase ?? "") && lista121.pendentes[0]?.cuida === "t");
  const namoro = (emDias: number, ocorrencia: string): Candidato => ({ ...op("5511900000500", "aniversario_cliente", emDias), tipo: "aniversario_namoro", ocorrencia } as Candidato);
  const passou = textos(namoro(-7, "2026-11-22"), HOJE, "Thiago").frase;
  confere("data que já passou fala no passado, com o dia", /foi dia 22\/11/.test(passou) && /mesmo que atrasado/.test(passou) && !/chegando/.test(passou), passou);
  confere("data de hoje diz hoje", /Hoje é a data de vocês/.test(textos(namoro(0, "2026-11-29"), HOJE, "Thiago").frase));
  confere("data que vem continua no futuro", /está chegando/.test(textos(namoro(5, "2026-12-04"), HOJE, "Thiago").frase));
  const casou = textos(op("5511900000501", "casamento_chegando", -3), HOJE, "Thiago").frase;
  confere("casamento que já foi dá os parabéns, sem dizer que está chegando", /Parabéns pelo casamento/.test(casou) && !/chegando/.test(casou), casou);
  confere("aniversário do cliente que passou deseja feliz aniversário atrasado", /mesmo que atrasado/.test(textos(op("5511900000502", "aniversario_cliente", -2), HOJE, "Thiago").frase));
  const todasAsDatas = (["aniversario_par", "aniversario_namoro", "aniversario_casamento", "casamento_chegando", "aniversario_cliente"] as const)
    .flatMap((tipo) => [-5, 0, 5].map((d) => textos({ ...op("5511900000503", "aniversario_cliente", d), tipo } as Candidato, HOJE, "Thiago").frase));
  confere("nenhuma frase de data tem travessão nem fica vazia", todasAsDatas.every((f) => f.length > 40 && !/[—–]/.test(f)));
  confere("a escada diz os aros e quanto tempo faz", /há 6 meses/.test(t[2].motivo) && /Aros 17 e 20/.test(t[2].motivo) && /maio de 2026/.test(t[2].frase));
  confere("o contato diz de onde veio, quando e a campanha pelo nome", /pop-up da loja há 2 dias/.test(t[3].motivo) && /campanha Black Friday/.test(t[3].motivo) && /na Black Friday, procurando alianças de casamento/.test(t[3].frase), t[3].frase);
  confere("a Kommo diz o mês e o assunto", /outubro de 2026 sobre alianças de namoro/.test(t[4].motivo) && /Oi! Aqui é/.test(t[4].frase));
  confere("prata para ouro não promete condição", /combine a condição/.test(t[5].oferecer) && !/desconto|grátis|gratis/i.test(t[5].frase));
  confere("o link do WhatsApp leva a frase e recusa número torto",
    linkDoWhatsapp("5511999990000", "Oi, Ana!")?.endsWith("?text=Oi%2C%20Ana!") === true && linkDoWhatsapp("11999990000", "x") === null);
  confere("as premissas que vão ao banco existem", ESPERA.falei > ESPERA.sem_resposta && JANELAS_DA_LISTA.escada_de < JANELAS_DA_LISTA.escada_ate && POR_DIA > 0);
}

console.log("\nPlacar da lista do dia (cartão 107)");
{
  const p = lerPlacar({ por_vendedor: [
    { vendedor_id: "a", vendedor: "Ana", contatos: 10, clientes: 9, falei: 4, sem_resposta: 5, vendeu: 1, sairam: 0, compras: 2, compras_valor: "599.4", compras_marcadas: 1, compras_sem_vendedor: 1 },
    { vendedor: "sem id" },
  ] });
  confere("lê o placar e descarta a linha sem id", p !== null && p.length === 1 && p[0].comprasValor === 599.4 && p[0].semResposta === 5);
  confere("conversa é falei mais vendeu sobre os contatos", p !== null && taxaDeConversa(p[0]) === 0.5 && taxaDeConversa({ contatos: 0, falei: 0, vendeu: 0 }) === null);
  confere("placar estranho é nulo", lerPlacar(null) === null && lerPlacar({}) === null);
  confere("o prazo da sugestão é o do banco (30 dias)", PRAZO_DA_ATRIBUICAO === 30);
}

console.log("\nCadência do contato sem compra (cartão 108)");
{
  const HOJE = "2026-11-29";
  const contato = (toque: number, olhou: { nome: string; visitas: number }[] = []): Candidato => ({
    fonte: "contato_sem_compra", chave: `551190000000${toque}`, ref: "l00000000-0000-4000-8000-000000000001", cliente: "Carla Souza", telefone: `551190000000${toque}`,
    donos: {}, criadoEm: "2026-11-20T12:00:00Z", momento: "casamento", origem: "bio", campanha: "esq", toque, olhou,
  });
  const t1 = textos(contato(1, [{ nome: "Par de Alianças de Prata Eternal Love + Anel Solitário - 3mm", visitas: 2 }]), HOJE, "Ana");
  const t2 = textos(contato(2, [{ nome: "Par de Alianças de Prata Eternal Love + Anel Solitário - 3mm", visitas: 2 }]), HOJE, "Ana");
  const t3 = textos(contato(3), HOJE, "Ana");
  confere("cada toque diz qual é", t1.titulo.endsWith("toque 1 de 3") && t2.titulo.endsWith("toque 2 de 3") && t3.titulo.endsWith("toque 3 de 3"));
  confere("o que a pessoa olhou entra no motivo e na frase", /Olhou Par de Alianças de Prata Eternal Love \(2 vezes\)/.test(t1.motivo) && /olhou Par de Alianças de Prata Eternal Love/.test(t1.frase), t1.motivo);
  confere("a campanha sai pelo nome", /campanha Esquenta/.test(t1.motivo) && /na Esquenta, procurando alianças de casamento/.test(t1.frase), t1.frase);
  confere("o segundo toque retoma, com a peça olhada", /já encontrou as alianças de casamento/.test(t2.frase) && /mais detalhes de Par de Alianças de Prata Eternal Love/.test(t2.frase), t2.frase);
  confere("o terceiro toque oferece parar", /não te chamo mais/.test(t3.frase));
  confere("os toques sem travessão", ![t1, t2, t3].some((x) => /[—–]/.test(x.frase + x.motivo + x.titulo)));
  confere("o primeiro toque vem antes do segundo, o segundo antes do terceiro", pesoDe(contato(1), HOJE) > pesoDe(contato(2), HOJE) && pesoDe(contato(2), HOJE) > pesoDe(contato(3), HOJE) && PESO_DO_TOQUE[3] > 60);
  const vend = [{ id: "a", nome: "Ana" }];
  const l = montarListaDoDia({ hoje: HOJE, eu: "Ana", vendedores: vend, candidatos: [contato(2), contato(3)], fora: [contato(2).chave, contato(3).chave], bloqueados: [contato(3).chave], contatosDeHoje: [] });
  confere("a cadência não para na espera geral, só no não quer contato", l.pendentes.length === 1 && l.pendentes[0].chave === contato(2).chave);
  confere("os toques estão nas janelas que vão ao banco", JANELAS_DA_LISTA.contato_de === 1 && JANELAS_DA_LISTA.toque_2 === 7 && JANELAS_DA_LISTA.toque_3 === 21);
}

if (falhas > 0) {
  console.error(`\n${falhas} ${falhas === 1 ? "conferência falhou" : "conferências falharam"}.`);
  process.exit(1);
}
console.log("\nTudo certo.");
