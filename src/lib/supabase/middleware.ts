import { createServerClient } from "@supabase/ssr";
import { falhaPassageira } from "@/lib/auth/acessos";
import { OPCOES_DO_COOKIE } from "./cookie";
import { NextResponse, type NextRequest } from "next/server";

/**
 * Mantém a sessão do Supabase atualizada (refresh do cookie) e protege a área
 * /admin: sem sessão, redireciona para /admin/login.
 *
 * O portal público NÃO passa por aqui (ver `matcher` em middleware.ts na raiz)
 * — crawlers de busca e IA precisam ler o conteúdo sem login.
 *
 * A autorização fina (perfil ativo, papel) é feita no layout do admin, que lê
 * o profile no banco. Aqui verificamos apenas a autenticação.
 */
export async function updateSession(request: NextRequest) {
  let supabaseResponse = NextResponse.next({ request });

  // Guarda os cookies emitidos pelo Supabase (refresh de token) para que eles
  // sobrevivam mesmo quando a resposta final for um redirect.
  const pending: { name: string; value: string; options?: Record<string, unknown> }[] = [];

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookieOptions: OPCOES_DO_COOKIE,
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(
          cookiesToSet: {
            name: string;
            value: string;
            options?: Record<string, unknown>;
          }[],
        ) {
          cookiesToSet.forEach(({ name, value }) =>
            request.cookies.set(name, value),
          );
          supabaseResponse = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) => {
            supabaseResponse.cookies.set(name, value, options);
            pending.push({ name, value, options });
          });
        },
      },
    },
  );

  // IMPORTANTE: não coloque lógica entre createServerClient e a leitura da sessão.
  //
  // `getClaims` confere a assinatura do token aqui mesmo (chaves ES256, a pública fica guardada no processo) e
  // renova o token vencido pelo mesmo caminho do `getUser`, gravando os cookies novos em `setAll`. O `getUser`
  // perguntava ao Supabase Auth a cada clique e a cada prefetch, antes de a página começar: era uma ida de rede
  // em fila em toda navegação (cartão 79). A sessão do layout já fazia assim desde o cartão 76 (`lerUsuario`
  // em `lib/auth/session.ts`); conta apagada ou desativada continua barrada lá, pelo perfil.
  const user = await lerUsuarioDoMiddleware(supabase);

  /** Redirect que preserva os cookies de sessão renovados. */
  const redirectTo = (pathname: string, search = "") => {
    const url = request.nextUrl.clone();
    url.pathname = pathname;
    url.search = search;
    const res = NextResponse.redirect(url);
    pending.forEach(({ name, value, options }) => res.cookies.set(name, value, options));
    return res;
  };

  const { pathname } = request.nextUrl;
  const isLoginRoute = pathname.startsWith("/admin/login");

  if (!user && !isLoginRoute) {
    return redirectTo("/admin/login", `?next=${encodeURIComponent(pathname)}`);
  }

  // Já logado tentando ver o login: manda para o painel.
  if (user && isLoginRoute) {
    return redirectTo("/admin");
  }

  return supabaseResponse;
}

type ClienteDoMiddleware = ReturnType<typeof createServerClient>;

/** Quem está logado, pela assinatura do token; só pergunta ao serviço de login se a conferência local falhar. */
async function lerUsuarioDoMiddleware(supabase: ClienteDoMiddleware): Promise<{ id: string } | null> {
  const local = await supabase.auth.getClaims().catch(() => null);
  const claims = local?.data?.claims;
  if (claims?.sub && !local?.error) return { id: claims.sub };
  // Sem sessão nenhuma não há o que perguntar ao serviço de login.
  if (local && !local.error && !claims) return null;

  let lido = await supabase.auth.getUser();
  // Falha passageira (rede, limite de pedidos) não é falta de sessão. Sem a segunda tentativa, quem abria várias
  // telas em seguida era mandado para o login com a sessão inteira.
  if (!lido.data.user && falhaPassageira(lido.error)) {
    await new Promise((r) => setTimeout(r, 200));
    lido = await supabase.auth.getUser();
  }
  return lido.data.user ? { id: lido.data.user.id } : null;
}
