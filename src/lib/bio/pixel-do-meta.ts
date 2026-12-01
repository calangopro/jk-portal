/**
 * O pixel do Meta na página /grupo, carregado pelo próprio portal (cartão 136).
 *
 * Por que aqui e não no GTM: o pixel do portal mora no contêiner da loja, e o
 * acionador dele só cobre /guias e /bio (a "Mudança 1" de
 * `infra/gtm/README.md` nunca foi publicada). O /grupo é a página dos anúncios
 * do grupo de ofertas e ficava sem PageView, sem os cookies `_fbp` e `_fbc` e
 * com o Lead chegando só pelo servidor: conferido em 01/12/2026, nenhum pedido
 * saía para o Facebook na página.
 *
 * Só carrega quando ninguém carregou antes (`window.fbq` vazio). Se um dia o
 * GTM passar a cobrir o /grupo, este carregamento sai, senão o PageView conta
 * dois.
 *
 * O número é o MESMO do servidor (`PIXEL_DA_JK` em `lib/leads/chaves.ts`, que
 * é server-only e não entra no navegador): mudou um, muda o outro.
 */
export const PIXEL_DO_META = "364357034958645";

type Fbq = ((...args: unknown[]) => void) & {
  callMethod?: (...args: unknown[]) => void;
  queue: unknown[];
  push: unknown;
  loaded: boolean;
  version: string;
};

declare global {
  interface Window {
    fbq?: (...args: unknown[]) => void;
    _fbq?: unknown;
  }
}

/** O snippet oficial do Meta, sem o `<noscript>`: fila primeiro, script depois. */
export function carregarPixelDoMeta(): void {
  if (typeof window === "undefined" || window.fbq) return;
  const fila = function (...args: unknown[]) {
    if (fila.callMethod) fila.callMethod(...args);
    else fila.queue.push(args);
  } as Fbq;
  fila.queue = [];
  fila.push = fila;
  fila.loaded = true;
  fila.version = "2.0";
  window.fbq = fila;
  if (!window._fbq) window._fbq = fila;

  const script = document.createElement("script");
  script.async = true;
  script.src = "https://connect.facebook.net/en_US/fbevents.js";
  document.head.appendChild(script);

  fila("init", PIXEL_DO_META);
  fila("track", "PageView");
}
