/**
 * Lê a cravação, a gravação de modelo e a torção de cada peça pela IA (cartão 135) e grava em
 * `produto_cravacao` como "a confirmar". Quem confere é a diretoria, na Margem.
 *
 *   npm run margem:cravacao                 lê o que ainda não foi lido
 *   npm run margem:cravacao -- --simular    só mostra, não grava
 *   npm run margem:cravacao -- --de-novo    relê o que a IA já leu (nunca o que uma pessoa conferiu)
 *   npm run margem:cravacao -- --so=1817,1403
 *
 * Lê `.env.local`. Manda à OpenAI só o nome, a descrição da loja e o endereço da foto do produto.
 */
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { createClient } from "@supabase/supabase-js";
import OpenAI from "openai";
import { ESQUEMA, INSTRUCAO, lerRespostaDaIa, textoDaDescricao, valeLer } from "../src/lib/margem/cravacao-ia.ts";

const env: Record<string, string | undefined> = { ...process.env };
const arq = resolve(process.cwd(), ".env.local");
if (existsSync(arq)) for (const l of readFileSync(arq, "utf8").split(/\r?\n/)) {
  const m = /^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/.exec(l);
  if (m && !env[m[1]]) env[m[1]] = m[2].replace(/^["']|["']$/g, "");
}
const simular = process.argv.includes("--simular");
const deNovo = process.argv.includes("--de-novo");
const so = (process.argv.find((a) => a.startsWith("--so="))?.slice(5) ?? "").split(",").map((s) => s.trim()).filter(Boolean);
const db = createClient(env.NEXT_PUBLIC_SUPABASE_URL!, env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false } });
const ia = new OpenAI({ apiKey: env.OPENAI_API_KEY });

// O banco entrega no máximo 1.000 linhas por pedido: a lista vem em páginas (a primeira rodada perdeu umas 170 peças).
const produtos: { tray_id: string; name: string; main_image_url: string | null }[] = [];
for (let de = 0; ; de += 1000) {
  let q = db.from("products").select("tray_id, name, main_image_url").eq("is_active", true).order("tray_id");
  if (so.length) q = q.in("tray_id", so);
  const { data, error } = await q.range(de, de + 999);
  if (error) throw new Error(error.message);
  produtos.push(...(data ?? []));
  if (!data || data.length < 1000) break;
}
const ids = (produtos ?? []).map((p) => String(p.tray_id));
// Em lotes de 200 códigos: a lista inteira num pedido só passa do tamanho de endereço que a API aceita.
const detalhes: { tray_id: string; descricao_html: string | null }[] = [];
const jaLidos: { tray_id: string; fonte: string; confirmado_em: string | null }[] = [];
for (let i = 0; i < ids.length; i += 200) {
  const lote = ids.slice(i, i + 200);
  const [d, j] = await Promise.all([
    db.from("catalogo_detalhes").select("tray_id, descricao_html").in("tray_id", lote),
    db.from("produto_cravacao").select("tray_id, fonte, confirmado_em").in("tray_id", lote),
  ]);
  if (d.error || j.error) throw new Error((d.error ?? j.error)!.message);
  detalhes.push(...(d.data ?? []));
  jaLidos.push(...(j.data ?? []));
}
const descr = new Map(detalhes.map((d) => [String(d.tray_id), textoDaDescricao(d.descricao_html)]));
const lido = new Map(jaLidos.map((d) => [String(d.tray_id), d]));

const fila = produtos.filter((p) => {
  const j = lido.get(String(p.tray_id));
  if (j && (j.confirmado_em || j.fonte === "pessoa")) return false;
  if (j && !deNovo && !so.length) return false;
  return valeLer(p.name, descr.get(String(p.tray_id)) ?? "");
});
console.log(`${simular ? "SÓ MOSTRA, nada é gravado. " : ""}${fila.length} produtos para ler.`);

let feitos = 0, falhas = 0;
for (const p of fila) {
  const texto = `Produto: ${p.name}\n\nDescrição da loja:\n${(descr.get(String(p.tray_id)) || "(sem descrição)").slice(0, 3500)}`;
  try {
    const content: OpenAI.Chat.Completions.ChatCompletionContentPart[] = [{ type: "text", text: texto }];
    if (p.main_image_url) content.push({ type: "image_url", image_url: { url: p.main_image_url, detail: "high" } });
    const r = await ia.chat.completions.create({
      model: "gpt-5-mini",
      reasoning_effort: "low",
      max_completion_tokens: 2500,
      messages: [{ role: "system", content: INSTRUCAO }, { role: "user", content }],
      response_format: { type: "json_schema", json_schema: { name: "cravacao", strict: true, schema: ESQUEMA as unknown as Record<string, unknown> } },
    });
    const res = lerRespostaDaIa(JSON.parse(r.choices[0]?.message?.content ?? "{}"));
    feitos++;
    console.log(`${p.tray_id} | ${res.pedras_pequenas} pequenas, ${res.pedras_grandes} grandes, laser ${res.gravacao_laser}, manual ${res.gravacao_manual}${res.torcida ? ", torcida" : ""} | ${p.name.slice(0, 60)}`);
    if (!simular) {
      const { error: e } = await db.from("produto_cravacao").upsert({ tray_id: String(p.tray_id), ...res, fonte: "ia", lido_em: new Date().toISOString() });
      if (e) throw new Error(e.message);
    }
  } catch (e) {
    falhas++;
    console.log(`${p.tray_id} | FALHOU: ${e instanceof Error ? e.message : e}`);
  }
}
console.log(`\nLidos ${feitos}, falhas ${falhas}.`);
process.exit(0);
