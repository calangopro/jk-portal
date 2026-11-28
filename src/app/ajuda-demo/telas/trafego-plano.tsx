import { TelaDoPlano } from "@/app/admin/(painel)/trafego/plano/Tela";
import { montarPlano, type ProdutoDoPlano } from "@/lib/trafego/plano";
import type { DadosDoPlano, PecaSalva } from "@/lib/trafego/plano-dados";
import type { Demo } from "../tipos";

/** Plano de criativos com produtos, preços e resultados inventados, redondos. */
const produtos: ProdutoDoPlano[] = [
  { trayId: "1001", nome: "Exemplo Love", preco: 450, vendidos: 50, imagem: null, papel: "ancora" },
  { trayId: "1002", nome: "Exemplo Mar", preco: 500, vendidos: 30, imagem: null, papel: "ancora" },
  { trayId: "1003", nome: "Exemplo Fino", preco: 250, vendidos: 100, imagem: null, papel: "entrada" },
  { trayId: "1004", nome: "Exemplo Graça", preco: 400, vendidos: 20, imagem: null, papel: "teste" },
];
const estados = ["no_ar", "vencedor", "no_ar", "editado", "gravado"] as const;
const pecas: PecaSalva[] = montarPlano({ mes: "2026-12", quantidade: 20, rosto: "Pessoa Exemplo", dataDeCorte: "", parcelas: 0, freteGratis: 0, produtos, semFormatos: [] }).map((p, i) => ({
  ...p,
  id: `peca-${i}`,
  estado: estados[i] ?? "a_fazer",
  notas: "",
  estadoEm: "2026-12-02T12:00:00Z",
  estadoPor: i < 5 ? "Tráfego" : null,
  resultado: i < 3 ? { gasto: 300 * (i + 1), compras: 3 - i, valor: 1200, cliques: 200, anuncios: 1 } : null,
}));

const dados: DadosDoPlano = {
  mes: "2026-12",
  precoDe: "2026-12-01",
  produtos,
  referencias: [
    { id: "r1", tipo: "video", origem: "youtube", url: "https://www.youtube.com/shorts/exemplo1", titulo: "Vídeo de exemplo de aliança", autor: "Canal Exemplo", gancho: "Pessoa mostrando o par na mão", formato: "pessoa_falando", angulo: "desejo", views: 1200000, noArDesde: null, comentariosLidos: 100, comentariosCompra: 18, exemplos: ["quanto custa esse par", "onde compra"], notas: "" },
    { id: "r2", tipo: "anuncio", origem: "meta_biblioteca", url: "https://www.facebook.com/ads/library/?id=1", titulo: "Anúncio de exemplo", autor: "Loja Exemplo", gancho: "Par de alianças com brinde na caixinha", formato: "estatico_oferta", angulo: "brinde", views: null, noArDesde: "2026-05-01", comentariosLidos: null, comentariosCompra: null, exemplos: [], notas: "No ar há meses." },
  ],
  pecas,
  pendencias: [
    { id: "a", grupo: "1. Posse e acesso", titulo: "Conferir a posse da conta de anúncios", detalhe: "Exemplo de detalhe.", feita: true, feitaPor: "Tráfego", feitaEm: null },
    { id: "b", grupo: "1. Posse e acesso", titulo: "Conferir o Merchant Center", detalhe: "", feita: false, feitaPor: null, feitaEm: null },
    { id: "c", grupo: "2. Medição", titulo: "Ligar o envio pelo servidor", detalhe: "", feita: false, feitaPor: null, feitaEm: null },
    { id: "d", grupo: "3. Loja", titulo: "Pegar a data de corte do Natal", detalhe: "Destrava um ângulo.", feita: false, feitaPor: null, feitaEm: null },
  ],
};

const ok = async () => {
  "use server";
  return { ok: true as const };
};
const salvar = async () => {
  "use server";
  return { ok: true as const, gravadas: 0, puladas: 0 };
};

const demo: Demo = {
  caminho: "/admin/trafego/plano",
  desenho: () => <TelaDoPlano dados={dados} inicio={21} acoes={{ salvar, mudarEstado: ok, editar: ok, marcar: ok, criar: ok, arquivar: ok }} />,
};

export default demo;
