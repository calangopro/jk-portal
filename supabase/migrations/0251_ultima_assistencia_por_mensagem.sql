-- 0251: a última assistência pela Kommo é de quem MANDOU a última mensagem, não
-- do responsável do negócio (cartão 124).
--
-- Regra do dono, absoluta: a venda (e a comissão) é de quem deu a última
-- assistência antes da compra. Na 0245 o lado da Kommo usava o responsável do
-- negócio e a data da última mensagem da loja nele. Isso erra de dois jeitos:
--
--   1. Quem põe o responsável são os robôs da Kommo (lidos em 30/11/2026): na
--      entrada do ECOMM | WHATS, "Fila de vendedores | E-commerce" (segunda a
--      quinta das 8h às 18h, sexta das 8h às 17h e madrugada) faz rodízio entre
--      Kevyn, Thiago e Pedro, e devolve ao vendedor gravado no campo "Vendedor"
--      do contato quando o cliente volta; "Fora do horário | Thiago" (noites,
--      fim de semana à tarde e domingo) põe tudo com o Thiago; "Fila de
--      vendedores | Sábado (sem Pedro)" faz o rodízio do sábado. E o vendedor
--      disponível pode pegar o lead de quem faltou ou parou de responder. O
--      responsável diz para quem o lead foi, não quem atendeu.
--   2. A data era a da ÚLTIMA mensagem da loja no negócio: se alguém respondeu
--      depois da compra, o negócio inteiro saía da conta.
--
-- Agora o lado da Kommo é a última mensagem mandada por uma PESSOA (o autor do
-- evento `outgoing_chat_message`, ligado ao perfil em `kommo_mapa`) em qualquer
-- negócio do cliente, nos 30 dias antes da compra. Mensagem de robô ou Salesbot
-- chega sem autor e não conta; mensagem depois da compra não conta. Junto com a
-- conversa da lista do dia ("falei" ou "vendeu"), vale a mais recente. Exemplo
-- do dono: o lead caiu com o Kevyn às 15h, o Kevyn foi embora às 18h, o cliente
-- escreveu às 19h, o Thiago respondeu e fechou: a venda é do Thiago.
--
-- Continua SUGESTÃO: quem marca o vendedor do pedido é uma pessoa. Os eventos
-- ficam 180 dias no espelho (`kommo_limpar_eventos`), e a janela é de 30.

create or replace function public.prospeccao_contato_antes(p_chave text, p_quando timestamp with time zone)
 returns table(vendedor uuid, em timestamp with time zone, resultado text, contato bigint)
 language sql
 stable security definer
 set search_path to ''
as $function$
  select x.vendedor, x.em, x.resultado, x.contato
  from (
    select c.vendedor, c.em, c.resultado, c.id as contato
      from public.prospeccao_contatos c
     where p_chave is not null and c.chave = p_chave and c.desfeito_em is null
       and c.resultado in ('falei', 'vendeu')
       and c.fonte not in ('balcao_lead', 'balcao_data')
       and c.em <= p_quando and c.em > p_quando - interval '30 days'
    union all
    -- A última mensagem que uma pessoa mandou ao cliente na Kommo (qualquer negócio dele).
    select m.profile_id, e.criado_em, 'kommo', null::bigint
      from public.kommo_contatos k
      join public.kommo_negocios n on n.contato_id = k.id
      join public.kommo_eventos e
        on e.entidade = 'lead' and e.entidade_id = n.id and e.tipo = 'outgoing_chat_message'
      join public.kommo_mapa m on m.usuario_id = e.autor_id
     where p_chave is not null and k.telefone = p_chave
       and m.profile_id is not null
       and e.criado_em <= p_quando and e.criado_em > p_quando - interval '30 days'
  ) x
  where coalesce(public.pedido_pode_vender(x.vendedor), false)
  order by x.em desc
  limit 1
$function$;
