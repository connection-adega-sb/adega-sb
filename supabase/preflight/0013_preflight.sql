-- 0013_preflight.sql · roda ANTES da 0013. Saída esperada: "preflight 0013 OK".
do $$
begin
  if to_regclass('public.vendas') is null or to_regclass('public.caixa_sessoes') is null or to_regclass('public.caixa_movimentos') is null then
    raise exception 'preflight 0013: tabelas do PDV (0003) nao existem';
  end if;
  if not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'vendas' and column_name = 'canal') then
    raise exception 'preflight 0013: vendas.canal nao existe';
  end if;
  if not exists (select 1 from pg_constraint c join pg_class t on t.oid = c.conrelid
                  where t.relname = 'caixa_movimentos' and pg_get_constraintdef(c.oid) like '%suprimento%') then
    raise exception 'preflight 0013: caixa_movimentos sem o tipo suprimento';
  end if;
  if to_regclass('public.comandas') is null or to_regclass('public.credito_pagamentos') is null then
    raise exception 'preflight 0013: a 0011 (e a 0009) nao foram aplicadas';
  end if;
  if to_regclass('public.entregas') is not null or to_regclass('public.bairros') is not null or to_regclass('public.entregadores') is not null then
    raise exception 'preflight 0013: ja existe tabela de delivery - migration 0013 ja aplicada';
  end if;
end $$;

select 'preflight 0013 OK' as resultado;
