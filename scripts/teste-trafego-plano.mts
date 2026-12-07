/**
 * Confere o plano de criativos do tráfego (cartão 86): a montagem, a
 * diversidade, os ângulos travados, os textos e o menu. Roda sem banco:
 *   node --experimental-strip-types scripts/teste-trafego-plano.mts
 */
import {
  caminhoValido, conferirArquivo as conferirArquivoDoCriativo, conferirArquivosDaFicha, conferirDecisao, conferirFicha, contar as contarCriativos,
  duracaoLegivel, nomeParaBaixar, ordenar as ordenarCriativos,
} from "../src/lib/trafego/criativos.ts";
import { existsSync, readFileSync } from "node:fs";
import {
  ANGULOS, FORMATOS, casaComOCodigo, estruturaSugerida, exigenciasQueFaltam, medirDiversidade, montarPlano, nomeCurto,
  papelSugerido, pautaDeGravacao, cenarioDoFormato, referenciasParecidas, proximoEstadoDaPeca, type Configuracao, type ProdutoDoPlano,
} from "../src/lib/trafego/plano.ts";
import { SETORES } from "../src/lib/painel/setores.ts";

let falhas = 0;
function confere(nome: string, ok: boolean, detalhe = "") {
  if (ok) console.log(`  ok  ${nome}`);
  else {
    falhas++;
    console.log(`  FALHOU  ${nome}${detalhe ? `: ${detalhe}` : ""}`);
  }
}

const produtos: ProdutoDoPlano[] = [
  { trayId: "217", nome: "Eternal Love", preco: 449.9, vendidos: 49, imagem: null, papel: "ancora" },
  { trayId: "1823", nome: "Maldivas", preco: 499.9, vendidos: 29, imagem: null, papel: "ancora" },
  { trayId: "1333", nome: "Elegance", preco: 349.9, vendidos: 100, imagem: null, papel: "entrada" },
  { trayId: "1645", nome: "Grace", preco: 399.9, vendidos: 23, imagem: null, papel: "teste" },
];
const base: Configuracao = { mes: "2026-12", quantidade: 20, rosto: "Raquel", dataDeCorte: "", parcelas: 0, freteGratis: 0, produtos, semFormatos: [] };

console.log("Catálogo de formatos e ângulos");
confere("siglas de formato únicas", new Set(FORMATOS.map((f) => f.sigla)).size === FORMATOS.length);
confere("siglas de ângulo únicas", new Set(ANGULOS.map((a) => a.sigla)).size === ANGULOS.length);
confere("todo ângulo cita formatos que existem", ANGULOS.every((a) => a.formatos.every((f) => FORMATOS.some((x) => x.id === f))));
const textos = [...FORMATOS.flatMap((f) => [f.nome, f.porQue, f.naConta ?? "", ...f.roteiro]), ...ANGULOS.flatMap((a) => [a.nome, a.texto, ...a.ganchos])].join("\n");
confere("nenhum travessão nos textos", !/[—–]/.test(textos));
confere("nada de falar mal de concorrente", !/\bfals[oa]\b|outras lojas|concorr/i.test(textos));

console.log("Montagem");
const plano = montarPlano(base);
confere("sai com o número pedido", plano.length === 20, String(plano.length));
confere("códigos únicos", new Set(plano.map((p) => p.codigo)).size === plano.length);
confere("código começa com o mês", plano.every((p) => p.codigo.startsWith("DEZ")));
confere("não repete formato e ângulo", new Set(plano.map((p) => `${p.formato}|${p.angulo}`)).size === plano.length);
confere("determinístico", JSON.stringify(montarPlano(base)) === JSON.stringify(plano));
confere("sem placeholder sobrando", plano.every((p) => !/\{\w+\}/.test(p.gancho + p.texto + p.roteiro.join(" "))));
confere("semana 1 com 8 peças", plano.filter((p) => p.semana === 1).length === 8);
confere("sem data de corte, nada de Natal com prazo", !plano.some((p) => p.angulo === "natal_prazo"));
confere("sem parcelas, nada de parcelamento", !plano.some((p) => p.angulo === "parcelamento"));
const comCorte = montarPlano({ ...base, dataDeCorte: "18/12", parcelas: 10, quantidade: 30 });
confere("com data de corte entra o Natal", comCorte.some((p) => p.angulo === "natal_prazo" && p.gancho.includes("18/12")));
confere("com parcelas entra o parcelamento", comCorte.some((p) => p.angulo === "parcelamento" && p.gancho.includes("10x")));
confere("remarketing leva o par de entrada", plano.filter((p) => p.ondeRoda === "remarketing").every((p) => p.produtoTrayId === "1333"));
confere("o mais escolhido é o que mais vendeu", plano.concat(comCorte).filter((p) => p.angulo === "mais_escolhido").every((p) => p.produtoTrayId === "1333"));
confere("o rosto entra no roteiro", plano.some((p) => p.roteiro.join(" ").includes("Raquel")));
confere("tirar um formato tira do plano", !montarPlano({ ...base, semFormatos: ["meme"] }).some((p) => p.formato === "meme"));
confere("pede 3, sai 3", montarPlano({ ...base, quantidade: 3 }).length === 3);
confere("sem produto não quebra", montarPlano({ ...base, produtos: [] }).every((p) => p.produtoTrayId === null && p.texto.includes("o par")));

console.log("Diversidade");
const d = medirDiversidade(plano);
confere("o plano de 20 passa de 80", d.nota >= 80, `${d.nota}: ${d.itens.filter((i) => !i.ok).map((i) => i.texto).join("; ")}`);
const iguais = Array.from({ length: 10 }, () => ({ formato: "estatico_oferta" as const, angulo: "brinde" as const, persona: "casal" as const, produtoTrayId: "1" }));
const dIguais = medirDiversidade(iguais);
confere("dez estáticos iguais ficam abaixo de 30", dIguais.nota < 30, String(dIguais.nota));
confere("pesos somam 100", d.itens.reduce((s, i) => s + i.peso, 0) === 100);

console.log("Outras regras");
confere("nome curto do Eternal Love", nomeCurto("Par de Alianças de Namoro Eternal Love em Prata 950 3mm + Anel Solitário Diamond") === "Eternal Love");
confere("nome curto sem nome próprio", nomeCurto("Par de Alianças de Namoro em Prata 950 2mm + Anel Solitário") === "Par de prata 950 2 mm");
confere("par barato é entrada", papelSugerido(249.9, 0) === "entrada");
confere("mais vendido acima de 300 é âncora", papelSugerido(449.9, 1) === "ancora");
confere("data de corte vazia trava o Natal", exigenciasQueFaltam(ANGULOS.find((a) => a.id === "natal_prazo")!, { dataDeCorte: " ", parcelas: 0, freteGratis: 0 }).length === 1);
const est = estruturaSugerida(665, "2026-12");
confere("estrutura usa até a verba do dia", est.reduce((s, c) => s + c.porDia, 0) <= 666, String(est.reduce((s, c) => s + c.porDia, 0)));
confere("nome de campanha sem agência", est.every((c) => !/conversity/i.test(c.nome)));
confere("estático pula a gravação", proximoEstadoDaPeca("a_fazer", "estatico_oferta") === "editado");
confere("vídeo passa pela gravação", proximoEstadoDaPeca("a_fazer", "pessoa_falando") === "gravado");
confere("no ar não anda sozinho", proximoEstadoDaPeca("no_ar", "pessoa_falando") === null);
confere("código casa no começo do nome", casaComOCodigo("dez03-cxp-tam | raquel v2", "DEZ03-CXP-TAM") && !casaComOCodigo("v2 DEZ03-CXP-TAM", "DEZ03-CXP-TAM"));
confere("pauta só com vídeo a fazer", pautaDeGravacao(plano).every((g) => g.pecas.every((p) => FORMATOS.find((f) => f.id === p.formato)?.tipo === "video")));

console.log("Cenários e referências");
confere("todo formato tem a imagem de exemplo", FORMATOS.every((f) => existsSync(new URL(`../public${cenarioDoFormato(f.id).src}`, import.meta.url))));
const refs = [{ formato: "meme", angulo: "desejo" }, { formato: "estatico_oferta", angulo: "brinde" }, { formato: "meme", angulo: "tamanho" }, { formato: "carrossel_educativo", angulo: "prata_950" }];
const par = referenciasParecidas(refs, "meme", "desejo");
confere("referência de mesmo formato e ângulo vem primeiro", par[0] === refs[0] && par.length === 2);

console.log("Menu e tela");
confere("a tela está no setor Tráfego", SETORES.some((s) => s.id === "trafego" && s.itens.some((i) => i.href === "/admin/trafego/plano" && i.area === "trafego")));
const pagina = readFileSync(new URL("../src/app/admin/(painel)/trafego/plano/page.tsx", import.meta.url), "utf8");
confere("a página pede a área trafego", pagina.includes('requireArea("trafego")'));

console.log("Criativos para aprovar");
{
  const base = { titulo: "Loja física como prova", tipo: "video", objetivo: "vendas", estilo: "produzido", motivo: "Quem tem receio de comprar online vê a loja." };
  const ok = conferirFicha(base);
  confere("ficha completa passa", ok.ok);
  confere("sem motivo não passa", !conferirFicha({ ...base, motivo: " " }).ok);
  confere("sem estilo não passa", !conferirFicha({ ...base, estilo: "outro" }).ok);
  confere("link sem https não passa", !conferirFicha({ ...base, link: "http://jk.com" }).ok);
  const comTravessao = conferirFicha({ ...base, titulo: "Loja — prova" });
  confere("travessão vira vírgula", comTravessao.ok && comTravessao.ficha.titulo === "Loja, prova");
  confere("arquivo acima de 50 MB é recusado", conferirArquivoDoCriativo({ mime: "video/mp4", tamanho: 60 * 1024 * 1024, proporcao: "9x16" }) !== null);
  confere("arquivo de tipo estranho é recusado", conferirArquivoDoCriativo({ mime: "application/pdf", tamanho: 100, proporcao: "9x16" }) !== null);
  confere("vídeo em dois formatos passa", conferirArquivosDaFicha("video", [{ mime: "video/mp4", proporcao: "9x16" }, { mime: "video/mp4", proporcao: "4x5" }]) === null);
  confere("vídeo com dois 9:16 não passa", conferirArquivosDaFicha("video", [{ mime: "video/mp4", proporcao: "9x16" }, { mime: "video/mp4", proporcao: "9x16" }]) !== null);
  confere("vídeo com imagem não passa", conferirArquivosDaFicha("video", [{ mime: "image/png", proporcao: "9x16" }]) !== null);
  confere("carrossel de uma imagem não passa", conferirArquivosDaFicha("carrossel", [{ mime: "image/png", proporcao: "4x5" }]) !== null);
  confere("carrossel repete a proporção", conferirArquivosDaFicha("carrossel", [{ mime: "image/png", proporcao: "4x5" }, { mime: "image/png", proporcao: "4x5" }]) === null);
  const id = "3f0c1f9e-2b8a-4c55-9d2e-0a1b2c3d4e5f";
  confere("caminho na pasta da peça vale", caminhoValido(id, `${id}/9x16.mp4`));
  confere("caminho de outra pasta não vale", !caminhoValido(id, `0f0c1f9e-2b8a-4c55-9d2e-0a1b2c3d4e5f/9x16.mp4`));
  confere("caminho com subida de pasta não vale", !caminhoValido(id, `${id}/../x.mp4`));
  confere("recusa sem o que melhorar não passa", !conferirDecisao({ estado: "recusado", motivo: "legenda cobre a mão", melhorar: "" }).ok);
  confere("recusa completa passa", conferirDecisao({ estado: "recusado", motivo: "legenda cobre a mão", melhorar: "subir a legenda" }).ok);
  confere("aprovação sem nota passa", conferirDecisao({ estado: "aprovado" }).ok);
  confere("decisão desconhecida não passa", !conferirDecisao({ estado: "no_ar" }).ok);
  const fila = ordenarCriativos([
    { estado: "para_aprovar" as const, criadoEm: "2026-12-03T10:00:00Z", decididoEm: null },
    { estado: "para_aprovar" as const, criadoEm: "2026-12-01T10:00:00Z", decididoEm: null },
  ]);
  confere("para aprovar: o mais antigo primeiro", fila[0].criadoEm.startsWith("2026-12-01"));
  const decididos = ordenarCriativos([
    { estado: "aprovado" as const, criadoEm: "2026-12-01T10:00:00Z", decididoEm: "2026-12-02T10:00:00Z" },
    { estado: "aprovado" as const, criadoEm: "2026-12-01T09:00:00Z", decididoEm: "2026-12-03T10:00:00Z" },
  ]);
  confere("aprovados: a decisão mais recente primeiro", decididos[0].decididoEm!.startsWith("2026-12-03"));
  confere("contagem por estado", contarCriativos([{ estado: "aprovado" }, { estado: "aprovado" }, { estado: "recusado" }]).aprovado === 2);
  confere("duração legível", duracaoLegivel(28.4) === "28 s" && duracaoLegivel(65) === "1 min 05 s");
  confere("nome para baixar sem acento", nomeParaBaixar("Segurança: loja física", { proporcao: "4x5", mime: "video/mp4", ordem: 1 }) === "jk-seguranca-loja-fisica-4x5.mp4");
  confere("a tela está no setor Tráfego", SETORES.some((s) => s.id === "trafego" && s.itens.some((i) => i.href === "/admin/trafego/criativos" && i.area === "trafego")));
  const paginaCriativos = readFileSync(new URL("../src/app/admin/(painel)/trafego/criativos/page.tsx", import.meta.url), "utf8");
  confere("a página pede a área trafego", paginaCriativos.includes('requireArea("trafego")'));
  const acoesCriativos = readFileSync(new URL("../src/app/admin/(painel)/trafego/criativos/actions.ts", import.meta.url), "utf8");
  confere("aprovar e recusar pedem a diretoria", /export async function decidir[\s\S]*?ehAdmin\(perfil\.role\)/.test(acoesCriativos));
}

if (falhas) {
  console.log(`\n${falhas} falha(s).`);
  process.exit(1);
}
console.log("\nTudo certo.");
