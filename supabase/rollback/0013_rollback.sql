-- 0013_rollback.sql · desfaz a 0013 (delivery). ATENÇÃO: apaga bairros, entregadores, entregas e o histórico delas.
-- As vendas que viraram delivery voltam para o canal 'varejo' (o dinheiro do acerto já lançado no caixa continua como suprimento).
begin;
update public.vendas set canal = 'varejo' where id in (select venda_id from public.entregas where venda_id is not null);
drop function if exists public.entrega_mover(uuid, uuid, text, uuid, text, text, uuid);
drop function if exists public.entrega_criar(uuid, uuid, text, text, uuid, text, text, text, text, text, numeric, uuid);
drop function if exists public.entregador_salvar(uuid, uuid, text, text, boolean);
drop function if exists public.bairro_salvar(uuid, uuid, text, numeric, boolean);
drop table if exists public.entrega_eventos;
drop table if exists public.entregas;
drop table if exists public.entregadores;
drop table if exists public.bairros;
drop function if exists public.entrega_eventos_imutavel();
commit;
