-- 0136: conversões do Google Ads no relógio (cartão 87, virada da medição de 28/11).
--
-- A 0135 criou `disparar_conversoes_do_google()` sem agendar, de propósito: só
-- entrava depois do teste em validação. O teste de 28/11 respondeu 200 na
-- retirada dos cancelados, com falhas só CONVERSION_NOT_FOUND (o esperado).
-- De 15 em 15 minutos, nos minutos 11, 26, 41 e 56, fora dos minutos das
-- outras rotinas. A compra paga fica na fila até o número da ação "Compra
-- paga" entrar em `google:conversoes` (o envio avisa e espera).

select cron.schedule(
  'conversoes-do-google',
  '11-59/15 * * * *',
  $$select public.disparar_conversoes_do_google();$$
);
