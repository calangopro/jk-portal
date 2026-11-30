/*
 * Coletor de origem da JK Alianças. A fonte é public/o.js no repositório do portal.
 *
 * Roda na loja e no portal e manda ao portal, pelo mesmo domínio, de onde a
 * pessoa chegou: o endereço da página (com as UTMs), o site anterior, a sessão
 * da Tray e, na página de confirmação, o número do pedido. Não lê formulário,
 * não lê nome, telefone nem e-mail, e não grava cookie: quem grava é a resposta
 * do servidor.
 *
 * Na confirmação do pedido, mostra uma pergunta de um toque: "Onde você
 * conheceu a JK?" (cartão 118). A UTM só vê o clique feito neste navegador;
 * quem viu o anúncio no Instagram e comprou pela busca do Google, só a própria
 * pessoa sabe. A lista de respostas é a de `src/lib/origem/respostas.ts`.
 *
 * Tudo dentro de try: este arquivo nunca pode quebrar a página de ninguém.
 */
(function () {
  "use strict";
  /* Carregado de novo na mesma página (o GTM dispara a etiqueta outra vez na compra): só confere de novo. */
  if (window.__jkOrigem) {
    try { if (typeof window.__jkOrigemPasso === "function") window.__jkOrigemPasso(); } catch (e) { /* nunca quebra a página */ }
    return;
  }
  window.__jkOrigem = 1;

  var API = "/guias/api/origem";
  var API_DA_RESPOSTA = "/guias/api/origem/resposta";
  /* As mesmas chaves de src/lib/origem/respostas.ts e do check de origem_respostas (0225). */
  var RESPOSTAS = [
    ["instagram", "Instagram"], ["google", "Google"], ["tiktok", "TikTok"], ["facebook", "Facebook"],
    ["youtube", "YouTube"], ["indicacao", "Indicação"], ["loja", "Loja física"], ["outro", "Outro lugar"]
  ];
  var perguntou = false;
  var ETIQUETA = /[?&](utm_[a-z]+|gclid|gbraid|wbraid|gad_source|gad_campaignid|fbclid|ttclid|msclkid|epik|o)=/i;
  var memoria = {};

  function ler(chave) {
    try { return sessionStorage.getItem(chave); } catch (e) { return memoria[chave] || null; }
  }
  function guardar(chave, valor) {
    memoria[chave] = valor;
    try { sessionStorage.setItem(chave, valor); } catch (e) { /* aba sem armazenamento */ }
  }

  /* A sessão da Tray: a loja põe em <html data-session>, e o carrinho leva no endereço. */
  function sessao() {
    var s = document.documentElement.getAttribute("data-session") || "";
    if (!s) {
      var m = /[?&]session_id=([a-z0-9]{20,40})(?:&|$)/i.exec(location.search);
      if (m) s = m[1];
    }
    return /^[a-z0-9]{20,40}$/i.test(s) ? s : "";
  }

  /* O número do pedido, onde a página de confirmação o informar. */
  function pedido() {
    var achado = "";
    function olhar(o) {
      if (!o || typeof o !== "object" || achado) return;
      var v = o.transactionId || o.transaction_id || o.orderId || o.order_id;
      if (v && /^\d{1,10}$/.test(String(v)) && String(v) !== "0") { achado = String(v); return; }
      if (o.ecommerce) {
        olhar(o.ecommerce);
        /* A Tray informa a compra no formato antigo do Google: ecommerce.purchase.actionField.id é o número do pedido. */
        var compra = o.ecommerce.purchase && o.ecommerce.purchase.actionField;
        if (!achado && compra && /^\d{1,10}$/.test(String(compra.id)) && String(compra.id) !== "0") achado = String(compra.id);
      }
    }
    var filas = [window.dataLayer, window.dataLayerGa4];
    for (var f = 0; f < filas.length && !achado; f++) {
      var fila = filas[f];
      if (!fila || !fila.length) continue;
      for (var i = 0; i < fila.length && !achado; i++) {
        var item = fila[i];
        if (!item) continue;
        /* O gtag guarda cada chamada como lista de argumentos: ["event", "purchase", {...}]. */
        if (typeof item.length === "number" && item[0] === "event") { if (item[1] === "purchase") olhar(item[2]); }
        else olhar(item);
      }
    }
    if (!achado && /checkout|finaliz|obrigado|pedido/i.test(location.pathname)) {
      var m = /[?&](?:order_id|id_pedido|pedido|order)=(\d{1,10})(?:&|$)/i.exec(location.search);
      if (m && m[1] !== "0") achado = m[1];
    }
    return achado;
  }

  function enviar(corpo) {
    var texto = JSON.stringify(corpo);
    if (window.fetch) {
      fetch(API, { method: "POST", body: texto, keepalive: true, credentials: "same-origin", headers: { "Content-Type": "text/plain" } }).catch(function () {});
    } else if (navigator.sendBeacon) {
      navigator.sendBeacon(API, texto);
    }
  }

  /* Lembrado neste navegador por pedido, para não perguntar duas vezes (nem depois de fechar). */
  function jaRespondeu(p) {
    try { return !!localStorage.getItem("jk_q_" + p); } catch (e) { return !!memoria["jk_q_" + p]; }
  }
  function marcarRespondido(p, valor) {
    memoria["jk_q_" + p] = valor;
    try { localStorage.setItem("jk_q_" + p, valor); } catch (e) { /* sem armazenamento */ }
  }

  /*
   * A pergunta, desenhada à mão e com estilo por propriedade (el.style), nunca
   * por atributo nem <style>: a página de pagamento da loja tem política de
   * segurança que barra estilo escrito no HTML, e propriedade ela não barra.
   */
  function perguntar(p) {
    if (perguntou || jaRespondeu(p) || /^\/guias(\/|$)/.test(location.pathname) || !document.body) return;
    perguntou = true;
    function el(tag, estilo, texto) {
      var e = document.createElement(tag);
      for (var k in estilo) e.style[k] = estilo[k];
      if (texto) e.textContent = texto;
      return e;
    }
    var caixa = el("div", {
      position: "fixed", left: "50%", bottom: "16px", transform: "translateX(-50%)", width: "calc(100% - 24px)", maxWidth: "440px",
      boxSizing: "border-box", background: "#fffdf8", color: "#1f1b16", border: "1px solid #e7dcc6", borderRadius: "18px",
      boxShadow: "0 14px 44px rgba(31,27,22,.20)", padding: "16px 16px 14px", zIndex: "2147483000", fontFamily: "inherit",
      fontSize: "14px", lineHeight: "1.4", textAlign: "left"
    });
    caixa.setAttribute("role", "region");
    caixa.setAttribute("aria-label", "Pergunta rápida");
    var fechar = el("button", {
      position: "absolute", top: "8px", right: "8px", width: "32px", height: "32px", border: "0", background: "transparent",
      color: "#7a6f60", fontSize: "20px", lineHeight: "1", cursor: "pointer", borderRadius: "999px"
    }, "×");
    fechar.type = "button";
    fechar.setAttribute("aria-label", "Fechar a pergunta");
    var titulo = el("p", { margin: "0 32px 2px 0", fontWeight: "700", fontSize: "15px" }, "Uma pergunta rápida");
    var texto = el("p", { margin: "0 32px 12px 0", color: "#4a4237" }, "Onde você conheceu a JK Alianças?");
    var lista = el("div", { display: "flex", flexWrap: "wrap", gap: "8px" });
    function sumir(depois) {
      setTimeout(function () { try { caixa.parentNode && caixa.parentNode.removeChild(caixa); } catch (e) { /* já saiu */ } }, depois);
    }
    function responder(chave) {
      marcarRespondido(p, chave);
      try {
        var corpo = JSON.stringify({ p: p, r: chave });
        if (window.fetch) fetch(API_DA_RESPOSTA, { method: "POST", body: corpo, keepalive: true, credentials: "same-origin", headers: { "Content-Type": "text/plain" } }).catch(function () {});
        else if (navigator.sendBeacon) navigator.sendBeacon(API_DA_RESPOSTA, corpo);
      } catch (e) { /* nunca quebra a página */ }
      lista.parentNode && lista.parentNode.removeChild(lista);
      texto.textContent = "Obrigado! Isso ajuda a JK a te atender melhor.";
      texto.style.margin = "0 32px 0 0";
      sumir(2600);
    }
    for (var i = 0; i < RESPOSTAS.length; i++) {
      (function (chave, nome) {
        var b = el("button", {
          border: "1px solid #dccfb4", background: "#f6efe1", color: "#1f1b16", borderRadius: "999px", padding: "9px 14px",
          fontSize: "14px", fontFamily: "inherit", cursor: "pointer", lineHeight: "1.2"
        }, nome);
        b.type = "button";
        b.onclick = function () { responder(chave); };
        lista.appendChild(b);
      })(RESPOSTAS[i][0], RESPOSTAS[i][1]);
    }
    fechar.onclick = function () { marcarRespondido(p, "fechou"); sumir(0); };
    caixa.appendChild(fechar);
    caixa.appendChild(titulo);
    caixa.appendChild(texto);
    caixa.appendChild(lista);
    document.body.appendChild(caixa);
  }

  function passo() {
    try {
      var s = sessao();
      var p = pedido();
      var primeira = !ler("jk_o");
      var etiquetada = ETIQUETA.test(location.search) && ler("jk_u") !== location.search;
      var deFora = false;
      try {
        deFora = !!document.referrer && new URL(document.referrer).host !== location.host && ler("jk_r") !== document.referrer;
      } catch (e) { /* endereço anterior torto */ }
      /* A pergunta espera dois segundos: a página de obrigado termina de abrir antes. */
      if (p) setTimeout(function () { try { perguntar(p); } catch (e) { /* nunca quebra a página */ } }, 2000);
      var sessaoNova = !!s && ler("jk_s") !== s;
      var pedidoNovo = !!p && ler("jk_p") !== p;
      if (!primeira && !etiquetada && !deFora && !sessaoNova && !pedidoNovo) return;

      guardar("jk_o", "1");
      if (etiquetada) guardar("jk_u", location.search);
      if (deFora) guardar("jk_r", document.referrer);
      if (s) guardar("jk_s", s);
      if (p) guardar("jk_p", p);
      enviar({
        // 6000, não 1800: o Meta codifica os nomes duas vezes na UTM nome|número, e com o fbclid o endereço
        // passava de 1800 e perdia o utm_content (o anúncio). Visto em 28/11/2026.
        u: location.href.slice(0, 6000),
        r: (document.referrer || "").slice(0, 500),
        s: s || undefined,
        p: p || undefined,
        n: primeira ? 1 : undefined
      });
    } catch (e) { /* nunca quebra a página */ }
  }

  window.__jkOrigemPasso = passo;
  passo();
  /* A loja preenche a sessão e a compra depois que a página abre: confere de novo algumas vezes. */
  var esperas = [1000, 3000, 7000, 15000];
  for (var i = 0; i < esperas.length; i++) setTimeout(passo, esperas[i]);
  try {
    new MutationObserver(passo).observe(document.documentElement, { attributes: true, attributeFilter: ["data-session"] });
  } catch (e) { /* navegador sem observador */ }
})();
