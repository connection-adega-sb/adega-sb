-- 0013_delivery.sql · ADEGA SB · F5a-1 "Delivery do balcão" (DL-02…DL-06, DL-08…DL-12 do modulo-pdv.md)
-- 2026-11-02 · pedido do cliente: deixar o sistema igual ao protótipo (F9 › Delivery), sem mexer no layout atual do PDV.
-- Decisões:
--   1. Uma venda de balcão (canal 'varejo') vira UMA entrega. A venda passa para canal 'delivery'; o esperado do caixa
--      lê a sessão e a forma de pagamento, não o canal — a gaveta não muda.
--   2. Taxa = taxa do bairro, lida do banco (nunca do navegador). Modos: 'entrega' (cobrar na entrega), 'agora' (cobrar
--      no caixa, exige o caixa do PRÓPRIO operador aberto) ou 'gratis'.
--   3. Acerto (DL-10): o valor a cobrar só entra no caixa quando o entregador confirma "Entregue", na sessão aberta
--      naquele momento. Só DINHEIRO entra na gaveta (vira suprimento, como o recebimento de crédito da 0009);
--      PIX/cartão ficam registrados em entregas.acerto_forma/acerto_valor.
--   4. Entrega de balcão nasce em 'separacao'. Status: novo → separacao → pronto → em_rota → entregue | nao_entregue;
--      novo → recusado; nao_entregue → pronto (tentar de novo). Quem valida é a função, não a tela.
--   5. Estoque NÃO muda aqui: já baixou na venda do balcão (regra de saldo negativo da 0012 continua valendo).
--   6. Pedidos do App e do site (DL-07/DL-13) entram na F5b: a coluna `origem` já aceita 'app' e 'site'.
-- Nenhuma função antiga muda de assinatura. Grants explícitos no fim (pegadinha 0002).

-- ================================================================ 1. tabelas
create table public.bairros (
  id         uuid primary key default gen_random_uuid(),
  tenant_id  uuid not null references public.tenants(id) on delete cascade,
  nome       text not null check (length(trim(nome)) between 1 and 80),
  taxa       numeric(12,2) not null check (taxa >= 0),
  ativo      boolean not null default true,
  criado_em  timestamptz not null default now()
);
create unique index bairros_nome_uk on public.bairros (tenant_id, lower(nome));

create table public.entregadores (
  id         uuid primary key default gen_random_uuid(),
  tenant_id  uuid not null references public.tenants(id) on delete cascade,
  nome       text not null check (length(trim(nome)) between 1 and 80),
  telefone   text check (telefone is null or telefone ~ '^\d{10,11}$'),
  ativo      boolean not null default true,
  criado_em  timestamptz not null default now()
);
create unique index entregadores_nome_uk on public.entregadores (tenant_id, lower(nome));

create table public.entregas (
  id               uuid primary key default gen_random_uuid(),
  numero           bigint generated always as identity,
  tenant_id        uuid not null references public.tenants(id) on delete cascade,
  local_id         uuid not null references public.locais(id),
  venda_id         uuid references public.vendas(id),
  origem           text not null default 'loja' check (origem in ('loja', 'app', 'site')),
  modalidade       text not null default 'loja' check (modalidade in ('loja', 'plataforma')),
  status           text not null default 'separacao'
                   check (status in ('novo', 'separacao', 'pronto', 'em_rota', 'entregue', 'nao_entregue', 'recusado')),
  recebedor        text not null check (length(trim(recebedor)) > 0),
  telefone         text not null check (telefone ~ '^\d{10,11}$'),
  bairro_id        uuid not null references public.bairros(id),
  bairro_nome      text not null,
  rua              text not null check (length(trim(rua)) > 0),
  complemento      text,
  referencia       text,
  taxa             numeric(12,2) not null default 0 check (taxa >= 0),
  taxa_modo        text not null check (taxa_modo in ('entrega', 'agora', 'gratis')),
  taxa_forma       text check (taxa_forma in ('pix', 'cartao', 'dinheiro')),
  troco_para       numeric(12,2) check (troco_para is null or troco_para > 0),
  valor_cobrar     numeric(12,2) not null default 0 check (valor_cobrar >= 0),
  forma_cobrar     text check (forma_cobrar in ('pix', 'cartao', 'dinheiro')),
  entregador_id    uuid references public.entregadores(id),
  codigo_coleta    text,
  motivo           text,
  prometido_ate    timestamptz not null default now() + interval '45 minutes',
  saiu_em          timestamptz,
  acerto_sessao_id uuid references public.caixa_sessoes(id),
  acerto_valor     numeric(12,2),
  acerto_forma     text check (acerto_forma in ('pix', 'cartao', 'dinheiro')),
  acertado_em      timestamptz,
  criado_em        timestamptz not null default now(),
  criado_por       uuid not null references public.profiles(id),
  atualizado_em    timestamptz not null default now()
);
create unique index entregas_venda_uk on public.entregas (venda_id) where venda_id is not null;
create index entregas_quadro_idx on public.entregas (tenant_id, local_id, status);
create index entregas_criado_idx on public.entregas (tenant_id, criado_em desc);

create table public.entrega_eventos (
  id          uuid primary key default gen_random_uuid(),
  tenant_id   uuid not null references public.tenants(id) on delete cascade,
  entrega_id  uuid not null references public.entregas(id) on delete cascade,
  texto       text not null,
  criado_em   timestamptz not null default now(),
  criado_por  uuid references public.profiles(id)
);
create index entrega_eventos_entrega_idx on public.entrega_eventos (entrega_id, criado_em);

-- histórico só acrescenta (DL-11): sem UPDATE nem DELETE (o script de virada desliga a trava dentro da transação)
create or replace function public.entrega_eventos_imutavel() returns trigger
language plpgsql as $$ begin raise exception 'histórico da entrega não pode ser alterado'; end $$;
create trigger entrega_eventos_sem_update before update or delete on public.entrega_eventos
  for each row execute function public.entrega_eventos_imutavel();

alter table public.bairros        enable row level security;
alter table public.entregadores   enable row level security;
alter table public.entregas       enable row level security;
alter table public.entrega_eventos enable row level security;
-- sem policies: tudo pelo servidor (service_role), como nas demais tabelas do PDV.

-- ================================================================ 2. cadastros (só master/gerente)
create or replace function public.bairro_salvar(p_usuario uuid, p_id uuid, p_nome text, p_taxa numeric, p_ativo boolean default true)
returns uuid
language plpgsql security definer set search_path = public as $$
declare
  u    public.profiles%rowtype;
  v_nome text := regexp_replace(trim(coalesce(p_nome, '')), '\s+', ' ', 'g');
  v_id uuid;
begin
  select * into u from public.profiles where id = p_usuario and ativo;
  if u.id is null then raise exception 'usuário sem perfil ativo'; end if;
  if u.role not in ('master', 'gerente') then raise exception 'sem permissão para cadastrar bairros'; end if;
  if length(v_nome) = 0 then raise exception 'Informe o nome do bairro.'; end if;
  if p_taxa is null or p_taxa < 0 then raise exception 'Informe a taxa do bairro (zero ou mais).'; end if;
  if p_id is null then
    if exists (select 1 from public.bairros where tenant_id = u.tenant_id and lower(nome) = lower(v_nome)) then
      raise exception 'já existe o bairro %', v_nome;
    end if;
    insert into public.bairros (tenant_id, nome, taxa, ativo) values (u.tenant_id, v_nome, round(p_taxa, 2), coalesce(p_ativo, true))
    returning id into v_id;
  else
    if exists (select 1 from public.bairros where tenant_id = u.tenant_id and lower(nome) = lower(v_nome) and id <> p_id) then
      raise exception 'já existe o bairro %', v_nome;
    end if;
    update public.bairros set nome = v_nome, taxa = round(p_taxa, 2), ativo = coalesce(p_ativo, true)
     where id = p_id and tenant_id = u.tenant_id returning id into v_id;
    if v_id is null then raise exception 'bairro não encontrado'; end if;
  end if;
  return v_id;
end $$;

create or replace function public.entregador_salvar(p_usuario uuid, p_id uuid, p_nome text, p_telefone text default null, p_ativo boolean default true)
returns uuid
language plpgsql security definer set search_path = public as $$
declare
  u    public.profiles%rowtype;
  v_nome text := regexp_replace(trim(coalesce(p_nome, '')), '\s+', ' ', 'g');
  v_fone text := nullif(regexp_replace(coalesce(p_telefone, ''), '\D', '', 'g'), '');
  v_id uuid;
begin
  select * into u from public.profiles where id = p_usuario and ativo;
  if u.id is null then raise exception 'usuário sem perfil ativo'; end if;
  if u.role not in ('master', 'gerente') then raise exception 'sem permissão para cadastrar entregadores'; end if;
  if length(v_nome) = 0 then raise exception 'Informe o nome do entregador.'; end if;
  if v_fone is not null and v_fone !~ '^\d{10,11}$' then raise exception 'telefone inválido: use DDD + número'; end if;
  if p_id is null then
    if exists (select 1 from public.entregadores where tenant_id = u.tenant_id and lower(nome) = lower(v_nome)) then
      raise exception 'já existe o entregador %', v_nome;
    end if;
    insert into public.entregadores (tenant_id, nome, telefone, ativo) values (u.tenant_id, v_nome, v_fone, coalesce(p_ativo, true))
    returning id into v_id;
  else
    if exists (select 1 from public.entregadores where tenant_id = u.tenant_id and lower(nome) = lower(v_nome) and id <> p_id) then
      raise exception 'já existe o entregador %', v_nome;
    end if;
    update public.entregadores set nome = v_nome, telefone = v_fone, ativo = coalesce(p_ativo, true)
     where id = p_id and tenant_id = u.tenant_id returning id into v_id;
    if v_id is null then raise exception 'entregador não encontrado'; end if;
  end if;
  return v_id;
end $$;

-- ================================================================ 3. entrega_criar (DL-03/04/05)
create or replace function public.entrega_criar(
  p_usuario uuid, p_venda uuid, p_recebedor text, p_telefone text, p_bairro uuid, p_rua text,
  p_complemento text default null, p_referencia text default null,
  p_taxa_modo text default 'entrega', p_taxa_forma text default null, p_troco_para numeric default null,
  p_sessao uuid default null)
returns uuid
language plpgsql security definer set search_path = public as $$
declare
  u      public.profiles%rowtype;
  v      public.vendas%rowtype;
  b      public.bairros%rowtype;
  s      public.caixa_sessoes%rowtype;
  v_nome text := regexp_replace(trim(coalesce(p_recebedor, '')), '\s+', ' ', 'g');
  v_fone text := regexp_replace(coalesce(p_telefone, ''), '\D', '', 'g');
  v_rua  text := regexp_replace(trim(coalesce(p_rua, '')), '\s+', ' ', 'g');
  v_taxa numeric(12,2) := 0;
  v_cobrar numeric(12,2) := 0;
  v_forma text := nullif(p_taxa_forma, '');
  v_id   uuid;
  v_num  bigint;
begin
  select * into u from public.profiles where id = p_usuario and ativo;
  if u.id is null then raise exception 'usuário sem perfil ativo'; end if;
  select * into v from public.vendas where id = p_venda and tenant_id = u.tenant_id;
  if v.id is null then raise exception 'venda não encontrada'; end if;
  if v.canal <> 'varejo' then raise exception 'só venda de balcão vira entrega'; end if;
  if exists (select 1 from public.entregas where venda_id = p_venda) then raise exception 'esta venda já virou entrega'; end if;

  if length(v_nome) = 0 then raise exception 'Informe o nome de quem recebe.'; end if;
  if v_fone !~ '^\d{10,11}$' then raise exception 'Informe o telefone com DDD.'; end if;
  if length(v_rua) = 0 then raise exception 'Informe a rua e o número.'; end if;
  select * into b from public.bairros where id = p_bairro and tenant_id = u.tenant_id and ativo;
  if b.id is null then raise exception 'Escolha o bairro: ele define a taxa de entrega.'; end if;

  if p_taxa_modo not in ('entrega', 'agora', 'gratis') then raise exception 'modo de cobrança da taxa inválido'; end if;
  if p_taxa_modo <> 'gratis' then v_taxa := b.taxa; end if;
  if p_taxa_modo = 'gratis' then v_forma := null; end if;
  if v_taxa > 0 and p_taxa_modo <> 'gratis' and v_forma is null then
    raise exception 'Escolha a forma de pagamento da taxa.';
  end if;
  if v_forma is not null and v_forma not in ('pix', 'cartao', 'dinheiro') then raise exception 'forma de pagamento da taxa inválida'; end if;
  if p_troco_para is not null then
    if p_taxa_modo <> 'entrega' or v_forma is distinct from 'dinheiro' then
      raise exception 'troco só vale para taxa em dinheiro cobrada na entrega';
    end if;
    if p_troco_para < v_taxa then raise exception 'O troco deve ser para um valor igual ou maior que a taxa (R$ %).', v_taxa; end if;
  end if;

  if p_taxa_modo = 'agora' and v_taxa > 0 then
    select * into s from public.caixa_sessoes where id = p_sessao and tenant_id = u.tenant_id;
    if s.id is null or s.status <> 'aberta' or s.operador_id <> p_usuario then
      raise exception 'Abra o seu caixa para cobrar a taxa agora.';
    end if;
  end if;
  if p_taxa_modo = 'entrega' then v_cobrar := v_taxa; end if;

  insert into public.entregas (tenant_id, local_id, venda_id, origem, modalidade, status, recebedor, telefone, bairro_id, bairro_nome,
                               rua, complemento, referencia, taxa, taxa_modo, taxa_forma, troco_para, valor_cobrar, forma_cobrar, criado_por)
  values (u.tenant_id, v.local_id, p_venda, 'loja', 'loja', 'separacao', v_nome, v_fone, b.id, b.nome,
          v_rua, nullif(trim(coalesce(p_complemento, '')), ''), nullif(trim(coalesce(p_referencia, '')), ''),
          v_taxa, p_taxa_modo, v_forma, p_troco_para, v_cobrar, case when v_cobrar > 0 then v_forma end, p_usuario)
  returning id, numero into v_id, v_num;

  if p_taxa_modo = 'agora' and v_taxa > 0 then
    update public.entregas set acerto_sessao_id = s.id, acerto_valor = v_taxa, acerto_forma = v_forma, acertado_em = now()
     where id = v_id;
    if v_forma = 'dinheiro' then
      insert into public.caixa_movimentos (tenant_id, sessao_id, tipo, valor, motivo, criado_por)
      values (u.tenant_id, s.id, 'suprimento', v_taxa, 'taxa de entrega D-' || lpad(v_num::text, 4, '0') || ' · ' || v_nome, p_usuario);
    end if;
  end if;

  update public.vendas set canal = 'delivery' where id = p_venda;

  insert into public.entrega_eventos (tenant_id, entrega_id, texto, criado_por)
  values (u.tenant_id, v_id,
          'Entrega criada da venda de balcão · ' || b.nome || ' · taxa ' ||
          case p_taxa_modo when 'gratis' then 'grátis' when 'agora' then 'R$ ' || v_taxa || ' cobrada no caixa'
               else 'R$ ' || v_taxa || ' a cobrar na entrega' end, p_usuario);
  return v_id;
end $$;

-- ================================================================ 4. entrega_mover (DL-08/10/11)
create or replace function public.entrega_mover(
  p_usuario uuid, p_entrega uuid, p_status text,
  p_entregador uuid default null, p_motivo text default null, p_codigo text default null, p_sessao uuid default null)
returns void
language plpgsql security definer set search_path = public as $$
declare
  u   public.profiles%rowtype;
  e   public.entregas%rowtype;
  s   public.caixa_sessoes%rowtype;
  g   public.entregadores%rowtype;
  v_motivo text := nullif(trim(coalesce(p_motivo, '')), '');
  v_codigo text := nullif(trim(coalesce(p_codigo, '')), '');
  v_texto  text;
begin
  select * into u from public.profiles where id = p_usuario and ativo;
  if u.id is null then raise exception 'usuário sem perfil ativo'; end if;
  select * into e from public.entregas where id = p_entrega and tenant_id = u.tenant_id for update;
  if e.id is null then raise exception 'entrega não encontrada'; end if;

  if not ((e.status, p_status) in (('novo', 'separacao'), ('novo', 'recusado'), ('separacao', 'pronto'), ('pronto', 'em_rota'),
                                   ('em_rota', 'entregue'), ('em_rota', 'nao_entregue'), ('nao_entregue', 'pronto'))) then
    raise exception 'não dá para mudar a entrega de % para %', e.status, p_status;
  end if;

  if p_status = 'separacao' then v_texto := 'Pedido aceito · em separação';
  elsif p_status = 'recusado' then v_texto := 'Pedido recusado' || coalesce(' · ' || v_motivo, '');
  elsif p_status = 'pronto' then v_texto := case when e.status = 'nao_entregue' then 'Nova tentativa · pronto para sair' else 'Pronto para sair' end;
  elsif p_status = 'em_rota' then
    if e.modalidade = 'plataforma' then
      if v_codigo is null then raise exception 'Informe o código de coleta da plataforma.'; end if;
      update public.entregas set codigo_coleta = v_codigo, saiu_em = now(), status = 'em_rota', atualizado_em = now() where id = e.id;
      v_texto := 'Coletado pela plataforma · código ' || v_codigo;
    else
      select * into g from public.entregadores where id = p_entregador and tenant_id = u.tenant_id and ativo;
      if g.id is null then raise exception 'Escolha o entregador.'; end if;
      update public.entregas set entregador_id = g.id, saiu_em = now(), status = 'em_rota', atualizado_em = now() where id = e.id;
      v_texto := 'Saiu para entrega com ' || g.nome;
    end if;
  elsif p_status = 'nao_entregue' then
    if v_motivo is null then raise exception 'Informe o motivo (cliente ausente, endereço não encontrado…).'; end if;
    v_texto := 'Não entregue · ' || v_motivo;
  elsif p_status = 'entregue' then
    v_texto := 'Entregue';
    if e.valor_cobrar > 0 and e.acerto_sessao_id is null then
      select * into s from public.caixa_sessoes where id = p_sessao and tenant_id = u.tenant_id;
      if s.id is null or s.status <> 'aberta' or s.operador_id <> p_usuario then
        raise exception 'Abra o seu caixa para lançar o acerto da entrega.';
      end if;
      update public.entregas set acerto_sessao_id = s.id, acerto_valor = e.valor_cobrar, acerto_forma = e.forma_cobrar, acertado_em = now()
       where id = e.id;
      if e.forma_cobrar = 'dinheiro' then
        insert into public.caixa_movimentos (tenant_id, sessao_id, tipo, valor, motivo, criado_por)
        values (u.tenant_id, s.id, 'suprimento', e.valor_cobrar, 'acerto de entrega D-' || lpad(e.numero::text, 4, '0') || ' · ' || e.recebedor, p_usuario);
      end if;
      v_texto := 'Entregue · acerto de R$ ' || e.valor_cobrar || ' (' || e.forma_cobrar || ') lançado no caixa';
    end if;
  end if;

  if p_status not in ('em_rota') then
    update public.entregas set status = p_status, motivo = case when p_status in ('nao_entregue', 'recusado') then v_motivo else motivo end,
           atualizado_em = now() where id = e.id;
  end if;
  insert into public.entrega_eventos (tenant_id, entrega_id, texto, criado_por) values (u.tenant_id, e.id, v_texto, p_usuario);
end $$;

-- ================================================================ GRANTS (explícitos — pegadinha 0002)
revoke all on public.bairros, public.entregadores, public.entregas, public.entrega_eventos from anon, authenticated;
revoke references, trigger, truncate on public.bairros, public.entregadores, public.entregas, public.entrega_eventos
  from anon, authenticated, service_role;
grant select, insert, update, delete on public.bairros, public.entregadores, public.entregas to service_role;
grant select, insert, delete on public.entrega_eventos to service_role;   -- sem UPDATE; o DELETE só passa com a trava desligada

grant execute on function public.bairro_salvar(uuid, uuid, text, numeric, boolean) to service_role;
grant execute on function public.entregador_salvar(uuid, uuid, text, text, boolean) to service_role;
grant execute on function public.entrega_criar(uuid, uuid, text, text, uuid, text, text, text, text, text, numeric, uuid) to service_role;
grant execute on function public.entrega_mover(uuid, uuid, text, uuid, text, text, uuid) to service_role;
revoke execute on function public.bairro_salvar(uuid, uuid, text, numeric, boolean) from public, anon, authenticated;
revoke execute on function public.entregador_salvar(uuid, uuid, text, text, boolean) from public, anon, authenticated;
revoke execute on function public.entrega_criar(uuid, uuid, text, text, uuid, text, text, text, text, text, numeric, uuid) from public, anon, authenticated;
revoke execute on function public.entrega_mover(uuid, uuid, text, uuid, text, text, uuid) from public, anon, authenticated;
