import { OsImpressa } from "@/app/admin/fabrica-os/[refs]/OsImpressa";
import type { PedidoDaFabrica } from "@/lib/fabrica/dados";
import { ETAPAS_DE_FABRICA } from "@/lib/fabrica/etapas";
import { PECA_VAZIA, montarInfo } from "@/lib/vendas/producao";
import type { Demo } from "../tipos";

// Cartão 131. Um pedido do balcão de exemplo, na separação; nada de gente de verdade.
const info = montarInfo({
  ...PECA_VAZIA, nome: "Par de alianças Prata 950", tipo: "par", material: "Prata 950", largura: "3", acabamento: "com_pedra", conforto: "anatomica",
  aro1: "16", aro2: "22", gravacao: "laser",
  pedras: [{ pedra: "Zircônia", tamanho: "1,5", quantidade: 16, onde: "aro1" }],
  locais: [{ local: "interna", aro1: "Ana ♥", aro2: "João" }, { local: "lateral", aro1: "07/12/2026", aro2: "" }],
});
const pedido: PedidoDaFabrica = {
  ref: "a00000000-0000-4000-8000-000000000001", origem: "avulso", pedidoOrigem: null, alteracoes: [], relato: "Pedido da loja, OS 8150, vendido por Vendedora Um.",
  loja: "JK Granja", numeroPapel: null, fotos: [], transcricao: null, pedido: null, os: 8150, tipo: "venda_nova", prioridade: "urgente", prazo: "2026-12-10",
  dia: "2026-11-30", feitoEm: "2026-11-30T15:00:00Z", statusDaLoja: null, etapa: "separacao", etapaEm: "2026-11-30T16:00:00Z", movidoPor: "Fábrica Exemplo",
  cliente: "Cliente Exemplo", cidade: null, uf: null, entrega: "Retire na loja do JK Granja", endereco: null, vendedor: "Vendedora", rastreio: null,
  nota: "Conferir a pedra antes de cravar.", kommo: null, desfeitoNaKommo: false,
  pecas: [{ nome: "Par de alianças Prata 950", quantidade: 1, referencia: "1001", info, foto: null, miniatura: null }],
};
const qr = `<svg viewBox="0 0 10 10" xmlns="http://www.w3.org/2000/svg"><rect width="10" height="10" fill="#fff"/><rect x="1" y="1" width="3" height="3"/><rect x="6" y="1" width="3" height="3"/><rect x="1" y="6" width="3" height="3"/><rect x="6" y="6" width="2" height="2"/></svg>`;

const demo: Demo = {
  caminho: "/admin/fabrica",
  desenho: () => <OsImpressa lista={[{ pedido, qr }]} etapas={ETAPAS_DE_FABRICA} hoje="2026-11-30" faltaram={0} />,
};
export default demo;
