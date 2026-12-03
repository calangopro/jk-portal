import { TelaDeOportunidades } from "@/app/admin/(painel)/oportunidades/Tela";
import { montarListaDoDia, type Candidato, type ContatoDeHoje, type Vendedor } from "@/lib/clientes/prospeccao";
import type { DadosDaListaDoDia } from "@/lib/clientes/prospeccao-dados";
import type { PedidoDoSite } from "@/lib/pedidos/do-site";
import type { Demo } from "../tipos";

/** A lista do dia (cartões 106 e 121) com nomes de exemplo: uma lista só para os dois vendedores; o nível "vendas" é o primeiro. */
const HOJE = "2026-11-29";
const vendedores: Vendedor[] = [
  { id: "a", nome: "Vendedor" },
  { id: "b", nome: "Vendedora" },
];

const info = (a: number, b: number) => `Numeração - Aro 01: ${a}<br />Gravação - Aro 01: Nome Exemplo<br />Numeração - Aro 02: ${b}<br />`;

const candidatos: Candidato[] = [
  {
    fonte: "oportunidade", chave: "5511900000001", ref: "p10850", cliente: "Cliente Exemplo Um", telefone: "5511900000001", cidade: "Cidade Exemplo", uf: "SP",
    donos: { ficha: "a" }, tipo: "casamento_chegando", ocorrencia: "2026-12-04", emDias: 5, titulo: "Casamento chegando",
    motivo: "Casamento marcado para 04/12 e nenhuma aliança de casamento comprada na JK.",
    oferecer: "Par de alianças de casamento. Confirme o prazo de produção antes de combinar a entrega.",
  },
  {
    fonte: "contato_sem_compra", chave: "5511900000002", ref: "l00000000-0000-4000-8000-000000000002", cliente: "Cliente Exemplo Dois", telefone: "5511900000002",
    donos: {}, criadoEm: "2026-11-26T15:00:00Z", momento: "casamento", origem: "loja", campanha: "black", toque: 1,
    olhou: [{ nome: "Par de Alianças de Prata Modelo Exemplo - 3mm", visitas: 2 }],
  },
  {
    fonte: "escada", chave: "5511900000003", ref: "p6187", cliente: "Cliente Exemplo Três", telefone: "5511900000003", cidade: "Cidade Exemplo", uf: "BA",
    donos: { pedido: "a" }, dia: "2026-05-01",
    pecas: [{ pedido: 6187, dia: "2026-05-01", nome: "Par de Alianças de Prata Modelo Exemplo para Namoro e Compromisso - 3mm", info: info(17, 20) }],
  },
  {
    fonte: "kommo_perdido", chave: "5511900000004", ref: "k100000004", cliente: "Cliente Exemplo Quatro", telefone: "5511900000004",
    donos: { kommo: "a" }, criadoEm: "2026-10-12T20:00:00Z", motivoCompra: "Namoro", perda: "Sem retorno",
  },
  {
    fonte: "prata_para_ouro", chave: "5511900000005", ref: "p6400", cliente: "Cliente Exemplo Cinco", telefone: "5511900000005", cidade: "Cidade Exemplo", uf: "SP",
    donos: { ficha: "a" }, dia: "2026-05-20",
    pecas: [{ pedido: 6400, dia: "2026-05-20", nome: "Par de Alianças de Prata Modelo Exemplo Abaulada - 5mm", info: null }],
  },
  {
    fonte: "escada", chave: "5511900000006", ref: "p6300", cliente: "Cliente Exemplo Seis", telefone: "5511900000006",
    donos: { ficha: "b" }, dia: "2026-05-10",
    pecas: [{ pedido: 6300, dia: "2026-05-10", nome: "Par de Alianças de Prata Modelo Exemplo para Namoro - 4mm", info: info(15, 19) }],
  },
];

const contatosDeHoje: ContatoDeHoje[] = [
  { id: 1, chave: "5511900000009", fonte: "contato_sem_compra", tipo: null, ref: "l00000000-0000-4000-8000-000000000009", ocorrencia: null, resultado: "falei", cliente: "Cliente Exemplo Nove", motivo: null, vendedor: "a", em: "2026-11-29T13:10:00Z" },
  { id: 2, chave: "5511900000010", fonte: "escada", tipo: null, ref: "p6200", ocorrencia: null, resultado: "sem_resposta", cliente: "Cliente Exemplo Dez", motivo: null, vendedor: "a", em: "2026-11-29T13:25:00Z" },
];

function dados(diretoria: boolean): DadosDaListaDoDia {
  const eu = diretoria ? "d" : "a";
  const euNome = diretoria ? "Diretoria" : "Vendedor";
  return {
    eu,
    euNome,
    verTodos: diretoria,
    vendedores,
    contatosDeHoje,
    // Cartão 121: a lista é uma só para o time; a Vendedora chamou o Cliente Exemplo Seis e espera a resposta.
    lista: montarListaDoDia({
      hoje: HOJE, eu: euNome, euId: eu, vendedores, candidatos, fora: [], contatosDeHoje, porDia: 6,
      reservas: [{ chave: "5511900000006", vendedor: "b", em: new Date(Date.now() - 5 * 60_000).toISOString() }],
    }),
  };
}

/** Cartão 107: quem o vendedor chamou e comprou no site depois, sem vendedor marcado. */
const compras: PedidoDoSite[] = [
  {
    numero: 12079, dia: "2026-11-29", feitoEm: "2026-11-29T15:00:00Z", situacao: "pago", cliente: "Cliente Exemplo Oito", cidade: "Cidade Exemplo", uf: "SP",
    pecas: ["Par de alianças de prata"], nPecas: 1, vendedor: null, soPorFora: false, meu: false, total: null,
    sugerido: { id: "a", nome: "Vendedor Exemplo", em: "2026-11-27T20:00:00Z", resultado: "falei" },
  },
];

const acao = async () => {
  "use server";
  return { ok: true as const, id: 99 };
};

const demo: Demo = {
  caminho: "/admin/oportunidades",
  desenho: (nivel) => {
    const diretoria = nivel === "gm";
    return (
      <TelaDeOportunidades
        aba="lista"
        chamei={2}
        lista={dados(diretoria)}
        mais={0}
        compras={diretoria ? [] : compras}
        marcarPedido={async () => {
          "use server";
          return { ok: true as const };
        }}
        registrar={acao}
        desfazer={async () => {
          "use server";
          return { ok: true as const };
        }}
        reservar={async () => {
          "use server";
          return { ok: true as const };
        }}
      />
    );
  },
};
export default demo;
