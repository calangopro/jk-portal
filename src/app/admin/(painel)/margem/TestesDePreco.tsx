import Link from "next/link";
import { FlaskConical } from "lucide-react";
import { porcento, reais } from "@/lib/margem/calculo";
import type { TestesDePreco as Dados, TesteDoProduto } from "@/lib/precos/dados";
import { REGRAS_DO_TESTE, conversaoDoMes, diasDoMes, precoDoMes, type TipoDeProposta } from "@/lib/precos/testes";

/**
 * O antes e depois de preço dos 25 que mais vendem e o teste proposto para
 * cada um (cartão 112). Só desenha: a conta é `lib/precos/testes.ts` e a
 * leitura, `lib/precos/dados.ts`.
 */

const NOME_DA_PROPOSTA: Record<TipoDeProposta, string> = {
  lancar_custo: "Lançar o custo antes",
  subir_ate_minima: "Subir rumo à margem mínima",
  voltar: "Testar voltar o preço",
  baixar: "Testar baixar 5%",
  subir: "Testar subir 5%",
};

const NOME_DO_MES = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
const mesCurto = (m: string) => `${NOME_DO_MES[Number(m.slice(5, 7)) - 1]}/${m.slice(2, 4)}`;
const dia = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}`;
const sinal = (f: number | null) => (f === null ? "sem dado" : `${f > 0 ? "+" : ""}${porcento(f, 0)}`);
const corDaVariacao = (f: number | null, bomSeSobe = true) =>
  f === null || Math.abs(f) < 0.05 ? "text-muted" : (f > 0) === bomSeSobe ? "text-emerald-800" : "text-wine";

export function TestesDePreco({ dados, hoje }: { dados: Dados; hoje: string }) {
  return (
    <section id="testes-de-preco" className="glass mt-6 scroll-mt-24 rounded-[20px] p-5" aria-labelledby="testes-titulo">
      <h2 id="testes-titulo" className="flex items-center gap-2 text-sm font-semibold text-ink">
        <FlaskConical size={16} className="text-[var(--setor)]" aria-hidden /> Teste de preço: os {dados.produtos.length} que mais vendem
      </h2>
      <p className="mt-1 max-w-3xl text-sm leading-relaxed text-muted">
        Para cada peça, a venda dos últimos seis meses com o preço pago nos pedidos, a conversão (peças pagas por visualização do produto no site) e o
        teste que vale a pena. O antes e depois mostra o que aconteceu quando o preço mudou, mas não separa o efeito da campanha, do anúncio e da época
        do ano: leia como pista, não como prova.
      </p>
      <details className="mt-3 max-w-3xl rounded-[12px] bg-surface/70 px-3.5 py-2.5 text-sm text-ink">
        <summary className="cursor-pointer font-semibold">Como fazer o teste</summary>
        <ol className="mt-2 list-decimal space-y-1 pl-5 text-muted">
          <li>Escolha uma peça por vez e mude o preço pelo Editar na loja, em Produtos, para o preço do teste.</li>
          <li>Deixe o preço novo {REGRAS_DO_TESTE.dias} dias, sem campanha de desconto em cima e sem mudar o anúncio da peça.</li>
          <li>
            O painel guarda o preço de cada dia desde {dados.retratoDesde ? dia(dados.retratoDesde) : "a primeira sincronização"} e, passados os{" "}
            {REGRAS_DO_TESTE.dias} dias, mostra aqui se sobrou mais ou menos por dia do que nos {REGRAS_DO_TESTE.dias} dias de antes.
          </li>
          <li>Ficou melhor, mantenha. Ficou pior, volte o preço. Ficou igual, o preço mais alto ganha.</li>
        </ol>
      </details>
      {dados.ga4 ? <p className="mt-3 text-xs text-amber-900">Sem a conversão agora: {dados.ga4}</p> : null}
      {dados.produtos.length === 0 ? (
        <p className="mt-4 text-sm text-muted">Nenhuma peça vendeu nos últimos 90 dias.</p>
      ) : (
        <ul className="mt-4 divide-y divide-border/60 rounded-[14px] border border-border/60 bg-white/60">
          {dados.produtos.map((p) => (
            <Linha key={p.codigo} p={p} meses={dados.meses} hoje={hoje} />
          ))}
        </ul>
      )}
    </section>
  );
}

function Linha({ p, meses, hoje }: { p: TesteDoProduto; meses: string[]; hoje: string }) {
  const pr = p.proposta;
  const passo = pr.preco !== null && p.precoHoje ? pr.preco / p.precoHoje - 1 : null;
  return (
    <li>
      <details className="group">
        <summary className="flex cursor-pointer list-none flex-wrap items-start gap-x-4 gap-y-1 px-4 py-3 hover:bg-white/60">
          <span className="min-w-0 flex-1 basis-60">
            <span className="block break-words text-sm font-medium text-ink">{p.nome}</span>
            <span className="text-xs text-muted">
              Cód. {p.codigo} · {p.vendidos90.toLocaleString("pt-BR")} vendidos em 90 dias · hoje {p.precoHoje !== null ? reais(p.precoHoje) : "sem preço"}
              {p.margem !== null ? ` · margem ${porcento(p.margem, 0)}` : " · sem custo"}
            </span>
          </span>
          <span className="shrink-0 text-right text-xs">
            <span className="block font-semibold text-ink">{NOME_DA_PROPOSTA[pr.tipo]}</span>
            {pr.preco !== null ? (
              <span className="text-muted">
                para {reais(pr.preco)}
                {passo !== null ? ` (${sinal(passo)})` : ""}
              </span>
            ) : null}
          </span>
        </summary>
        <div className="space-y-3 px-4 pb-4 text-xs text-ink">
          <p className="text-muted">{pr.porque}</p>
          {pr.tipo === "lancar_custo" ? (
            <p>
              <Link href={`/admin/produtos?p=${p.codigo}`} className="font-semibold text-brand-nav hover:underline">
                Abrir a peça em Produtos
              </Link>
            </p>
          ) : null}
          <div className="overflow-x-auto">
            <table className="w-full min-w-[30rem] text-left">
              <caption className="sr-only">Venda por mês de {p.nome}</caption>
              <thead className="text-muted">
                <tr>
                  <th scope="col" className="py-1 pr-3 font-medium">Mês</th>
                  <th scope="col" className="py-1 pr-3 text-right font-medium">Preço pago</th>
                  <th scope="col" className="py-1 pr-3 text-right font-medium">Peças</th>
                  <th scope="col" className="py-1 pr-3 text-right font-medium">Por dia</th>
                  <th scope="col" className="py-1 pr-3 text-right font-medium">Visualizações</th>
                  <th scope="col" className="py-1 text-right font-medium">Conversão</th>
                </tr>
              </thead>
              <tbody className="numeros">
                {p.meses.map((m) => {
                  const preco = precoDoMes(m);
                  const conv = conversaoDoMes(m);
                  return (
                    <tr key={m.mes} className="border-t border-border/40">
                      <th scope="row" className="py-1 pr-3 font-medium">{mesCurto(m.mes)}{m.mes === meses[meses.length - 1] ? " (até hoje)" : ""}</th>
                      <td className="py-1 pr-3 text-right">{preco !== null ? reais(preco) : "sem venda"}</td>
                      <td className="py-1 pr-3 text-right">{m.pecas}</td>
                      <td className="py-1 pr-3 text-right">{(m.pecas / diasDoMes(m.mes, hoje)).toLocaleString("pt-BR", { maximumFractionDigits: 1 })}</td>
                      <td className="py-1 pr-3 text-right">{m.visualizacoes === null ? "sem dado" : m.visualizacoes.toLocaleString("pt-BR")}</td>
                      <td className="py-1 text-right">{conv === null ? "sem dado" : porcento(conv, 1)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {p.mudanca ? (
            <p>
              <span className="font-semibold">Última troca de preço:</span> de {mesCurto(p.mudanca.de)} para {mesCurto(p.mudanca.para)}, o preço pago foi de{" "}
              {reais(p.mudanca.precoAntes)} para {reais(p.mudanca.precoDepois)} ({sinal(p.mudanca.variacaoPreco)}); a venda por dia{" "}
              <span className={corDaVariacao(p.mudanca.variacaoVenda)}>{sinal(p.mudanca.variacaoVenda)}</span> e a conversão{" "}
              <span className={corDaVariacao(p.mudanca.variacaoConversao)}>{sinal(p.mudanca.variacaoConversao)}</span>.
            </p>
          ) : (
            <p className="text-muted">Sem troca de preço de 5% ou mais entre dois meses seguidos com venda.</p>
          )}
          {p.troca ? (
            <p>
              <span className="font-semibold">No retrato diário:</span> em {dia(p.troca.dia)} o preço foi de {reais(p.troca.precoAntes)} para{" "}
              {reais(p.troca.precoDepois)}. Peças por dia: {p.troca.pecasPorDiaAntes.toLocaleString("pt-BR", { maximumFractionDigits: 2 })} nos{" "}
              {p.troca.diasAntes} dias antes, {p.troca.pecasPorDiaDepois.toLocaleString("pt-BR", { maximumFractionDigits: 2 })} nos {p.troca.diasDepois} dias depois.{" "}
              {p.resultado ? (
                <span className={p.resultado.veredito === "melhor" ? "text-emerald-800" : p.resultado.veredito === "pior" ? "text-wine" : "text-muted"}>
                  {p.resultado.regua === "sobra" ? "O que sobra por dia" : "A receita por dia"} ficou{" "}
                  {p.resultado.veredito === "melhor" ? "melhor" : p.resultado.veredito === "pior" ? "pior" : "igual"} ({sinal(p.resultado.variacao)}).
                </span>
              ) : (
                <span className="text-muted">O teste ainda não completou {REGRAS_DO_TESTE.dias} dias.</span>
              )}
            </p>
          ) : null}
        </div>
      </details>
    </li>
  );
}
