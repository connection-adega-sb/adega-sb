-- 0013_test.sql · pgTAP do delivery do balcão. Rodar DEPOIS da 0013, nas três bases.
-- Roda inteira numa transação com rollback: dados de teste não sobrevivem.
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;
begin;
select plan(26);

do $$
declare v_tenant uuid; v_loja uuid; v_user uuid := gen_random_uuid(); v_cx uuid := gen_random_uuid();
        v_v1 uuid; v_v2 uuid; v_b uuid; v_g uuid;
begin
  select id into v_tenant from public.tenants order by criado_em limit 1;
  select id into v_loja from public.locais where tenant_id = v_tenant and codigo = 'loja';
  if v_tenant is null or v_loja is null then raise exception 'base de teste 0013 sem tenant/local'; end if;
  -- usuários próprios do teste (não depende do master da base; some no rollback)
  insert into auth.users (id, email) values
    (v_user, 'gerente0013-' || v_user::text || '@adegasb.invalid'),
    (v_cx,   'caixa0013-'   || v_cx::text   || '@adegasb.invalid');
  insert into public.profiles (id, tenant_id, nome, role) values
    (v_user, v_tenant, 'Gerente 0013', 'gerente'),
    (v_cx,   v_tenant, 'Caixa 0013', 'caixa');
  perform set_config('adega.t13_cx', v_cx::text, false);
  insert into public.vendas (tenant_id, local_id, forma_pagamento, subtotal, total, operador_id)
    values (v_tenant, v_loja, 'pix', 20, 20, v_user) returning id into v_v1;
  insert into public.vendas (tenant_id, local_id, forma_pagamento, subtotal, total, operador_id)
    values (v_tenant, v_loja, 'pix', 30, 30, v_user) returning id into v_v2;
  v_b := public.bairro_salvar(v_user, null, 'Bairro Teste 0013', 8);
  v_g := public.entregador_salvar(v_user, null, 'Entregador Teste 0013', '11999990013');
  perform set_config('adega.t13_user', v_user::text, false);
  perform set_config('adega.t13_v1', v_v1::text, false);
  perform set_config('adega.t13_v2', v_v2::text, false);
  perform set_config('adega.t13_b', v_b::text, false);
  perform set_config('adega.t13_g', v_g::text, false);
end $$;

select ok(to_regclass('public.bairros') is not null and to_regclass('public.entregadores') is not null
          and to_regclass('public.entregas') is not null and to_regclass('public.entrega_eventos') is not null,
          '4 tabelas de delivery existem');
select ok((select bool_and(relrowsecurity) from pg_class where oid in
          ('public.bairros'::regclass, 'public.entregadores'::regclass, 'public.entregas'::regclass, 'public.entrega_eventos'::regclass)),
          'RLS ligada nas 4 tabelas');
select ok(not has_table_privilege('anon', 'public.entregas', 'select') and not has_table_privilege('authenticated', 'public.entregas', 'select'),
          'anon e authenticated nao leem entregas');
select ok(has_table_privilege('service_role', 'public.entregas', 'select, insert, update'), 'service_role le e grava entregas');
select ok(not has_table_privilege('service_role', 'public.entrega_eventos', 'update'), 'service_role nao atualiza eventos');

select throws_ok(format($q$select public.entrega_criar(%L::uuid, %L::uuid, '', '11999990000', %L::uuid, 'Rua A, 1')$q$,
  current_setting('adega.t13_user'), current_setting('adega.t13_v1'), current_setting('adega.t13_b')),
  'P0001', 'Informe o nome de quem recebe.', 'sem nome de quem recebe e recusado');
select throws_ok(format($q$select public.entrega_criar(%L::uuid, %L::uuid, 'Maria', '123', %L::uuid, 'Rua A, 1')$q$,
  current_setting('adega.t13_user'), current_setting('adega.t13_v1'), current_setting('adega.t13_b')),
  'P0001', 'Informe o telefone com DDD.', 'telefone sem DDD e recusado');
select throws_ok(format($q$select public.entrega_criar(%L::uuid, %L::uuid, 'Maria', '11999990000', null, 'Rua A, 1')$q$,
  current_setting('adega.t13_user'), current_setting('adega.t13_v1')),
  'P0001', 'Escolha o bairro: ele define a taxa de entrega.', 'sem bairro e recusado');
select throws_ok(format($q$select public.entrega_criar(%L::uuid, %L::uuid, 'Maria', '11999990000', %L::uuid, 'Rua A, 1', null, null, 'entrega', 'dinheiro', 5)$q$,
  current_setting('adega.t13_user'), current_setting('adega.t13_v1'), current_setting('adega.t13_b')),
  'P0001', 'O troco deve ser para um valor igual ou maior que a taxa (R$ 8.00).', 'troco menor que a taxa e recusado');

do $$
declare v_e uuid;
begin
  v_e := public.entrega_criar(current_setting('adega.t13_user')::uuid, current_setting('adega.t13_v1')::uuid, 'Maria Teste',
         '(11) 99999-0000', current_setting('adega.t13_b')::uuid, 'Rua A, 1', 'ap 2', 'portão azul', 'entrega', 'pix');
  perform set_config('adega.t13_e1', v_e::text, false);
end $$;

select is((select status from public.entregas where id = current_setting('adega.t13_e1')::uuid), 'separacao', 'entrega de balcao nasce em separacao');
select is((select valor_cobrar from public.entregas where id = current_setting('adega.t13_e1')::uuid), 8.00::numeric, 'taxa vem do bairro (8,00) e fica a cobrar na entrega');
select is((select canal from public.vendas where id = current_setting('adega.t13_v1')::uuid), 'delivery', 'a venda passou para o canal delivery');
select throws_ok(format($q$select public.entrega_criar(%L::uuid, %L::uuid, 'Maria', '11999990000', %L::uuid, 'Rua A, 1')$q$,
  current_setting('adega.t13_user'), current_setting('adega.t13_v1'), current_setting('adega.t13_b')),
  'P0001', 'só venda de balcão vira entrega', 'venda que ja virou delivery nao vira outra entrega');
select throws_ok(format($q$select public.entrega_mover(%L::uuid, %L::uuid, 'entregue')$q$,
  current_setting('adega.t13_user'), current_setting('adega.t13_e1')),
  'P0001', 'não dá para mudar a entrega de separacao para entregue', 'pular etapas e recusado');

do $$ begin
  perform public.entrega_mover(current_setting('adega.t13_user')::uuid, current_setting('adega.t13_e1')::uuid, 'pronto');
end $$;
select throws_ok(format($q$select public.entrega_mover(%L::uuid, %L::uuid, 'em_rota')$q$,
  current_setting('adega.t13_user'), current_setting('adega.t13_e1')),
  'P0001', 'Escolha o entregador.', 'sair sem entregador e recusado');
do $$ begin
  perform public.entrega_mover(current_setting('adega.t13_user')::uuid, current_setting('adega.t13_e1')::uuid, 'em_rota',
          current_setting('adega.t13_g')::uuid);
end $$;
select throws_ok(format($q$select public.entrega_mover(%L::uuid, %L::uuid, 'entregue')$q$,
  current_setting('adega.t13_user'), current_setting('adega.t13_e1')),
  'P0001', 'Abra o seu caixa para lançar o acerto da entrega.', 'entregue com valor a cobrar e sem caixa e recusado');

-- entrega grátis: ciclo completo sem acerto
do $$
declare v_e uuid; u uuid := current_setting('adega.t13_user')::uuid;
begin
  v_e := public.entrega_criar(u, current_setting('adega.t13_v2')::uuid, 'Joao Teste', '11988880000', current_setting('adega.t13_b')::uuid,
         'Rua B, 2', null, null, 'gratis');
  perform public.entrega_mover(u, v_e, 'pronto');
  perform public.entrega_mover(u, v_e, 'em_rota', current_setting('adega.t13_g')::uuid);
  perform public.entrega_mover(u, v_e, 'entregue');
  perform set_config('adega.t13_e2', v_e::text, false);
end $$;
select is((select status || '/' || (select count(*) from public.entrega_eventos where entrega_id = e.id)
             from public.entregas e where e.id = current_setting('adega.t13_e2')::uuid), 'entregue/4',
          'entrega gratis percorre o ciclo e grava 4 eventos (criada, pronto, saiu, entregue)');

-- acerto com o caixa do PRÓPRIO operador aberto (DL-10): PIX registra e não entra na gaveta; dinheiro vira suprimento
do $$
declare u uuid := current_setting('adega.t13_user')::uuid; v_t uuid; v_loja uuid; v_s uuid; v_v3 uuid; v_v4 uuid; v_e3 uuid;
begin
  select tenant_id into v_t from public.profiles where id = u;
  select id into v_loja from public.locais where tenant_id = v_t and codigo = 'loja';
  insert into public.caixas (tenant_id, local_id, nome) values (v_t, v_loja, 'Caixa Teste 0013');
  insert into public.caixa_sessoes (tenant_id, caixa_id, local_id, operador_id, valor_abertura)
  select v_t, c.id, v_loja, u, 0 from public.caixas c where c.tenant_id = v_t and c.nome = 'Caixa Teste 0013'
  returning id into v_s;
  insert into public.vendas (tenant_id, local_id, forma_pagamento, subtotal, total, operador_id)
    values (v_t, v_loja, 'dinheiro', 40, 40, u) returning id into v_v3;
  insert into public.vendas (tenant_id, local_id, forma_pagamento, subtotal, total, operador_id)
    values (v_t, v_loja, 'pix', 15, 15, u) returning id into v_v4;
  perform public.entrega_mover(u, current_setting('adega.t13_e1')::uuid, 'entregue', null, null, null, v_s);
  v_e3 := public.entrega_criar(u, v_v3, 'Ana Teste', '11977770000', current_setting('adega.t13_b')::uuid,
          'Rua C, 3', null, null, 'agora', 'dinheiro', null, v_s);
  perform set_config('adega.t13_s', v_s::text, false);
  perform set_config('adega.t13_v4', v_v4::text, false);
  perform set_config('adega.t13_e3', v_e3::text, false);
end $$;

select is((select acerto_valor || '/' || acerto_forma || '/' || (acerto_sessao_id = current_setting('adega.t13_s')::uuid)
             from public.entregas where id = current_setting('adega.t13_e1')::uuid), '8.00/pix/true',
          'entregue com caixa aberto: acerto de R$ 8,00 em PIX na sessao do operador');
select is((select count(*)::int from public.caixa_movimentos where sessao_id = current_setting('adega.t13_s')::uuid and motivo like 'acerto de entrega%'),
          0, 'acerto em PIX nao entra na gaveta');
select is((select valor from public.caixa_movimentos where sessao_id = current_setting('adega.t13_s')::uuid
            and tipo = 'suprimento' and motivo like 'taxa de entrega D-%'), 8.00::numeric,
          'taxa cobrada agora em dinheiro entra na gaveta como suprimento');
select is((select valor_cobrar || '/' || acerto_valor from public.entregas where id = current_setting('adega.t13_e3')::uuid), '0.00/8.00',
          'taxa cobrada agora: nada a cobrar na entrega e acerto ja registrado');
select throws_ok(format($q$select public.entrega_criar(%L::uuid, %L::uuid, 'Bia', '11966660000', %L::uuid, 'Rua D, 4', null, null, 'agora', 'pix')$q$,
  current_setting('adega.t13_user'), current_setting('adega.t13_v4'), current_setting('adega.t13_b')),
  'P0001', 'Abra o seu caixa para cobrar a taxa agora.', 'cobrar a taxa agora sem caixa aberto e recusado');

do $$ declare u uuid := current_setting('adega.t13_user')::uuid; begin
  perform public.entrega_mover(u, current_setting('adega.t13_e3')::uuid, 'pronto');
  perform public.entrega_mover(u, current_setting('adega.t13_e3')::uuid, 'em_rota', current_setting('adega.t13_g')::uuid);
end $$;
select throws_ok(format($q$select public.entrega_mover(%L::uuid, %L::uuid, 'nao_entregue')$q$,
  current_setting('adega.t13_user'), current_setting('adega.t13_e3')),
  'P0001', 'Informe o motivo (cliente ausente, endereço não encontrado…).', 'nao entregue sem motivo e recusado');
do $$ declare u uuid := current_setting('adega.t13_user')::uuid; begin
  perform public.entrega_mover(u, current_setting('adega.t13_e3')::uuid, 'nao_entregue', null, 'Cliente ausente');
  perform public.entrega_mover(u, current_setting('adega.t13_e3')::uuid, 'pronto');
end $$;
select is((select status || '/' || motivo from public.entregas where id = current_setting('adega.t13_e3')::uuid), 'pronto/Cliente ausente',
          'nao entregue com motivo volta para pronto (tentar de novo)');
select throws_ok(format($q$delete from public.entrega_eventos where entrega_id = %L::uuid$q$, current_setting('adega.t13_e3')),
  'P0001', 'histórico da entrega não pode ser alterado', 'historico da entrega e append-only');
select throws_ok(format($q$select public.bairro_salvar(%L::uuid, null, 'Bairro do Caixa', 3)$q$, current_setting('adega.t13_cx')),
  'P0001', 'sem permissão para cadastrar bairros', 'caixa nao cadastra bairro (so master e gerente)');

select * from finish();
rollback;
