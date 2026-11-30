import { Etiqueta } from "@/app/admin/fabrica-etiqueta/[ref]/Etiqueta";
import type { Demo } from "../tipos";

// Cartão 125. Endereço inventado, de exemplo.
const demo: Demo = {
  caminho: "/admin/fabrica-etiqueta/11003",
  desenho: () => (
    <Etiqueta
      dados={{
        ref: "11003", os: 1003, pedido: 11003, rastreio: null, motivo: null,
        entrega: { tipo: "correios", nome: "Correios SEDEX" },
        endereco: { destinatario: "Cliente Exemplo", linhas: ["Rua Exemplo, 100", "Apto 12", "Centro"], cidade: "Campinas", uf: "SP", cep: "13010001" },
      }}
    />
  ),
};
export default demo;
