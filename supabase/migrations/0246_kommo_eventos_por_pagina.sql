-- 0246: a leitura de eventos da Kommo guarda a página dentro da janela (cartão 122).
--
-- Em 21/11/2026, das 2h09 às 2h11, uma troca de responsável em massa gerou mais
-- de 7 mil eventos em três minutos. A rodada lia a janela de uma hora inteira e
-- só então guardava o ponto; 45 segundos davam umas 45 páginas, a janela tinha
-- mais de 70, e toda rodada recomeçava da mesma hora sem gravar nada. Os
-- negócios e os contatos, que vêm depois, ficaram sem tempo, e a leitura inteira
-- parou por nove dias com o pulso dizendo "ok".
--
-- Agora a janela que não terminou fica com os mesmos limites (`eventos_janela_ate`)
-- e a próxima rodada continua da página guardada (`eventos_pagina`). Evento do
-- passado não muda, então a página N da mesma janela é sempre a mesma.
alter table public.kommo_estado
  add column if not exists eventos_pagina integer not null default 1 check (eventos_pagina >= 1),
  add column if not exists eventos_janela_ate timestamptz;
