import "server-only";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import {
  ESTADOS, OBJETIVOS, ESTILOS, LIMITE_DO_ARQUIVO, MAX_ARQUIVOS, PROPORCOES, TIPOS, TIPOS_DE_ARQUIVO, contar, duracaoLegivel, tamanhoLegivel,
  type Proporcao,
} from "@/lib/trafego/criativos";
import {
  BALDE, decidirCriativo, editarFicha, gravarCriativo, lerCriativos, marcarNoGerenciador, prepararArquivos, type Criativo,
} from "@/lib/trafego/criativos-dados";
import { falhar, operacao, type Contexto } from "../tipos";
import { id, painel, quando } from "./apoio";
import { baixarDeFora } from "./midia";

/**
 * Criativos para aprovar (cartão 142) pelo conector (cartão 148): o pedido foi
 * aprovar e recusar pelo Claude sem abrir o navegador.
 *
 * Tudo chama o MESMO núcleo da tela (`lib/trafego/criativos-dados.ts`): a
 * conferência da ficha, a recusa que exige o porquê e o que melhorar, os
 * arquivos só na pasta da peça do balde privado. A área `trafego` vale aqui
 * como na tela, e aprovar e recusar continuam sendo só da diretoria.
 *
 * Decidir é PERIGOSA de propósito: o Claude não aprova por conta própria,
 * só depois de a pessoa dizer, nesta conversa, o que decidiu.
 */

async function exigirArea(ctx: Contexto): Promise<void> {
  const { data } = await ctx.db.from("acessos_por_papel").select("liberado").eq("papel", ctx.quem.papel).eq("area", "trafego").maybeSingle();
  if (!data?.liberado) falhar(`Os criativos de tráfego não estão liberados para o seu perfil (${ctx.quem.papel}). Peça a um administrador.`, 403);
}

const atualizar = () => revalidatePath("/admin/trafego/criativos");
const tela = (ctx: Contexto, _idDoCriativo?: string) => painel(ctx, "/trafego/criativos");

const ESTADO = z.enum(ESTADOS.map((e) => e.id) as ["para_aprovar", "aprovado", "recusado", "arquivado"]);
const PROPORCAO = z.enum(PROPORCOES.map((p) => p.id) as ["9x16", "4x5", "1x1", "16x9"]);

const camposDaFicha = {
  titulo: z.string().min(3).max(120).describe("O nome da peça."),
  objetivo: z.enum(OBJETIVOS.map((o) => o.id) as ["vendas", "remarketing", "alcance", "mensagens", "engajamento"]),
  estilo: z.enum(ESTILOS.map((e) => e.id) as ["produzido", "organico"]),
  motivo: z.string().min(3).max(1000).describe("A ideia da peça, a dúvida que ela responde, para quem é."),
  produto: z.string().max(160).optional(),
  link: z.string().max(500).optional().describe("https://..."),
  texto_principal: z.string().max(2000).optional().describe("O texto do anúncio."),
  titulo_anuncio: z.string().max(120).optional(),
  fala: z.string().max(3000).optional().describe("A narração ou o texto falado, por extenso."),
};

type CamposDaFicha = { titulo: string; objetivo: string; estilo: string; motivo: string; produto?: string; link?: string; texto_principal?: string; titulo_anuncio?: string; fala?: string };

const fichaParaNucleo = (f: CamposDaFicha, tipo?: string): Record<string, unknown> => ({
  titulo: f.titulo,
  tipo,
  objetivo: f.objetivo,
  estilo: f.estilo,
  motivo: f.motivo,
  produto: f.produto ?? "",
  link: f.link ?? "",
  textoPrincipal: f.texto_principal ?? "",
  tituloAnuncio: f.titulo_anuncio ?? "",
  fala: f.fala ?? "",
});

const resumo = (c: Criativo, ctx: Contexto) => ({
  id: c.id,
  titulo: c.titulo,
  estado: c.estado,
  tipo: c.tipo,
  objetivo: c.objetivo,
  estilo: c.estilo,
  produto: c.produto || null,
  proporcoes: [...new Set(c.arquivos.map((a) => a.proporcao))],
  duracao: duracaoLegivel(c.arquivos.find((a) => a.duracao)?.duracao ?? null) || null,
  enviado_por: c.criadoPor,
  enviado_em: quando(c.criadoEm),
  decidido_por: c.decididoPor,
  decidido_em: quando(c.decididoEm),
  no_gerenciador: Boolean(c.noGerenciadorEm),
  versao_nova_de: c.substituiTitulo,
  ja_tem_versao_nova: Boolean(c.substituidaPor),
  painel: tela(ctx, c.id),
});

const completo = (c: Criativo, ctx: Contexto) => ({
  ...resumo(c, ctx),
  motivo: c.motivo,
  link: c.link || null,
  texto_principal: c.textoPrincipal || null,
  titulo_anuncio: c.tituloAnuncio || null,
  fala: c.fala || null,
  nota_da_aprovacao: c.nota || null,
  recusa: c.estado === "recusado" ? { motivo: c.recusaMotivo, melhorar: c.recusaMelhorar } : null,
  substitui: c.substitui,
  substituida_por: c.substituidaPor,
  no_gerenciador_por: c.noGerenciadorPor,
  origem: c.origem,
  arquivos: c.arquivos.map((a) => ({
    proporcao: a.proporcao,
    ordem: a.ordem,
    tipo: a.mime,
    tamanho: tamanhoLegivel(a.tamanho),
    duracao: duracaoLegivel(a.duracao) || null,
    assistir: a.url,
    baixar: a.baixar,
    capa: a.capaUrl,
  })),
});

async function acharCriativo(ctx: Contexto, idDoCriativo: string): Promise<Criativo> {
  const { criativos, erro } = await lerCriativos(ctx.db, { comArquivados: true });
  if (erro) falhar(erro, 500);
  const c = criativos.find((x) => x.id === idDoCriativo);
  if (!c) falhar("Peça não encontrada. Use o id que criativos.listar devolve.", 404);
  return c!;
}

const conferido = <T extends { ok: boolean }>(r: T): T => {
  if (!r.ok) falhar((r as unknown as { erro: string }).erro);
  return r;
};

const tipoPeloMime = (mime: string) => (mime.startsWith("video/") ? "video" : "imagem");

export const OPERACOES_CRIATIVOS = [
  operacao({
    nome: "criativos.listar",
    resumo: "Os criativos de anúncio por estado: para aprovar (o mais antigo primeiro), pode usar (aprovados), recusados e arquivados, com a contagem de cada um.",
    detalhe: "Só lê. Para a ficha inteira, os links para assistir e baixar e o motivo da recusa, use criativos.ver.",
    entrada: z.object({
      estado: ESTADO.optional().describe("Só um estado. Sem ele: para aprovar, aprovados e recusados."),
      busca: z.string().max(100).optional().describe("Parte do título, do produto ou do motivo."),
    }),
    retorno: "{ contagem: { para_aprovar, aprovado, recusado, arquivado }, criativos: Array<{ id, titulo, estado, tipo, objetivo, estilo, produto, proporcoes, duracao, enviado_por, enviado_em, decidido_por, decidido_em, no_gerenciador, versao_nova_de, ja_tem_versao_nova, painel }>, painel }",
    risco: "leitura",
    async executar(a, ctx) {
      await exigirArea(ctx);
      const { criativos, erro } = await lerCriativos(ctx.db, { comArquivados: a.estado === "arquivado" });
      if (erro) falhar(erro, 500);
      const termo = (a.busca ?? "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
      const casa = (c: Criativo) =>
        !termo || `${c.titulo} ${c.produto} ${c.motivo}`.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").includes(termo);
      const lista = criativos.filter((c) => (a.estado ? c.estado === a.estado : c.estado !== "arquivado") && casa(c));
      return { contagem: contar(criativos), criativos: lista.map((c) => resumo(c, ctx)), painel: tela(ctx) };
    },
  }),
  operacao({
    nome: "criativos.ver",
    resumo: "Uma peça inteira: a ficha (motivo, texto do anúncio, título, narração, link), a decisão, a recusa e os arquivos com link para assistir, baixar e a capa (valem 2 horas).",
    detalhe: "Mostre à pessoa os links de assistir antes de ela decidir. Se a peça é versão nova de uma recusada, `substitui` traz o id da anterior: leia a recusa dela com criativos.ver para conferir se o que foi pedido mudou.",
    entrada: z.object({ id }),
    retorno: "{ id, titulo, estado, tipo, objetivo, estilo, produto, motivo, link, texto_principal, titulo_anuncio, fala, nota_da_aprovacao, recusa: { motivo, melhorar } | null, substitui, substituida_por, arquivos: Array<{ proporcao, ordem, tipo, tamanho, duracao, assistir, baixar, capa }>, painel, ... }",
    risco: "leitura",
    async executar(a, ctx) {
      await exigirArea(ctx);
      return completo(await acharCriativo(ctx, a.id), ctx);
    },
  }),
  operacao({
    nome: "criativos.decidir",
    resumo: "Aprova, recusa, arquiva ou devolve para aprovação uma peça. Só diretoria. Recusar exige o porquê e o que melhorar.",
    detalhe:
      "Use SÓ com a decisão dita pela pessoa nesta conversa, nunca por conta própria: aprovar é decisão de gente. " +
      "aprovado: a peça vai para a fila do que o tráfego pode subir (nota opcional). recusado: motivo e melhorar obrigatórios, é o que a próxima versão vai ler. " +
      "arquivado: sai das listas. para_aprovar: desfaz a decisão. Em lote, liste as peças e a decisão de cada uma e peça um sim só.",
    entrada: z.object({
      id,
      decisao: z.enum(["aprovado", "recusado", "arquivado", "para_aprovar"]),
      nota: z.string().max(1000).optional().describe("Só na aprovação: um recado para o tráfego (ex.: 'subir só no remarketing')."),
      motivo: z.string().max(1000).optional().describe("Na recusa: por que foi recusada."),
      melhorar: z.string().max(1000).optional().describe("Na recusa: o que melhorar ou mudar na próxima versão."),
    }),
    retorno: "{ ok: true, id, titulo, estado, painel }",
    risco: "perigosa",
    soAdmin: true,
    async executar(a, ctx) {
      await exigirArea(ctx);
      const antes = await acharCriativo(ctx, a.id);
      conferido(await decidirCriativo(ctx.db, ctx.quem.id, a.id, { estado: a.decisao, nota: a.nota, motivo: a.motivo, melhorar: a.melhorar }));
      atualizar();
      return { ok: true, id: a.id, titulo: antes.titulo, estado: a.decisao, antes: antes.estado, painel: tela(ctx, a.id) };
    },
  }),
  operacao({
    nome: "criativos.editar_ficha",
    resumo: "Muda a ficha de uma peça que ainda espera aprovação (título, objetivo, estilo, motivo, produto, link, texto, título do anúncio, narração). Mande a ficha inteira.",
    detalhe: "Depois de decidida, a ficha fica como foi decidida: para mudar, recuse e mande versão nova. Travessão vira vírgula.",
    entrada: z.object({ id, ...camposDaFicha }),
    retorno: "{ ok: true, id, painel }",
    risco: "escrita",
    async executar(a, ctx) {
      await exigirArea(ctx);
      const atual = await acharCriativo(ctx, a.id);
      conferido(await editarFicha(ctx.db, a.id, fichaParaNucleo(a, atual.tipo)));
      atualizar();
      return { ok: true, id: a.id, painel: tela(ctx, a.id) };
    },
  }),
  operacao({
    nome: "criativos.no_gerenciador",
    resumo: "Marca (ou desmarca) que a peça aprovada já foi subida no Gerenciador de Anúncios.",
    detalhe: "Não sobe nada no Meta: só anota que alguém subiu.",
    entrada: z.object({ id, sim: z.boolean().default(true) }),
    retorno: "{ ok: true, id, painel }",
    risco: "escrita",
    async executar(a, ctx) {
      await exigirArea(ctx);
      conferido(await marcarNoGerenciador(ctx.db, ctx.quem.id, a.id, a.sim));
      atualizar();
      return { ok: true, id: a.id, painel: tela(ctx, a.id) };
    },
  }),
  operacao({
    nome: "criativos.enviar",
    resumo: "Sobe uma peça nova para aprovar, baixando os arquivos de links https (vídeo MP4 ou MOV, imagem JPEG, PNG ou WebP, até 50 MB cada), com a ficha. Entra em 'para aprovar'.",
    detalhe:
      `Um arquivo por proporção (${PROPORCOES.map((p) => `${p.nome} ${p.onde}`).join(", ")}); carrossel leva de 2 a ${MAX_ARQUIVOS} imagens com ordem. ` +
      "Vídeo leva a duração em segundos e, se tiver, a capa (link de imagem). substitui: o id da peça recusada de que esta é a versão nova. " +
      "Para arquivo que está no seu computador (Claude Code), use criativos.preparar_envio e criativos.gravar. O link precisa responder direto, sem login.",
    entrada: z.object({
      tipo: z.enum(TIPOS.map((t) => t.id) as ["video", "imagem", "carrossel"]),
      ...camposDaFicha,
      arquivos: z
        .array(
          z.object({
            url: z.string().url(),
            proporcao: PROPORCAO,
            ordem: z.number().int().min(1).max(MAX_ARQUIVOS).optional(),
            duracao: z.number().positive().max(600).optional().describe("Segundos, só vídeo."),
            capa_url: z.string().url().optional().describe("Imagem de capa do vídeo."),
          }),
        )
        .min(1)
        .max(MAX_ARQUIVOS),
      substitui: id.optional(),
    }),
    retorno: "{ id, titulo, estado: 'para_aprovar', painel }",
    risco: "escrita",
    async executar(a, ctx) {
      await exigirArea(ctx);
      const novo = randomUUID();
      const enviados: { caminho: string; proporcao: Proporcao; mime: string; duracao: number | null; capa: string | null; ordem: number }[] = [];
      for (const arq of a.arquivos) {
        const ordem = arq.ordem ?? 1;
        const { bytes, tipo } = await baixarDeFora(arq.url, { aceita: (t) => Boolean(TIPOS_DE_ARQUIVO[t]), oQue: "vídeo ou imagem aceito", maximo: LIMITE_DO_ARQUIVO });
        if ((a.tipo === "video") !== (tipoPeloMime(tipo) === "video")) falhar(a.tipo === "video" ? "Peça de vídeo leva só vídeo." : "Imagem e carrossel levam só imagem.");
        const ext = TIPOS_DE_ARQUIVO[tipo];
        const caminho = `${novo}/${arq.proporcao}${ordem > 1 ? `-${ordem}` : ""}.${ext}`;
        const up = await ctx.db.storage.from(BALDE).upload(caminho, bytes, { contentType: tipo, upsert: true });
        if (up.error) falhar(`O armazenamento recusou o arquivo: ${up.error.message}`, 500);
        let capa: string | null = null;
        if (arq.capa_url) {
          const c = await baixarDeFora(arq.capa_url, { aceita: (t) => t.startsWith("image/") && Boolean(TIPOS_DE_ARQUIVO[t]), oQue: "imagem JPEG, PNG ou WebP", maximo: 10 * 1024 * 1024 });
          capa = `${novo}/capa-${arq.proporcao}${ordem > 1 ? `-${ordem}` : ""}.${TIPOS_DE_ARQUIVO[c.tipo]}`;
          const upc = await ctx.db.storage.from(BALDE).upload(capa, c.bytes, { contentType: c.tipo, upsert: true });
          if (upc.error) capa = null;
        }
        enviados.push({ caminho, proporcao: arq.proporcao, mime: tipo, duracao: arq.duracao ?? null, capa, ordem });
      }
      const r = await gravarCriativo(ctx.db, {
        id: novo,
        autor: ctx.quem.id,
        ficha: fichaParaNucleo(a, a.tipo),
        arquivos: enviados,
        substitui: a.substitui ?? null,
        origem: "claude",
      });
      if (!r.ok) {
        await ctx.db.storage.from(BALDE).remove(enviados.flatMap((e) => [e.caminho, ...(e.capa ? [e.capa] : [])]));
        falhar(r.erro);
      }
      atualizar();
      return { id: novo, titulo: a.titulo, estado: "para_aprovar", painel: tela(ctx, novo) };
    },
  }),
  operacao({
    nome: "criativos.preparar_envio",
    resumo: "Para subir arquivo que está no computador (Claude Code): devolve um id novo e um endereço assinado por arquivo, para mandar com PUT. Depois chame criativos.gravar.",
    detalhe:
      "Exemplo de envio: curl -X PUT -H 'content-type: video/mp4' -H 'x-upsert: true' --data-binary @arquivo.mp4 '<url_de_envio>'. " +
      "A capa do vídeo entra como outro item com tipo de imagem e a mesma proporção, com capa: true; ela não conta como arquivo da peça.",
    entrada: z.object({
      arquivos: z
        .array(
          z.object({
            mime: z.enum(Object.keys(TIPOS_DE_ARQUIVO) as [string, ...string[]]),
            tamanho: z.number().int().positive().max(LIMITE_DO_ARQUIVO).describe("Bytes."),
            proporcao: PROPORCAO,
            ordem: z.number().int().min(1).max(MAX_ARQUIVOS).optional(),
            capa: z.boolean().optional(),
          }),
        )
        .min(1)
        .max(MAX_ARQUIVOS * 2),
    }),
    retorno: "{ id: string, envios: Array<{ caminho, url_de_envio, cabecalhos, capa }>, proximo: string }",
    risco: "escrita",
    async executar(a, ctx) {
      await exigirArea(ctx);
      const novo = randomUUID();
      const pecas = a.arquivos.filter((x) => !x.capa);
      const r = conferido(await prepararArquivos(ctx.db, novo, pecas));
      const envios = r.ok ? r.envios.map((e) => ({ caminho: e.caminho, url_de_envio: e.urlDeEnvio, cabecalhos: e.cabecalhos, capa: false })) : [];
      for (const c of a.arquivos.filter((x) => x.capa)) {
        if (!c.mime.startsWith("image/")) falhar("A capa precisa ser imagem.");
        const ordem = c.ordem ?? 1;
        const caminho = `${novo}/capa-${c.proporcao}${ordem > 1 ? `-${ordem}` : ""}.${TIPOS_DE_ARQUIVO[c.mime]}`;
        const { data, error } = await ctx.db.storage.from(BALDE).createSignedUploadUrl(caminho, { upsert: true });
        if (error || !data) falhar(`O armazenamento não preparou a capa: ${error?.message ?? "sem resposta"}`, 500);
        envios.push({ caminho, url_de_envio: data!.signedUrl, cabecalhos: { "content-type": c.mime, "x-upsert": "true" }, capa: true });
      }
      return { id: novo, envios, proximo: "Mande cada arquivo com PUT e chame criativos.gravar com este id, a ficha e os caminhos." };
    },
  }),
  operacao({
    nome: "criativos.gravar",
    resumo: "Grava a peça depois que os arquivos subiram por criativos.preparar_envio. Confere que cada arquivo está no armazenamento. Entra em 'para aprovar'.",
    entrada: z.object({
      id,
      tipo: z.enum(TIPOS.map((t) => t.id) as ["video", "imagem", "carrossel"]),
      ...camposDaFicha,
      arquivos: z
        .array(
          z.object({
            caminho: z.string().max(200),
            proporcao: PROPORCAO,
            mime: z.string().max(60),
            ordem: z.number().int().min(1).max(MAX_ARQUIVOS).optional(),
            duracao: z.number().positive().max(600).optional(),
            capa: z.string().max(200).optional().describe("O caminho da capa que preparar_envio devolveu."),
          }),
        )
        .min(1)
        .max(MAX_ARQUIVOS),
      substitui: id.optional(),
    }),
    retorno: "{ id, titulo, estado: 'para_aprovar', painel }",
    risco: "escrita",
    async executar(a, ctx) {
      await exigirArea(ctx);
      conferido(
        await gravarCriativo(ctx.db, {
          id: a.id,
          autor: ctx.quem.id,
          ficha: fichaParaNucleo(a, a.tipo),
          arquivos: a.arquivos.map((x) => ({ caminho: x.caminho, proporcao: x.proporcao, mime: x.mime, ordem: x.ordem, duracao: x.duracao ?? null, capa: x.capa ?? null })),
          substitui: a.substitui ?? null,
          origem: "claude",
        }),
      );
      atualizar();
      return { id: a.id, titulo: a.titulo, estado: "para_aprovar", painel: tela(ctx, a.id) };
    },
  }),
];
