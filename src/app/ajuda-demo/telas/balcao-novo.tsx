import { FormularioDoBalcao } from "@/app/admin/(painel)/balcao/Formulario";
import type { Demo } from "../tipos";
import { VENDEDORES_DE_EXEMPLO } from "./balcao-exemplo";

const demo: Demo = {
  caminho: "/admin/balcao",
  desenho: () => (
    <FormularioDoBalcao
      minhaLoja="JK Granja"
      lojas={["JK Granja", "JK Raposo"]}
      vendedores={VENDEDORES_DE_EXEMPLO}
      produtos={[{ codigo: "1", nome: "Par de Alianças Ouro 18k 5mm Anatômica", miniatura: null, modelo: "JK3501", preco: 3499.9 }, { codigo: "2", nome: "Anel Solitário Prata 925", miniatura: null, modelo: "JK770", preco: 299.9 }, { codigo: "3", nome: "Par de Alianças Prata 950 Reta 3mm Eternal Love", miniatura: null, modelo: "JK3200", preco: 405.9 }]}
      hoje="2026-11-20"
    />
  ),
};
export default demo;
