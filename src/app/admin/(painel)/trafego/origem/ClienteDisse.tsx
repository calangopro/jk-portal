import { NOME_DA_CHEGADA, type CanalDeChegada } from "@/lib/origem/chegada";
import { cruzarRespostas, type RespostaDoPedido } from "@/lib/origem/respostas";

/**
 * "O que o cliente disse" (cartão 118): a resposta da página de obrigado ao
 * lado do canal que a UTM deu ao mesmo pedido. É onde aparece o que a UTM não
 * vê: "disse Instagram, a UTM deu busca do Google" é o anúncio que fez a
 * pessoa procurar a JK.
 */

const nomeDoCanal = (c: string) => (c === "sem_canal" ? "sem chegada anotada" : (NOME_DA_CHEGADA[c as CanalDeChegada] ?? c));

export function ClienteDisse({ respostas }: { respostas: RespostaDoPedido[] | null }) {
  if (respostas === null) return null;
  const linhas = cruzarRespostas(respostas);
  return (
    <section aria-label="O que o cliente disse" className="glass mt-5 rounded-[18px] p-4 sm:p-5">
      <p className="eyebrow">O que o cliente disse</p>
      <p className="mt-2 max-w-3xl text-xs leading-relaxed text-muted">
        Na página de obrigado da loja, uma pergunta de um toque: &ldquo;Onde você conheceu a JK Alianças?&rdquo;. A UTM só vê o clique
        feito no mesmo navegador da compra; a resposta vê o resto, como quem viu o anúncio no Instagram e comprou pela busca do Google.
        A resposta é lembrança e a UTM é rastro: as duas juntas dizem mais que cada uma sozinha.
      </p>
      {linhas.length === 0 ? (
        <p className="mt-3 text-sm text-muted">Nenhuma resposta no período ainda. A pergunta começou a aparecer em 30/11/2026.</p>
      ) : (
        <ul className="mt-3 divide-y divide-ink/[0.07]">
          {linhas.map((l) => (
            <li key={l.resposta} className="grid grid-cols-1 gap-1 py-2.5 sm:grid-cols-[10rem_1fr] sm:gap-3">
              <p className="text-sm font-semibold text-ink">{l.nome}</p>
              <p className="numeros min-w-0 text-sm text-ink">
                {l.pedidos} {l.pedidos === 1 ? "pedido" : "pedidos"}, {l.pagos} {l.pagos === 1 ? "pago" : "pagos"}
                {l.batem !== null ? (
                  <span className="block text-xs text-muted">
                    A UTM concorda em {l.batem} de {l.pedidos}
                    {l.utmMaisComum ? `. Nos outros, a UTM deu mais ${nomeDoCanal(l.utmMaisComum.canal)} (${l.utmMaisComum.pedidos})` : ""}.
                  </span>
                ) : null}
              </p>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
