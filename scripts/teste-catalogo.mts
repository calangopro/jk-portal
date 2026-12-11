/**
 * Arquivo do catálogo do Meta e do Google: teste das contas puras e conferência
 * com o arquivo da Tray.
 *
 *   npm run verificar:catalogo                       testes e conferência com o da Tray
 *   npm run verificar:catalogo -- --sem-internet     só os testes (é o que o build roda)
 *   npm run verificar:catalogo -- --painel=URL       compara com outro endereço do painel
 *                                                    (prévia da Vercel ou http://localhost:3001/guias/...)
 *   npm run verificar:catalogo -- --tray=URL         outro arquivo da Tray (o do Google, por exemplo)
 *   npm run verificar:catalogo -- --destino=google   confere o arquivo do Google do painel
 *
 * A conferência baixa os dois arquivos, compara item a item (códigos que
 * faltam ou sobram, preço, promoção, disponibilidade, link, fotos, descrição e
 * o resto dos campos) e, com o `.env.local` presente, explica pelo banco cada
 * diferença crítica (código, preço, promoção, disponibilidade, link ou foto
 * principal). Diferença com causa conhecida não segura a troca: produto sem
 * foto (o Meta recusa) e produto que mudou no espelho depois que a Tray gerou
 * o arquivo dela. Sai com 1 quando sobra diferença crítica sem causa conhecida
 * (marcada com OLHAR), e com 2 quando não conseguiu baixar um dos arquivos.
 * Passo a passo em `docs/catalogo-pelo-painel.md`.
 *
 * Os produtos e textos dos testes são INVENTADOS, só com a forma do que a Tray
 * entrega. Nada de produto de verdade mora neste arquivo.
 */
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import {
  CATEGORIAS_QUE_ENTRAM_SOZINHAS, LIMITE_DE_FOTOS_EXTRAS, MOTIVO_EM_PALAVRAS, PARCEIRO, RAMOS_QUE_ENTRAM, SEPARADOR_DO_TIPO,
  caminhoDaCategoria, categoriaEntra, categoriasDaArvore, cortar, descricaoEmTexto, detalheDaApi, porQueADescricaoDifere,
  itemDoArquivo, linkComParceiro, montarItens, motivoDeFora, quemLer, xmlDoArquivo,
  CATEGORIA_DO_GOOGLE, MAIS_VENDIDOS, categoriaDoGoogle, faixaDaMargem, materialDoArquivo, situacaoDeVenda,
  type Categoria, type DetalheDaLoja, type ProdutoDoArquivo,
} from "../src/lib/catalogo/arquivo.ts";
import { NOME_DA_TAREFA, ORDEM_DAS_TAREFAS, ordemDaQualidade, tarefasDoProduto } from "../src/lib/catalogo/qualidade.ts";
import { CAMPOS_CONFERIDOS, CAMPOS_CRITICOS, codificacaoDoXml, compararArquivos, lerArquivo, ondeDifere } from "../src/lib/catalogo/conferencia.ts";
import { precoVigente } from "../src/lib/tray/preco.ts";
import { BASES_DE_FOTO, baseDeUso, tiposParaRefazer } from "../src/lib/catalogo/estados.ts";

let falhas = 0;
function confere(nome: string, ok: boolean, detalhe = "") {
  if (ok) console.log(`  ok  ${nome}`);
  else {
    falhas++;
    console.error(`  ERRO ${nome}${detalhe ? `\n       ${detalhe}` : ""}`);
  }
}

// ---------------------------------------------------------------------------
// Árvore inventada, com a forma de web_api/categories/tree e os ids da regra.
const ARVORE_CRUA = {
  Category: [
    { Category: { id: "7", name: "Alianças de Namoro", children: [{ Category: { id: "53", name: "Alianças de Prata", children: [{ Category: { id: "231", name: "Aliança Unitária", children: [] } }] } }] } },
    { Category: { id: "23", name: "Alianças de Casamento", children: [{ Category: { id: "113", name: "Alianças Prata Banhadas a Ouro", children: [] } }] } },
    {
      Category: {
        id: "11", name: "Joias",
        children: [
          { Category: { id: "127", name: "Joias de Ouro 18k", children: [] } },
          { Category: { id: "121", name: "Joias de Prata", children: [{ Category: { id: "17", name: "Brincos", children: [] } }] } },
          { Category: { id: "35", name: "Caixinha de Joia", children: [] } },
        ],
      },
    },
    { Category: { id: "175", name: "Semijoia", children: [{ Category: { id: "177", name: "Colares", children: [] } }] } },
    {
      Category: {
        id: "233", name: "Anéis",
        children: [
          { Category: { id: "77", name: "Anéis de Noivado", children: [{ Category: { id: "229", name: "Anéis Semijoias", children: [] } }, { Category: { id: "83", name: "Anéis de Ouro 18k", children: [] } }] } },
          { Category: { id: "143", name: "Anéis de Formatura", children: [{ Category: { id: "145", name: "Anel de Ouro 18k", children: [] } }] } },
        ],
      },
    },
    { Category: { id: "237", name: "Aniversário", children: [] } },
    { Category: { id: "", name: "sem id" } },
  ],
};
const ARVORE = categoriasDaArvore(ARVORE_CRUA);
const MAPA = new Map(ARVORE.map((c) => [c.id, c]));
const caminho = (id: string) => caminhoDaCategoria(id, MAPA) as Categoria[];
const entra = (id: string) => categoriaEntra(caminho(id));

console.log("\nÁrvore e regra de quem entra");
{
  confere("a árvore achatada guarda o pai de cada categoria", MAPA.get("231")?.pai === "53" && MAPA.get("53")?.pai === "7" && MAPA.get("7")?.pai === null);
  confere("categoria sem id é ignorada", !ARVORE.some((c) => c.nome === "sem id"));
  confere("caminho vai da raiz até a categoria", caminho("145").map((c) => c.id).join(">") === "233>143>145");
  confere("categoria fora da árvore não tem caminho", caminhoDaCategoria("999", MAPA) === null && caminhoDaCategoria(null, MAPA) === null);
  const ciclo = new Map<string, Categoria>([["1", { id: "1", nome: "a", pai: "2" }], ["2", { id: "2", nome: "b", pai: "1" }]]);
  confere("árvore com ciclo não trava", caminhoDaCategoria("1", ciclo) === null);
  confere("ramos que entram: namoro, casamento e anéis", RAMOS_QUE_ENTRAM.join() === "7,23,233");
  confere("alianças de namoro e as de baixo entram", entra("7") && entra("53") && entra("231"));
  confere("alianças de casamento e as de baixo entram", entra("23") && entra("113"));
  confere("anéis entram, inclusive formatura e noivado", entra("233") && entra("145") && entra("83"));
  confere("anéis semijoias ficam fora", !entra("229"));
  confere("joias, joias de prata e de ouro 18k entram sozinhas", CATEGORIAS_QUE_ENTRAM_SOZINHAS.every((id) => entra(id)));
  confere("brincos (filha de joias de prata) ficam fora", !entra("17"));
  confere("caixinha de joia fica fora", !entra("35"));
  confere("semijoia e as de baixo ficam fora", !entra("175") && !entra("177"));
  confere("categoria de campanha fica fora", !entra("237"));
  confere("caminho vazio não entra", !categoriaEntra([]));
}

// ---------------------------------------------------------------------------
const PRODUTO_DA_API = {
  id: "9001",
  name: "Aliança de Exemplo",
  description: "<p>Primeira linha&nbsp;com acento: alian&ccedil;a &#128142;</p>\n\n<p>&nbsp;</p>\n\n<ul>\n\t<li>Item um;</li>\n\t<li>Item dois &amp; tr&ecirc;s</li>\n</ul>",
  reference: "REF 10",
  model: "Clássico",
  ean: "7890000000001",
  weight: "3",
  length: "27",
  width: "18",
  height: "10",
  stock: "12",
  modified: "2026-11-10 10:00:00",
  ProductImage: [
    { http: "http://img.exemplo.test/9001_1.jpg", https: "https://img.exemplo.test/9001_1.jpg" },
    { https: "https://img.exemplo.test/9001_3.jpg" },
    { http: "http://img.exemplo.test/9001_2.jpg" },
  ],
};

console.log("\nDetalhes vindos da API");
const detalhe = detalheDaApi(PRODUTO_DA_API);
{
  confere("fotos na ordem da loja, preferindo https", detalhe.imagens.join() === "https://img.exemplo.test/9001_1.jpg,https://img.exemplo.test/9001_3.jpg,http://img.exemplo.test/9001_2.jpg");
  confere("referência, modelo e GTIN", detalhe.referencia === "REF 10" && detalhe.modelo === "Clássico" && detalhe.ean === "7890000000001");
  confere("peso, medidas e estoque viram número", detalhe.peso === 3 && detalhe.comprimento === 27 && detalhe.largura === 18 && detalhe.altura === 10 && detalhe.estoque === 12);
  const vazio = detalheDaApi({ id: "1", reference: "", model: "  ", ean: "", weight: "", ProductImage: null });
  confere("campo vazio vira nulo, e sem foto vira lista vazia", vazio.referencia === null && vazio.modelo === null && vazio.ean === null && vazio.peso === null && vazio.imagens.length === 0);
}

console.log("\nDescrição");
{
  const texto = descricaoEmTexto(PRODUTO_DA_API.description);
  confere(
    "sem marcação, entidade trocada, quebra de linha vira espaço e tabulação some",
    texto === "Primeira linha\u00a0com acento: aliança 💎  \u00a0   Item um; Item dois & três",
    JSON.stringify(texto),
  );
  confere("descrição vazia vira texto vazio", descricaoEmTexto(null) === "" && descricaoEmTexto("<p></p>") === "");
  confere("pontas aparadas como o trim do PHP: sai o espaço, fica o inseparável", descricaoEmTexto("\n<p>\u00a0a</p>\n ") === "\u00a0a");
  confere("travessão e meia-risca viram hífen, como a Tray faz", descricaoEmTexto("a &ndash; b &mdash; c \u2013 d") === "a - b - c - d");
  confere("entidade que a Tray deixa como texto vira caractere aqui", descricaoEmTexto("&ldquo;oi&rdquo; &bull; x") === "\u201coi\u201d \u2022 x");
  confere("comentário e script saem", descricaoEmTexto("a<!-- x -->b<script>alert(1)</script>c") === "abc");
  confere("entidade desconhecida fica como está", descricaoEmTexto("a &naoexiste; b") === "a &naoexiste; b");
  confere("cortar não parte emoji", cortar("ab💎cd", 3) === "ab💎" && cortar("abc", 5) === "abc");
}

// ---------------------------------------------------------------------------
const HOJE = "2026-11-17";
function produto(a: Partial<ProdutoDoArquivo> = {}): ProdutoDoArquivo {
  return {
    trayId: "9001",
    nome: "Aliança de Exemplo\u00a0",
    url: "https://loja.exemplo.test/aliancas/alianca-de-exemplo",
    ativo: true,
    disponivel: true,
    categoriaId: "145",
    marca: "JK ALIANÇAS",
    imagemPrincipal: "https://img.exemplo.test/9001_1.jpg",
    descricaoCurta: "Descrição curta de exemplo.",
    preco: { atual: 499.9, anterior: null },
    promocao: { inicio: null, fim: null },
    detalhe,
    ...a,
  };
}
const campos = (p: ProdutoDoArquivo, destino: "meta" | "google" = "meta") => itemDoArquivo(p, caminho(p.categoriaId as string), destino, HOJE).campos;
const valor = (cs: [string, string][], nome: string) => cs.filter(([n]) => n === nome).map(([, v]) => v);

console.log("\nSó no arquivo do Google (cartão 111)");
{
  confere("faixa 1 da margem ideal para cima", faixaDaMargem(0.3, 0.15, 0.25) === "faixa 1" && faixaDaMargem(0.25, 0.15, 0.25) === "faixa 1");
  confere("faixa 2 entre a mínima e a ideal", faixaDaMargem(0.2, 0.15, 0.25) === "faixa 2" && faixaDaMargem(0.15, 0.15, 0.25) === "faixa 2");
  confere("faixa 3 abaixo da mínima", faixaDaMargem(0.1, 0.15, 0.25) === "faixa 3" && faixaDaMargem(-0.2, 0.15, 0.25) === "faixa 3");
  confere("sem custo quando a margem não existe", faixaDaMargem(null, 0.15, 0.25) === "sem custo");
  confere("sem ideal, a mínima é o alvo", faixaDaMargem(0.16, 0.15, null) === "faixa 1");

  const sv = (v90: number, desde: number, pos: number | null, dias: number | null) => situacaoDeVenda({ vendidos90: v90, vendidosDesde2025: desde, posicao90: pos, diasNoPainel: dias });
  confere(`os ${MAIS_VENDIDOS} primeiros em 90 dias são mais vendidos`, sv(10, 40, 1, 100) === "mais vendido" && sv(3, 3, MAIS_VENDIDOS, 100) === "mais vendido" && sv(3, 3, MAIS_VENDIDOS + 1, 100) === "vende");
  confere("vendeu antes e não em 90 dias: parado", sv(0, 5, null, 300) === "parado");
  confere("nunca vendeu e o painel conhece há 60 dias: nunca vendeu", sv(0, 0, null, 60) === "nunca vendeu");
  confere("nunca vendeu e chegou há pouco: novo, não sai do Shopping", sv(0, 0, null, 10) === "novo" && sv(0, 0, null, null) === "novo");

  const cat = (nome: string, ...caminho: string[]) => categoriaDoGoogle(nome, caminho.map((n, i) => ({ id: String(i + 1), nome: n, pai: i ? String(i) : null })));
  confere("aliança com solitário é anel", cat("Par de Alianças de Namoro em Prata 950 3mm + Anel Solitário Brinde", "Alianças de Namoro") === CATEGORIA_DO_GOOGLE.aneis);
  confere("vale a palavra que vem antes: colar com pingente é colar", cat("Colar com Pingente de Coração", "Semijoia") === CATEGORIA_DO_GOOGLE.colares);
  confere("pingente com corrente é pingente", cat("Pingente Coração com Corrente", "Semijoia") === CATEGORIA_DO_GOOGLE.pingentes);
  confere("conjunto vence o que vem dentro", cat("Conjunto Colar e Brinco Banhado", "Semijoia") === CATEGORIA_DO_GOOGLE.conjuntos);
  confere("caixinha de alianças é porta-joias, não anel", cat("Caixinha para Alianças", "Joias", "Caixinha de Joia") === CATEGORIA_DO_GOOGLE.porta_joias);
  confere("escapulário é colar e relicário é pingente", cat("Escapulário Semijoia Sagrado Coração", "Semijoia") === CATEGORIA_DO_GOOGLE.colares && cat("Relicário Semijoia Banhado a Ouro 18k", "Semijoia") === CATEGORIA_DO_GOOGLE.pingentes);
  confere("sem palavra no nome, pela árvore", cat("Modelo Lua", "Joias de Prata", "Tornozeleiras") === CATEGORIA_DO_GOOGLE.tornozeleiras);
  confere("sem nada, Joias", cat("Modelo Lua", "Semijoia") === CATEGORIA_DO_GOOGLE.joias);

  const extras = { faixa: "faixa 2" as const, venda: "nunca vendeu" as const, material: "prata 950", diasDePreparo: 2 };
  const g = campos(produto({ google: extras }), "google");
  confere("Google leva categoria, material, preparo e os três rótulos",
    valor(g, "google_product_category")[0] === "200" && valor(g, "material")[0] === "Prata 950" &&
    valor(g, "min_handling_time")[0] === "2" && valor(g, "max_handling_time")[0] === "2" &&
    valor(g, "custom_label_0")[0] === "faixa 2" && valor(g, "custom_label_1")[0] === "nunca vendeu" && valor(g, "custom_label_2")[0] === "prata 950");
  confere("nunca vendeu sai só dos anúncios do Shopping", valor(g, "excluded_destination").join() === "Shopping_ads");
  confere("o que vende continua nos anúncios", valor(campos(produto({ google: { ...extras, venda: "vende" } }), "google"), "excluded_destination").length === 0);
  const semExtras = campos(produto(), "google");
  confere("sem as leituras, o Google só ganha a categoria e ninguém sai dos anúncios",
    valor(semExtras, "google_product_category").length === 1 && valor(semExtras, "custom_label_1").length === 0 && valor(semExtras, "excluded_destination").length === 0);
  const meta = campos(produto({ google: extras }), "meta");
  confere("o arquivo do Meta continua sem nenhum campo novo", !meta.some(([n]) => /custom_label|google_product_category|material|handling|excluded/.test(n)));
  confere("peça com 925 no nome sai como prata 925, não 950 (cartão 138)",
    materialDoArquivo("Brinco Prata 925 - Modelo Lua", "prata 950") === "prata 925" &&
    materialDoArquivo("Gargantilha de Prata925 Coração", "prata 950") === "prata 925");
  confere("prata 950 sem 925 no nome continua 950", materialDoArquivo("Par de Alianças em Prata 950 3mm", "prata 950") === "prata 950");
  confere("925 só troca a prata 950: ouro, prata com ouro e sem material passam iguais",
    materialDoArquivo("Anel Ouro 18k Modelo 925", "ouro 18k") === "ouro 18k" &&
    materialDoArquivo("Aliança Prata com Ouro 925", "prata com ouro") === "prata com ouro" &&
    materialDoArquivo("Brinco 925 Banhado", null) === null);
  confere("número que só contém 925 não conta", materialDoArquivo("Pingente Prata Modelo 19250", "prata 950") === "prata 950");
  const g925 = campos(produto({ google: { ...extras, material: materialDoArquivo("Brinco Prata 925 - Modelo Lua", "prata 950") } }), "google");
  confere("no arquivo, a peça 925 leva Prata 925 no material e no rótulo",
    valor(g925, "material")[0] === "Prata 925" && valor(g925, "custom_label_2")[0] === "prata 925");
  confere("prazo fora do razoável não vai", valor(campos(produto({ google: { ...extras, diasDePreparo: 45 } }), "google"), "max_handling_time").length === 0);
}

console.log("\nAba Qualidade: as tarefas de cada peça (cartão 111)");
{
  const base = { estadoDaFoto: "na_loja" as const, situacao: "vende" as const, diasDePreparo: 2 };
  confere("peça em dia não tem tarefa", tarefasDoProduto(base).length === 0);
  const fora = tarefasDoProduto({ ...base, foraDoGoogle: "sem foto" });
  confere("fora do arquivo do Google vem primeiro, com o motivo", fora[0]?.chave === "fora_do_google" && fora[0].texto.includes("(sem foto)"));
  confere("fora do arquivo, a situação de venda não vira tarefa (é rótulo do Google)", !tarefasDoProduto({ ...base, situacao: "parado", foraDoGoogle: "sem foto" }).some((t) => t.chave === "parado" || t.chave === "nunca_vendeu"));
  const nunca = tarefasDoProduto({ ...base, situacao: "nunca vendeu" });
  confere("nunca vendeu diz que saiu dos anúncios do Shopping", nunca[0]?.chave === "nunca_vendeu" && nunca[0].texto.includes("fora dos anúncios do Shopping"));
  confere("parado pede rever preço e foto", tarefasDoProduto({ ...base, situacao: "parado" })[0]?.chave === "parado");
  confere("cada estado da foto que pede ação vira tarefa", ["falta", "refazer", "aguardando", "aprovada"].every((e) => tarefasDoProduto({ ...base, estadoDaFoto: e as "falta" }).some((t) => t.chave === "foto")) && !tarefasDoProduto({ ...base, estadoDaFoto: "dispensada" }).some((t) => t.chave === "foto"));
  confere("custo e margem só para quem vê custo", tarefasDoProduto({ ...base, margem: { semCusto: true, abaixoDaMinima: false } })[0]?.chave === "custo" && tarefasDoProduto({ ...base, margem: { semCusto: false, abaixoDaMinima: true } })[0]?.chave === "margem" && !tarefasDoProduto(base).some((t) => t.chave === "custo"));
  confere("sem prazo de produção vira tarefa", tarefasDoProduto({ ...base, diasDePreparo: null }).some((t) => t.chave === "preparo"));
  confere("toda tarefa tem nome no filtro e lugar na ordem", ORDEM_DAS_TAREFAS.every((k) => NOME_DA_TAREFA[k]) && ORDEM_DAS_TAREFAS[0] === "fora_do_google");
  const ord = [
    { vendidos: 0, nome: "B", situacao: "nunca vendeu" as const },
    { vendidos: 5, nome: "A", situacao: "vende" as const },
    { vendidos: 0, nome: "C", situacao: "parado" as const },
  ].sort(ordemDaQualidade).map((x) => x.nome).join("");
  confere("a ordem é a venda de 90 dias, e sem venda o parado vem antes do que nunca vendeu", ord === "ACB", ord);
  confere("nenhum travessão nos textos", ![...fora, ...nunca].some((t) => /[—–]/.test(t.texto)));
}

console.log("\nO item");
{
  const cs = campos(produto());
  const ordem = [...new Set(cs.map(([n]) => n))].join(",");
  confere(
    "campos na ordem do arquivo da Tray",
    ordem === "id,title,link,price,shipping_weight,description,brand,image_link,additional_image_link,product_type,availability,gtin,mpn,condition,shipping_size",
    ordem,
  );
  confere("o código é o tray_id", valor(cs, "id")[0] === "9001");
  confere("o nome vai como a loja escreveu, sem aparar", valor(cs, "title")[0] === "Aliança de Exemplo\u00a0");
  confere("link do Meta com parceiro=1516", valor(cs, "link")[0] === "https://loja.exemplo.test/aliancas/alianca-de-exemplo?parceiro=1516");
  confere("link do Google com parceiro=1517", valor(campos(produto(), "google"), "link")[0].endsWith("?parceiro=1517") && PARCEIRO.google === "1517");
  confere("link que já tem parâmetro ganha &", linkComParceiro("https://x.test/a?b=1", "meta") === "https://x.test/a?b=1&parceiro=1516");
  confere("preço com duas casas e BRL", valor(cs, "price")[0] === "499.90 BRL");
  confere("sem promoção, nada de sale_price", valor(cs, "sale_price").length === 0 && valor(cs, "sale_price_effective_date").length === 0);
  confere("peso em gramas e medidas em centímetros", valor(cs, "shipping_weight")[0] === "3 g" && valor(cs, "shipping_size")[0] === "27x18x10 cm");
  confere("mpn é código, referência e modelo colados", valor(cs, "mpn")[0] === "9001REF 10Clássico");
  confere("gtin quando a loja tem", valor(cs, "gtin")[0] === "7890000000001");
  confere("tipo é o caminho da categoria com o separador da Tray", valor(cs, "product_type")[0] === ["Anéis", "Anéis de Formatura", "Anel de Ouro 18k"].join(SEPARADOR_DO_TIPO));
  confere("o separador é o &gt; por extenso, como a Tray manda", SEPARADOR_DO_TIPO === " &gt; ");
  confere("primeira foto é a principal e as outras vêm na ordem", valor(cs, "image_link")[0].endsWith("9001_1.jpg") && valor(cs, "additional_image_link").join().endsWith("9001_3.jpg,http://img.exemplo.test/9001_2.jpg"));
  confere("disponível sai como in stock, novo", valor(cs, "availability")[0] === "in stock" && valor(cs, "condition")[0] === "new");
  confere("descrição completa da loja", valor(cs, "description")[0].startsWith("Primeira linha"));

  const semMarca = campos(produto({ marca: "" }));
  confere("sem marca na loja, sem brand no arquivo", valor(semMarca, "brand").length === 0);

  const fotoNova = campos(produto({ imagemPrincipal: "https://img.exemplo.test/9001_nova.jpg" }));
  confere(
    "foto principal trocada depois da leitura: só a do espelho até reler",
    valor(fotoNova, "image_link")[0].endsWith("9001_nova.jpg") && valor(fotoNova, "additional_image_link").length === 0,
  );

  const semDetalhe = campos(produto({ detalhe: null }));
  confere(
    "sem detalhe: uma foto, descrição curta, mpn só com o código, sem peso nem medida",
    valor(semDetalhe, "additional_image_link").length === 0 && valor(semDetalhe, "description")[0] === "Descrição curta de exemplo." &&
      valor(semDetalhe, "mpn")[0] === "9001" && valor(semDetalhe, "shipping_weight").length === 0 && valor(semDetalhe, "shipping_size").length === 0,
  );

  const descricaoVazia = campos(produto({ detalhe: { ...detalhe, descricaoHtml: "<p>&nbsp; </p>" }, descricaoCurta: null }));
  confere("descrição vazia na loja e sem curta: vai o nome", valor(descricaoVazia, "description")[0] === "Aliança de Exemplo");

  const zerado: DetalheDaLoja = { ...detalhe, peso: 0, comprimento: 0, largura: 0, altura: 0, ean: null, referencia: null, modelo: null };
  const csZ = campos(produto({ detalhe: zerado }));
  confere("peso zero sai 0 g e medida toda zero não sai", valor(csZ, "shipping_weight")[0] === "0 g" && valor(csZ, "shipping_size").length === 0 && valor(csZ, "gtin").length === 0);
  const umaMedida = campos(produto({ detalhe: { ...zerado, comprimento: 55 } }));
  confere("uma medida só já sai, como a Tray faz (55x0x0)", valor(umaMedida, "shipping_size")[0] === "55x0x0 cm");

  const muitasFotos = campos(produto({ detalhe: { ...detalhe, imagens: ["https://img.exemplo.test/9001_1.jpg", "b", "c", "d", "e", "f"] } }));
  confere("no máximo três fotos extras, como a Tray", LIMITE_DE_FOTOS_EXTRAS === 3 && valor(muitasFotos, "additional_image_link").join() === "b,c,d");

  const longa = campos(produto({ detalhe: { ...detalhe, descricaoHtml: `<p>${"a".repeat(6000)}</p>` } }));
  confere("descrição cortada em 5.000 caracteres", Array.from(valor(longa, "description")[0]).length === 5000);
}

console.log("\nPromoção, pela mesma conta do site (precoVigente)");
{
  const comPromo = (inicio: string, fim: string) => {
    const pv = precoVigente({ price: 2999.9, promotional_price: 2849.9, start_promotion: inicio, end_promotion: fim }, HOJE);
    return campos(produto({ preco: { atual: pv.atual, anterior: pv.anterior }, promocao: { inicio, fim } }));
  };
  const valendo = comPromo("2026-11-01", "2026-11-30");
  confere("promoção valendo: price cheio e sale_price", valor(valendo, "price")[0] === "2999.90 BRL" && valor(valendo, "sale_price")[0] === "2849.90 BRL");
  confere(
    "datas no formato da Tray, o dia inteiro no relógio de São Paulo",
    valor(valendo, "sale_price_effective_date")[0] === "2026-11-01T00:00-03:00/2026-11-30T23:59-03:00",
  );
  const ordem = valendo.map(([n]) => n);
  confere("sale_price vem depois de availability, como na Tray", ordem.indexOf("sale_price") === ordem.indexOf("availability") + 1 && ordem.indexOf("sale_price_effective_date") === ordem.indexOf("sale_price") + 1);
  const vencida = comPromo("2026-08-01", "2026-08-31");
  confere("promoção vencida: preço cheio e nada de sale_price", valor(vencida, "price")[0] === "2999.90 BRL" && valor(vencida, "sale_price").length === 0);
  const futura = comPromo("2026-11-20", "2026-11-30");
  confere("promoção que ainda não começou não entra", valor(futura, "sale_price").length === 0);
  const semInicio = comPromo("0000-00-00", "2026-11-30");
  confere("sem data de início, vale desde hoje", valor(semInicio, "sale_price_effective_date")[0] === "2026-11-17T00:00-03:00/2026-11-30T23:59-03:00");
  const semFim = comPromo("2026-11-01", "0000-00-00");
  confere("sem data de fim, sale_price sem janela", valor(semFim, "sale_price")[0] === "2849.90 BRL" && valor(semFim, "sale_price_effective_date").length === 0);
}

console.log("\nQuem fica fora, e por quê");
{
  const motivo = (a: Partial<ProdutoDoArquivo>) => {
    const p = produto(a);
    return motivoDeFora(p, caminhoDaCategoria(p.categoriaId, MAPA));
  };
  confere("produto disponível de categoria que entra: entra", motivo({}) === null);
  confere("indisponível fica fora", motivo({ disponivel: false }) === "indisponivel");
  confere("desativado fica fora", motivo({ ativo: false }) === "inativo");
  confere("categoria fora da regra fica fora", motivo({ categoriaId: "175" }) === "categoria_fora");
  confere("categoria fora da árvore fica fora", motivo({ categoriaId: "999" }) === "categoria_desconhecida");
  const noGoogle = (a: Partial<ProdutoDoArquivo>) => {
    const p = produto(a);
    return motivoDeFora(p, caminhoDaCategoria(p.categoriaId, MAPA), "google");
  };
  confere("no Google, categoria fora da regra do Meta entra", noGoogle({ categoriaId: "175" }) === null);
  confere("no Google, categoria fora da árvore continua fora", noGoogle({ categoriaId: "999" }) === "categoria_desconhecida");
  confere("no Google, indisponível continua fora", noGoogle({ categoriaId: "175", disponivel: false }) === "indisponivel");
  const ig = montarItens([produto()], ARVORE, "google", HOJE).itens[0];
  const im = montarItens([produto()], ARVORE, "meta", HOJE).itens[0];
  const nomes = (i: typeof ig) => (i?.campos ?? []).map((c) => c[0]);
  confere("no Google, medidas em três campos que ele conhece", !nomes(ig).includes("shipping_size") && (nomes(ig).includes("shipping_length") || !nomes(im).includes("shipping_size")));
  confere("sem preço fica fora", motivo({ preco: { atual: null, anterior: null } }) === "sem_preco");
  confere("sem foto nenhuma fica fora", motivo({ imagemPrincipal: null, detalhe: null }) === "sem_foto");
  confere("todo motivo tem frase", Object.values(MOTIVO_EM_PALAVRAS).every((f) => f.length > 5));
  const r = montarItens(
    [produto({ trayId: "30" }), produto({ trayId: "4", categoriaId: "17" }), produto({ trayId: "200", detalhe: null }), produto({ trayId: "7", disponivel: false })],
    ARVORE, "meta", HOJE,
  );
  confere("montarItens separa quem entra, quem fica fora e quem saiu sem detalhe", r.itens.map((i) => i.id).join() === "30,200" && r.fora.length === 2 && r.semDetalhe.join() === "200");
}

console.log("\nQuem a rotina lê primeiro");
{
  const agora = new Date("2026-11-17T12:00:00Z");
  const fila = quemLer(
    [
      { trayId: "1", imagemPrincipal: "a.jpg" },
      { trayId: "2", imagemPrincipal: "nova.jpg" },
      { trayId: "3", imagemPrincipal: "c.jpg" },
      { trayId: "4", imagemPrincipal: "d.jpg" },
      { trayId: "5", imagemPrincipal: "e.jpg" },
    ],
    [
      { trayId: "2", primeiraImagem: "velha.jpg", lidoEm: "2026-11-17T11:00:00Z", encontrado: true },
      { trayId: "3", primeiraImagem: "c.jpg", lidoEm: "2026-11-17T11:00:00Z", encontrado: true },
      { trayId: "4", primeiraImagem: "d.jpg", lidoEm: "2026-11-10T11:00:00Z", encontrado: true },
      { trayId: "5", primeiraImagem: "e.jpg", lidoEm: "2026-11-01T11:00:00Z", encontrado: true },
    ],
    agora,
    10,
  );
  confere("nunca lido, depois foto que mudou, depois o mais velho", fila.map((f) => `${f.trayId}:${f.motivo}`).join() === "1:nunca_lido,2:foto_mudou,5:leitura_velha,4:leitura_velha");
  confere("lido há pouco e com a mesma foto não entra", !fila.some((f) => f.trayId === "3"));
  confere("o máximo corta a fila", quemLer([{ trayId: "1", imagemPrincipal: null }, { trayId: "2", imagemPrincipal: null }], [], agora, 1).length === 1);
}

console.log("\nXML e leitura de volta");
{
  const especial = produto({ trayId: "77", nome: "Anel <Lua> & \"Sol\" 'Mar' 💍\u0001" });
  const r = montarItens([produto(), especial], ARVORE, "meta", HOJE);
  const xml = xmlDoArquivo(r.itens);
  confere("declaração UTF-8 e namespace g:", xml.startsWith('<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0" xmlns:g="http://base.google.com/ns/1.0">'));
  confere("caractere de controle não entra no XML", !xml.includes("\u0001"));
  const lidos = lerArquivo(xml);
  const escrito = r.itens.find((i) => i.id === "9001");
  const lido = lidos.find((i) => i.id === "9001");
  confere("o que se escreve se lê igual", lidos.length === 2 && JSON.stringify(lido?.campos) === JSON.stringify(escrito?.campos));
  confere("escape de & < > aspas e emoji volta igual", lidos.find((i) => i.id === "77")?.campos.find(([n]) => n === "title")?.[1] === "Anel <Lua> & \"Sol\" 'Mar' 💍");

  const daTray =
    '<?xml version="1.0" encoding="ISO-8859-1"?>\n<rss version="2.0"\nxmlns:g="http://base.google.com/ns/1.0">\n<channel><title>Loja</title><item>\n' +
    "  <g:id>9001</g:id>\n  <g:title>Alian&#231;a de Exemplo&#160;</g:title>\n" +
    "  <g:product_type>An&#233;is &#38;gt; An&#233;is de Formatura &#38;gt; Anel de Ouro 18k</g:product_type>\n" +
    "  \n  <g:description><![CDATA[texto <b>cru</b>]]></g:description>\n  <g:gtin/>\n</item></channel></rss>";
  confere("codificação lida da declaração", codificacaoDoXml(daTray) === "iso-8859-1" && codificacaoDoXml(xml) === "utf-8");
  const [t] = lerArquivo(daTray);
  const tv = (n: string) => t.campos.find(([c]) => c === n)?.[1];
  confere("entidade numérica da Tray vira caractere", tv("title") === "Aliança de Exemplo\u00a0");
  confere(
    "o &#38;gt; da Tray chega como o texto &gt;, igual ao que o painel manda",
    tv("product_type") === valor(campos(produto()), "product_type")[0],
    String(tv("product_type")),
  );
  confere("CDATA e campo vazio", tv("description") === "texto <b>cru</b>" && tv("gtin") === "");
}

console.log("\nComparação");
{
  const base = montarItens([produto({ trayId: "1" }), produto({ trayId: "2" }), produto({ trayId: "3" })], ARVORE, "meta", HOJE).itens;
  const outro = montarItens(
    [produto({ trayId: "1" }), produto({ trayId: "2", preco: { atual: 450, anterior: null } }), produto({ trayId: "4" })],
    ARVORE, "meta", HOJE,
  ).itens;
  const c = compararArquivos(base, outro);
  confere("códigos que faltam e que sobram", c.soNaTray.join() === "3" && c.soNoPainel.join() === "4");
  confere("diferença de preço aparece no campo", c.porCampo.price?.[0]?.id === "2" && c.porCampo.price[0].painel[0] === "450.00 BRL");
  confere("iguais contam só quem bate em tudo", c.iguais === 1);
  confere("críticas somam códigos e campos críticos", c.criticas === 3 && CAMPOS_CRITICOS.has("price"));
  confere("repetido dentro do mesmo arquivo é apontado", compararArquivos([...base, base[0]], base).repetidos.tray.join() === "1");
  confere("todo campo crítico é conferido", [...CAMPOS_CRITICOS].every((cc) => (CAMPOS_CONFERIDOS as readonly string[]).includes(cc)));
  const explicada = compararArquivos(base, outro, { price: (a, b) => (a[0] === "499.90 BRL" && b[0] === "450.00 BRL" ? "motivo de teste" : null) });
  confere(
    "diferença com motivo conhecido sai das críticas e vai para as explicadas",
    !explicada.porCampo.price && explicada.explicadas.price?.["motivo de teste"]?.join() === "2" && explicada.criticas === 2,
  );
  const onde = ondeDifere("abcdef", "abcXef");
  confere("onde dois textos diferem", onde?.posicao === 3 && ondeDifere("a", "a") === null);
}

console.log("\nDescrição: diferenças que são da Tray");
{
  confere("vazia na Tray e curta no painel", porQueADescricaoDifere("", "Curta.")?.includes("vazio") === true);
  confere("entidade como texto na Tray", porQueADescricaoDifere("o &ldquo;sim&rdquo;", "o \u201csim\u201d")?.includes("entidade") === true);
  const longo = "x".repeat(4950);
  confere("Tray corta antes, até no meio de uma entidade", porQueADescricaoDifere(`${longo} fim &#1283`, `${longo} fim \u{1F48E} e mais`)?.includes("corta") === true);
  confere("texto diferente de verdade não tem desculpa", porQueADescricaoDifere("um texto", "outro texto") === null);
  confere("corte só vale para descrição comprida", porQueADescricaoDifere("abc", "abcdef") === null);
}

console.log("\nAs rotas");
{
  const meta = readFileSync("src/app/api/catalogo/meta.xml/route.ts", "utf8");
  const google = readFileSync("src/app/api/catalogo/google.xml/route.ts", "utf8");
  confere("a rota do Meta serve o destino meta", /responderArquivo\("meta"\)/.test(meta));
  confere("a rota do Google serve o destino google", /responderArquivo\("google"\)/.test(google));
  const servir = readFileSync("src/lib/catalogo/servir.ts", "utf8");
  confere("erro responde 503 sem cache, nunca arquivo vazio", /status: 503/.test(servir) && /no-store/.test(servir) && /itens\.length === 0\) throw/.test(servir));
  confere("o preço passa por precoVigente", /precoVigente\(/.test(servir));
  const rotina = readFileSync("src/app/api/cron/catalogo-detalhes/route.ts", "utf8");
  confere("a rotina confere o segredo e deixa pulso", /cronAutorizado/.test(rotina) && /registrarPulso\(\s*supabase,\s*"catalogo-detalhes"/.test(rotina));
  const saude = readFileSync("src/lib/painel/saude.ts", "utf8");
  confere("a rotina aparece na Saúde", /id: "catalogo-detalhes"/.test(saude));
  const textos = [meta, google, servir, rotina, readFileSync("src/lib/catalogo/arquivo.ts", "utf8"), readFileSync("src/lib/catalogo/detalhes.ts", "utf8")];
  confere("nenhum travessão nos arquivos do catálogo", textos.every((t) => !/[\u2013\u2014]/.test(t)));
}

// ---------------------------------------------------------------------------
// Cartão 147: a fila de fotos olha cada tipo, e não só o estado do produto.
console.log("\nFotos para refazer, tipo por tipo");
{
  const f = (tipo: "produto" | "face" | "uso", status: "aguardando" | "aprovada" | "recusada" | "na_loja" | "substituida", nota: string | null = null, revisadaEm: string | null = null) =>
    ({ tipo, status, nota, revisadaEm });
  const r1 = tiposParaRefazer([f("produto", "aprovada"), f("face", "aprovada"), f("uso", "recusada", "mão errada", "2026-12-10T12:00:00Z")]);
  confere("face e produto aprovados, uso recusado: refaz só o uso", JSON.stringify(r1) === JSON.stringify([{ tipo: "uso", nota: "mão errada" }]), JSON.stringify(r1));
  const r2 = tiposParaRefazer([f("uso", "recusada", "velha", "2026-12-01T12:00:00Z"), f("uso", "aguardando")]);
  confere("recusado com outra foto do tipo esperando: nada a refazer", r2.length === 0, JSON.stringify(r2));
  const r3 = tiposParaRefazer([f("face", "recusada", "antiga", "2026-12-01T12:00:00Z"), f("face", "recusada", "nova", "2026-12-10T12:00:00Z"), f("produto", "na_loja")]);
  confere("duas recusas do mesmo tipo: vale o motivo mais recente", r3.length === 1 && r3[0].nota === "nova", JSON.stringify(r3));
  const r4 = tiposParaRefazer([f("uso", "recusada", "x"), f("produto", "recusada", "y")]);
  confere("a ordem é a da loja (produto, face, uso)", r4.map((x) => x.tipo).join() === "produto,uso", JSON.stringify(r4));
  confere("foto substituída não conta como resolvida", tiposParaRefazer([f("uso", "recusada", "z"), f("uso", "substituida")]).length === 1);
}

console.log("Base da foto de uso (cartão 141)");
confere("par de namoro 4 mm: mãos direitas", baseDeUso("Par de Alianças de Namoro Siena em Prata 950 4mm + Anel Solitário Brinde", "Alianças de Namoro") === "uso_maos_direitas");
confere("par de namoro 3,5 mm: base fina", baseDeUso("Par de Alianças de Namoro em Prata 950 3,5mm + Anel Solitário Brinde", "Alianças de Namoro") === "uso_fino_maos_direitas");
confere("par de namoro 2 mm: base fina", baseDeUso("Par de Alianças de Namoro em Prata 950 2mm + Anel Solitário Roma", "Alianças de Namoro") === "uso_fino_maos_direitas");
confere("casamento 4 mm: mãos esquerdas", baseDeUso("Par de Alianças Prata com Ouro para Casamento 4mm + Anel Solitário Brinde", "Alianças Prata com Ouro") === "uso_maos_esquerdas");
confere("casamento 3 mm: base fina esquerda", baseDeUso("Par de Alianças Prata com Ouro para Casamento 3mm + Anel Solitário Brinde", "Alianças Prata com Ouro") === "uso_fino_maos_esquerdas");
confere("aliança unitária: sem base", baseDeUso("Aliança de Namoro em Prata 950 3mm + Anel Solitário Brinde", "Alianças de Namoro") === null);
confere("anel solitário: sem base", baseDeUso("Anel Solitário Maldivas de Prata cravejado com Zircônias", "Anel de Prata") === null);
confere("corrente: sem base", baseDeUso("Corrente Prata Grumet Dupla - 60cm", "Correntes") === null);
confere("par sem largura no nome: base comum", baseDeUso("Par de Alianças de Namoro Luna em Prata 950", "Alianças de Namoro") === "uso_maos_direitas");
confere("toda base mora em referencias/bases", Object.values(BASES_DE_FOTO).every((c) => c.startsWith("referencias/bases/") && c.endsWith(".jpg")));

if (falhas > 0) {
  console.error(`\n${falhas} teste(s) falharam.`);
  process.exit(1);
}
console.log("\nTestes puros: tudo certo.");

// ---------------------------------------------------------------------------
// Conferência com o arquivo da Tray, pela internet.

if (process.argv.includes("--sem-internet")) process.exit(0);

const opcao = (nome: string) => process.argv.find((a) => a.startsWith(`--${nome}=`))?.slice(nome.length + 3);
const destino = opcao("destino") === "google" ? "google" : "meta";
const URL_DA_TRAY = opcao("tray") ?? "https://www.jkaliancas.com.br/xml/xml.php?Chave=wav9mYlNWYmx3N4ETNwMTM";
const URL_DO_PAINEL = opcao("painel") ?? `https://www.jkaliancas.com.br/guias/api/catalogo/${destino}.xml`;

async function baixar(url: string): Promise<{ texto: string; quando: string | null; cabecalhos: Headers }> {
  const resp = await fetch(url, { headers: { "User-Agent": "conferencia-do-catalogo" }, cache: "no-store" });
  if (!resp.ok) throw new Error(`${url} respondeu ${resp.status}`);
  const bytes = new Uint8Array(await resp.arrayBuffer());
  const inicio = new TextDecoder("latin1").decode(bytes.subarray(0, 200));
  return { texto: new TextDecoder(codificacaoDoXml(inicio)).decode(bytes), quando: resp.headers.get("last-modified"), cabecalhos: resp.headers };
}

function lerEnv(): Record<string, string> {
  const caminhoEnv = resolve(process.cwd(), ".env.local");
  if (!existsSync(caminhoEnv)) return {};
  const env: Record<string, string> = {};
  for (const linha of readFileSync(caminhoEnv, "utf8").split(/\r?\n/)) {
    const m = /^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/.exec(linha);
    if (m) env[m[1]] = m[2].replace(/^["']|["']$/g, "");
  }
  return env;
}

type NoBanco = {
  tray_id: string; is_active: boolean; status: string | null; updated_at: string | null;
  categoria: string | null; main_image_url: string | null;
};
type Explicado = NoBanco & { detalhe: boolean; fotosDaApi: number; caminho: string | null; entra: boolean | null };

/** O que o banco sabe de cada código que difere entre os dois arquivos. */
async function explicar(ids: string[]): Promise<Map<string, Explicado>> {
  const env = { ...lerEnv(), ...process.env } as Record<string, string | undefined>;
  const url = env.NEXT_PUBLIC_SUPABASE_URL;
  const chave = env.SUPABASE_SERVICE_ROLE_KEY;
  const saida = new Map<string, Explicado>();
  if (!url || !chave || ids.length === 0) return saida;
  const pedir = async (caminhoRest: string) => {
    const r = await fetch(`${url}/rest/v1/${caminhoRest}`, { headers: { apikey: chave, Authorization: `Bearer ${chave}` } });
    if (!r.ok) throw new Error(`${caminhoRest.split("?")[0]} respondeu ${r.status}`);
    return r.json();
  };
  const categorias = ((await pedir("catalogo_categorias?select=tray_id,nome,pai")) as { tray_id: string; nome: string; pai: string | null }[]).map((c) => ({ id: c.tray_id, nome: c.nome, pai: c.pai }));
  const mapa = new Map(categorias.map((c) => [c.id, c]));
  const unicos = [...new Set(ids)];
  for (let i = 0; i < unicos.length; i += 100) {
    const lote = unicos.slice(i, i + 100).join(",");
    const produtos = (await pedir(
      `products?select=tray_id,is_active,status,updated_at,main_image_url,categoria:raw->>category_id&tray_id=in.(${lote})`,
    )) as NoBanco[];
    const detalhes = new Map(
      ((await pedir(`catalogo_detalhes?select=tray_id,imagens&encontrado=eq.true&tray_id=in.(${lote})`)) as { tray_id: string; imagens: string[] | null }[]).map((d) => [d.tray_id, d.imagens?.length ?? 0]),
    );
    for (const p of produtos) {
      const cam = caminhoDaCategoria(p.categoria, mapa);
      saida.set(p.tray_id, {
        ...p,
        detalhe: detalhes.has(p.tray_id),
        fotosDaApi: detalhes.get(p.tray_id) ?? 0,
        caminho: cam ? cam.map((c) => c.nome).join(" > ") : null,
        entra: cam ? categoriaEntra(cam) : null,
      });
    }
  }
  return saida;
}

const horaSP = (iso: string | null) =>
  iso ? new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }).format(new Date(iso)) : "?";

const curto = (v: string[]) => (v.length === 0 ? "(nada)" : v.map((x) => (x.length > 90 ? `${x.slice(0, 90)}...` : x)).join(" | "));

console.log(`\nConferência do arquivo do ${destino === "meta" ? "Meta" : "Google"}`);
console.log(`  Tray:   ${URL_DA_TRAY.replace(/Chave=[^&]+/, "Chave=...")}`);
console.log(`  Painel: ${URL_DO_PAINEL}`);

let tray: Awaited<ReturnType<typeof baixar>>;
let painel: Awaited<ReturnType<typeof baixar>>;
try {
  [tray, painel] = await Promise.all([baixar(URL_DA_TRAY), baixar(URL_DO_PAINEL)]);
} catch (e) {
  console.error(`\nNão foi possível baixar os arquivos: ${(e as Error).message}`);
  process.exit(2);
}

const itensDaTray = lerArquivo(tray.texto);
const itensDoPainel = lerArquivo(painel.texto);
const c = compararArquivos(itensDaTray, itensDoPainel, {
  description: (a, b) => porQueADescricaoDifere(a[0] ?? "", b[0] ?? ""),
});
const geradoPelaTray = tray.quando ? new Date(tray.quando).toISOString() : null;

console.log(`\n  Arquivo da Tray gerado em ${horaSP(geradoPelaTray)} (São Paulo).`);
console.log(`  Itens: Tray ${c.naTray}, painel ${c.noPainel}, idênticos em todos os campos ${c.iguais}.`);
const semDetalhe = painel.cabecalhos.get("x-catalogo-sem-detalhe");
if (semDetalhe && semDetalhe !== "0") console.log(`  O painel avisou ${semDetalhe} itens sem os detalhes da API (uma foto só, descrição curta).`);
if (c.repetidos.tray.length || c.repetidos.painel.length) console.log(`  Códigos repetidos: Tray ${c.repetidos.tray.join(", ") || "nenhum"}; painel ${c.repetidos.painel.join(", ") || "nenhum"}.`);

const camposCriticosDiferentes = Object.entries(c.porCampo).filter(([campo]) => CAMPOS_CRITICOS.has(campo));
const explicacoes = await explicar([...c.soNaTray, ...c.soNoPainel, ...camposCriticosDiferentes.flatMap(([, l]) => l.map((d) => d.id))]).catch((e) => {
  console.log(`  (sem explicação pelo banco: ${(e as Error).message})`);
  return new Map<string, Explicado>();
});

/**
 * O porquê de uma diferença, e se a causa é conhecida. Causa conhecida não
 * segura a troca: produto sem foto (o Meta recusa) e produto que mudou no
 * espelho depois que a Tray gerou o arquivo (o arquivo dela é de hora em hora).
 */
function porQue(id: string, lado: "tray" | "painel" | "campo"): { texto: string; conhecida: boolean } {
  const e = explicacoes.get(id);
  if (!e) return { texto: explicacoes.size ? "não existe no espelho do painel" : "(sem o banco para explicar)", conhecida: false };
  const depois = Boolean(e.updated_at && geradoPelaTray && Date.parse(e.updated_at) > Date.parse(geradoPelaTray));
  const partes: string[] = [];
  let conhecida = depois;
  if (lado !== "campo") {
    if (!e.is_active) partes.push("desativado no espelho");
    else if (e.status !== "available") partes.push("indisponível no espelho");
    else if (e.entra === false) partes.push(`categoria fora da regra (${e.caminho})`);
    else if (e.entra === null) partes.push(`categoria ${e.categoria} fora da árvore guardada`);
    else if (!e.main_image_url && e.fotosDaApi === 0) {
      partes.push(`sem foto nenhuma na loja, e o Meta recusa item sem foto (categoria ${e.caminho})`);
      conhecida = true;
    } else partes.push(`disponível, categoria ${e.caminho}`);
    if (lado === "painel" && !e.detalhe) partes.push("ainda sem detalhe da API");
  }
  if (depois) partes.push(`mudou no espelho às ${horaSP(e.updated_at)}, depois do arquivo da Tray`);
  else if (lado === "campo") partes.push(`sem mudança no espelho depois do arquivo da Tray (última às ${horaSP(e.updated_at)})`);
  return { texto: partes.join("; "), conhecida };
}

let semCausa = 0;
for (const [titulo, ids, lado] of [["Só na Tray", c.soNaTray, "tray"], ["Só no painel", c.soNoPainel, "painel"]] as const) {
  if (!ids.length) continue;
  console.log(`\n  ${titulo} (${ids.length}):`);
  for (const id of ids) {
    const r = porQue(id, lado);
    if (!r.conhecida) semCausa++;
    console.log(`    ${id}: ${r.texto}${r.conhecida ? "" : "  << OLHAR"}`);
  }
}
console.log("");

const emComum = c.naTray - c.soNaTray.length;
for (const campo of CAMPOS_CONFERIDOS) {
  const lista = c.porCampo[campo];
  const explicadas = Object.entries(c.explicadas[campo] ?? {});
  const nExplicadas = explicadas.reduce((s, [, ids]) => s + ids.length, 0);
  if (!lista?.length) {
    console.log(`  ok  ${campo}: igual nos ${emComum - nExplicadas} itens em comum${nExplicadas ? `; ${nExplicadas} com diferença de causa conhecida:` : ""}`);
    for (const [motivo, ids] of explicadas) console.log(`        ${ids.length}: ${motivo} (${ids.slice(0, 6).join(", ")}${ids.length > 6 ? ", ..." : ""})`);
    continue;
  }
  console.log(`\n  ${CAMPOS_CRITICOS.has(campo) ? "CRÍTICO" : "difere"} ${campo}: ${lista.length} itens`);
  for (const d of lista.slice(0, campo === "description" ? 4 : 8)) {
    if (campo === "description") {
      const o = ondeDifere(d.tray[0] ?? "", d.painel[0] ?? "");
      console.log(`    ${d.id}: a partir do caractere ${o?.posicao} (Tray ${Array.from(d.tray[0] ?? "").length}, painel ${Array.from(d.painel[0] ?? "").length})`);
      console.log(`      Tray:   ${JSON.stringify(o?.tray)}`);
      console.log(`      painel: ${JSON.stringify(o?.painel)}`);
    } else {
      console.log(`    ${d.id}: Tray ${curto(d.tray)}  /  painel ${curto(d.painel)}`);
    }
  }
  if (lista.length > 8) console.log(`    ... e mais ${lista.length - 8}`);
  if (CAMPOS_CRITICOS.has(campo)) {
    for (const d of lista) {
      const r = porQue(d.id, "campo");
      if (!r.conhecida) semCausa++;
      if (lista.length <= 30 || !r.conhecida) console.log(`      ${d.id}: ${r.texto}${r.conhecida ? "" : "  << OLHAR"}`);
    }
  }
}

console.log(`\n  Diferenças críticas: ${c.criticas}, ${semCausa === 0 ? "todas com causa conhecida" : `${semCausa} sem causa conhecida (marcadas com OLHAR)`}.`);
process.exit(semCausa > 0 ? 1 : 0);
