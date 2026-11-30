import { TelaDoBalcao } from "@/app/admin/(painel)/balcao/Tela";
import type { ItemDaListaDoBalcao } from "@/lib/balcao/lista-do-dia";

/** Cartão 116: quem chamar hoje, com um lead no primeiro toque e uma data especial da semana. */
const LISTA_DO_DIA_DE_EXEMPLO: ItemDaListaDoBalcao[] = [
  { ref: "bp00000000-0000-4000-8000-000000000002", fonte: "balcao_data", ocorrencia: "2026-11-24", clienteNome: "Carla Mendes", telefone: "5511988887777", interesse: null, motivoDaCompra: "Casamento", numero: 1012, dataEspecial: "2025-11-24", desde: "2026-11-24", toque: 1 },
  { ref: "bl00000000-0000-4000-8000-000000000001", fonte: "balcao_lead", ocorrencia: null, clienteNome: "Bruno Lima", telefone: "5511977776666", interesse: "Aliança de ouro 18k", motivoDaCompra: null, numero: null, dataEspecial: null, desde: "2026-11-19", toque: 1 },
];
import type { Demo } from "../tipos";
import { PEDIDOS_DE_EXEMPLO, VENDEDORES_DE_EXEMPLO } from "./balcao-exemplo";

const demo: Demo = {
  caminho: "/admin/balcao",
  desenho: () => (
    <TelaDoBalcao
      lista={PEDIDOS_DE_EXEMPLO}
      vendedores={VENDEDORES_DE_EXEMPLO}
      loja="JK Granja"
      minhaLoja="JK Granja"
      lojas={["JK Granja", "JK Raposo"]}
      busca=""
      semLoja={false}
      hoje="2026-11-20"
      listaDoDia={LISTA_DO_DIA_DE_EXEMPLO}
      acoesDaLista={{
        registrar: async () => {
          "use server";
          return { ok: true as const, id: 1 };
        },
        desfazer: async () => {
          "use server";
          return { ok: true as const };
        },
      }}
    />
  ),
};
export default demo;
