import { TelaDeOportunidades } from "@/app/admin/(painel)/oportunidades/Tela";
import type { Chamado } from "@/lib/clientes/prospeccao";
import type { Demo } from "../tipos";

/** A aba Chamei (cartão 139) com clientes de exemplo: chamado hoje, há dois dias, já liberado para o time e um de antes da aba. */
const HORA = 3_600_000;
const ha = (horas: number) => new Date(Date.now() - horas * HORA).toISOString();

const chamados: Chamado[] = [
  {
    chave: "5511900000003", ref: "p6187", em: ha(73), primeiraEm: ha(98),
    item: {
      fonte: "escada", tipo: null, ocorrencia: null, cliente: "Cliente Exemplo Três", telefone: "5511900000003", titulo: "Escada do casal",
      motivo: "Comprou aliança de namoro há 7 meses e não comprou de noivado nem de casamento. Aros 17 e 20.",
      frase: "Oi, Cliente! Aqui é Vendedor da JK Alianças. Vocês levaram as alianças de namoro com a gente em maio. Como estão?",
    },
  },
  {
    chave: "5511900000002", ref: "l00000000-0000-4000-8000-000000000002", em: ha(26), primeiraEm: ha(26),
    item: {
      fonte: "contato_sem_compra", tipo: null, ocorrencia: null, cliente: "Cliente Exemplo Dois", telefone: "5511900000002", titulo: "Contato sem compra, toque 1 de 3",
      motivo: "Deixou o contato no pop-up da loja há 3 dias, procurando alianças de casamento (campanha Black Friday). Não comprou.",
      frase: "Oi, Cliente! Aqui é Vendedor da JK Alianças. Vi que você deixou o seu contato no nosso site. Posso te ajudar a escolher?",
    },
  },
  {
    chave: "5511900000001", ref: "p10850", em: ha(1), primeiraEm: ha(1),
    item: {
      fonte: "oportunidade", tipo: "aniversario_namoro", ocorrencia: "2026-12-02", cliente: "Cliente Exemplo Um", telefone: "5511900000001", titulo: "Aniversário de namoro",
      motivo: "A aliança foi gravada com 02/12/2024. Pode ser o aniversário de namoro, de 2 anos.",
      frase: "Oi, Cliente! Aqui é Vendedor da JK Alianças. Hoje é a data de vocês! Se quiser comemorar com um presente, posso te ajudar.",
    },
  },
];

const demo: Demo = {
  caminho: "/admin/oportunidades",
  desenho: () => (
    <TelaDeOportunidades
      aba="chamei"
      chamei={chamados.length}
      chamados={chamados}
      registrar={async () => {
        "use server";
        return { ok: true as const, id: 99 };
      }}
      soltar={async () => {
        "use server";
        return { ok: true as const };
      }}
    />
  ),
};
export default demo;
