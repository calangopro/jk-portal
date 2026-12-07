/**
 * Confere na Tray, pedido por pedido, os pedidos PAGOS que o painel ainda tem
 * como "A ENVIAR" ou "A RETIRAR".
 *
 *   npm run vendas:conferir-envios              só compara, não grava
 *   npm run vendas:conferir-envios -- --gravar  grava o status de agora da loja
 *
 * POR QUE EXISTE. A rotina (`/api/cron/pedidos-da-tray`) anda pela lista de
 * pedidos ALTERADOS, e a lista não mostra pedido fechado há mais de uns três
 * meses. Pedido antigo que mudou de status na loja depois disso pode ter
 * ficado com o status velho aqui, e é ele que enche a fila da fábrica de coisa
 * antiga. O pedido responde quando pedido pelo número, então este script
 * pergunta um a um.
 *
 * Grava pelo MESMO conversor e pela MESMA função da rotina
 * (`importar_pedidos_tray`). Lê `.env.local` e não imprime token nem dado de
 * cliente: só contagens e números de pedido.
 */
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { createClient } from "@supabase/supabase-js";
import { pedidoDaApi } from "../src/lib/vendas/tray-api.ts";
import { situacaoDoStatus } from "../src/lib/vendas/tray-csv.ts";

const LOJA = "1305187";
const DOMINIOS_DA_TRAY = [".commercesuite.com.br", ".corpsuite.com.br"];
const PAUSA_MS = 400;
const gravar = process.argv.includes("--gravar");
const esperar = (ms: number) => new Promise((r) => setTimeout(r, ms));

const env: Record<string, string | undefined> = { ...process.env };
const caminho = resolve(process.cwd(), ".env.local");
if (existsSync(caminho)) for (const l of readFileSync(caminho, "utf8").split(/\r?\n/)) {
  const m = /^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/.exec(l);
  if (m && !env[m[1]]) env[m[1]] = m[2].replace(/^["']|["']$/g, "");
}
const db = createClient(env.NEXT_PUBLIC_SUPABASE_URL!, env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false } });

async function credencial() {
  const { data } = await db.from("integration_tokens").select("access_token, meta").eq("provider", "tray_loja").maybeSingle();
  const meta = (data?.meta ?? {}) as { api_address?: string; store?: string };
  const api = (meta.api_address ?? "").replace(/\/+$/, "");
  const host = (() => { try { return new URL(api).host; } catch { return ""; } })();
  if (meta.store !== LOJA || !DOMINIOS_DA_TRAY.some((d) => host.endsWith(d)) || !data?.access_token) throw new Error("A loja da JK não está autorizada.");
  return { api, token: data.access_token as string };
}
let cred = await credencial();

async function pedir(id: number): Promise<Record<string, unknown> | null | "erro"> {
  for (let t = 0; t < 5; t++) {
    await esperar(PAUSA_MS);
    let r: Response;
    try { r = await fetch(`${cred.api}/orders/${id}/complete?access_token=${cred.token}`); } catch { await esperar(5000); continue; }
    if (r.status === 200) { const j = (await r.json().catch(() => null)) as { Order?: Record<string, unknown> } | null; return j ? (j.Order ?? j) : "erro"; }
    if (r.status === 404) return null;
    if (r.status === 401) { if (t > 0) await esperar(60_000); cred = await credencial(); continue; }
    await esperar(r.status === 429 ? 45_000 : 5000);
  }
  return "erro";
}

const hoje = new Date().toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });
const dias = (d: string) => Math.round((Date.parse(`${hoje}T12:00:00Z`) - Date.parse(`${d}T12:00:00Z`)) / 86_400_000);
const faixa = (n: number) => (n <= 15 ? "até 15 dias" : n <= 30 ? "16 a 30 dias" : n <= 60 ? "31 a 60 dias" : "mais de 60 dias");
const tipo = (f: string | null) => (/retir/i.test(f ?? "") ? "retirada" : /moto/i.test(f ?? "") ? "motoboy" : "correios/envio");

const { data: alvo, error } = await db.from("tray_pedidos").select("pedido, dia, status, frete_tipo").eq("situacao", "pago").in("status", ["A ENVIAR", "A RETIRAR"]).order("pedido");
if (error) throw new Error(error.message);
console.log(`${gravar ? "" : "SÓ COMPARA, nada é gravado. "}${alvo!.length} pedidos pagos como "A ENVIAR" ou "A RETIRAR" no painel. Perguntando à loja, um a um...`);

const tabela = new Map<string, Map<string, number>>();
const conta = (linha: string, coluna: string) => { const m = tabela.get(linha) ?? new Map(); m.set(coluna, (m.get(coluna) ?? 0) + 1); tabela.set(linha, m); };
const mudaram: ReturnType<typeof pedidoDaApi>[] = [];
const erros: number[] = [];
let feitos = 0;
for (const p of alvo!) {
  const cru = await pedir(Number(p.pedido));
  feitos++;
  if (feitos % 100 === 0) console.log(`  ${feitos} de ${alvo!.length}`);
  const linha = `${tipo(p.frete_tipo)}, ${faixa(dias(p.dia))}`;
  if (cru === "erro" || cru === null) { erros.push(Number(p.pedido)); conta(linha, "não deu para ler"); continue; }
  const novo = pedidoDaApi(cru, situacaoDoStatus);
  if (!novo) { erros.push(Number(p.pedido)); conta(linha, "não deu para ler"); continue; }
  const st = String(novo.status ?? "").toUpperCase();
  conta(linha, st === String(p.status).toUpperCase() ? `igual (${st})` : `na loja: ${st}${novo.envio_codigo ? " com rastreio" : ""}`);
  if (st !== String(p.status).toUpperCase()) mudaram.push(novo);
}

console.log("\nO que a loja diz de cada grupo:");
for (const [linha, m] of [...tabela].sort()) console.log(`  ${linha}: ${[...m].map(([k, n]) => `${n} ${k}`).join("; ")}`);
console.log(`\nCom status diferente na loja: ${mudaram.length}. Não deu para ler: ${erros.length}${erros.length ? ` (${erros.slice(0, 20).join(", ")})` : ""}.`);

if (gravar && mudaram.length) {
  for (let i = 0; i < mudaram.length; i += 100) {
    const { data, error: e } = await db.rpc("importar_pedidos_tray", { p_pedidos: mudaram.slice(i, i + 100) });
    if (e) throw new Error(`A gravação falhou: ${e.message}`);
    console.log(`Gravados: ${JSON.stringify(data)}`);
  }
}
process.exit(0);
