-- ESTOQUE DOMÉSTICO - estrutura completa (execute no SQL Editor do Supabase)
create extension if not exists pgcrypto;

create table households (id uuid primary key default gen_random_uuid(), name text not null, created_at timestamptz not null default now());
create table household_members (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references households on delete cascade,
  user_id uuid not null references auth.users on delete cascade,
  role text not null default 'member' check (role in ('admin','member')),
  name text,
  created_at timestamptz not null default now(),
  unique (household_id, user_id));
create table technical_admins (id uuid primary key default gen_random_uuid(), user_id uuid not null unique references auth.users on delete cascade, created_at timestamptz not null default now());
create table household_invites (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references households on delete cascade,
  email text not null, name text not null,
  token_hash text not null unique,
  expires_at timestamptz not null, used_at timestamptz, revoked_at timestamptz,
  created_by uuid references auth.users on delete set null,
  created_at timestamptz not null default now());
create table products (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references households on delete cascade,
  name text not null check (length(trim(name)) > 0),
  category text not null check (category in ('Alimentos','Limpeza','Higiene pessoal','Bebidas','Outros')),
  target_quantity numeric(12,3) not null check (target_quantity >= 0),
  unit text not null check (unit in ('Unidade','Pacote','Kg','Gramas','Litros','Mililitros','Caixa','Dúzia')),
  notes text, active boolean not null default true,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now());
create table stock_batches (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references households on delete cascade,
  product_id uuid not null references products on delete restrict,
  initial_quantity numeric(12,3) not null check (initial_quantity > 0),
  remaining_quantity numeric(12,3) not null check (remaining_quantity >= 0),
  purchase_date date not null default current_date,
  expiration_date date, notes text,
  created_at timestamptz not null default now());
create table stock_movements (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references households on delete cascade,
  product_id uuid not null references products on delete restrict,
  batch_id uuid references stock_batches on delete set null,
  movement_type text not null check (movement_type in ('entrada','consumo','ajuste')),
  quantity numeric(12,3) not null,
  notes text, created_by uuid references auth.users on delete set null,
  created_at timestamptz not null default now());

create index on household_members (user_id);
create index on products (household_id);
create index on stock_batches (product_id, expiration_date);
create index on stock_movements (household_id, created_at desc);
create index on household_invites (household_id);

-- Funções auxiliares (security definer evita recursão nas políticas)
create function is_member(h uuid) returns boolean language sql stable security definer set search_path = public as
$$ select exists (select 1 from household_members where household_id = h and user_id = auth.uid()) $$;
create function is_house_admin(h uuid) returns boolean language sql stable security definer set search_path = public as
$$ select exists (select 1 from household_members where household_id = h and user_id = auth.uid() and role = 'admin') $$;
create function is_tech_admin() returns boolean language sql stable security definer set search_path = public as
$$ select exists (select 1 from technical_admins where user_id = auth.uid()) $$;

create function touch_updated_at() returns trigger language plpgsql as $$ begin new.updated_at = now(); return new; end $$;
create trigger products_touch before update on products for each row execute function touch_updated_at();

-- Estoque atual = soma dos lotes (nada duplicado)
create view product_stock with (security_invoker = true) as
select p.*, coalesce(sum(b.remaining_quantity), 0) as current_quantity
from products p left join stock_batches b on b.product_id = p.id
group by p.id;

-- RLS
alter table households enable row level security;
alter table household_members enable row level security;
alter table technical_admins enable row level security;
alter table household_invites enable row level security;
alter table products enable row level security;
alter table stock_batches enable row level security;
alter table stock_movements enable row level security;

create policy households_select on households for select using (is_member(id) or is_tech_admin());
create policy members_select on household_members for select using (is_member(household_id) or is_tech_admin());
create policy members_delete on household_members for delete using (is_house_admin(household_id) and role <> 'admin');
-- Sem policy de insert/update em household_members: ninguém vira admin pelo navegador.
create policy tech_select on technical_admins for select using (user_id = auth.uid());
create policy invites_select on household_invites for select using (is_house_admin(household_id) or is_tech_admin());
-- Convites só são criados/alterados pelas Vercel Functions (service_role).
create policy products_select on products for select using (is_member(household_id) or is_tech_admin());
create policy products_insert on products for insert with check (is_member(household_id));
create policy products_update on products for update using (is_member(household_id)) with check (is_member(household_id));
create policy products_delete on products for delete using (is_member(household_id));
create policy batches_select on stock_batches for select using (is_member(household_id) or is_tech_admin());
create policy movements_select on stock_movements for select using (is_member(household_id) or is_tech_admin());
create policy movements_delete on stock_movements for delete using (is_house_admin(household_id) or is_tech_admin());
-- Lotes e movimentos só mudam pelas funções abaixo (o histórico pode ser apagado por administradores).

create function _household_of(p uuid) returns uuid language plpgsql security definer set search_path = public as $$
declare h uuid; begin
  select household_id into h from products where id = p;
  if h is null or not is_member(h) then raise exception 'Produto não encontrado.'; end if;
  return h; end $$;

create function registrar_entrada(p_product uuid, p_qty numeric, p_validade date default null, p_notes text default null, p_tipo text default 'entrada')
returns uuid language plpgsql security definer set search_path = public as $$
declare h uuid := _household_of(p_product); b uuid; begin
  if p_qty <= 0 then raise exception 'Quantidade deve ser maior que zero.'; end if;
  insert into stock_batches (household_id, product_id, initial_quantity, remaining_quantity, expiration_date, notes)
    values (h, p_product, p_qty, p_qty, p_validade, p_notes) returning id into b;
  insert into stock_movements (household_id, product_id, batch_id, movement_type, quantity, notes, created_by)
    values (h, p_product, b, p_tipo, p_qty, p_notes, auth.uid());
  return b; end $$;

-- Saída FEFO: consome primeiro os lotes que vencem antes (sem validade por último)
create function _saida(p_product uuid, p_qty numeric, p_tipo text, p_notes text)
returns void language plpgsql security definer set search_path = public as $$
declare h uuid := _household_of(p_product); falta numeric := p_qty; r record; usar numeric; total numeric; begin
  if p_qty <= 0 then raise exception 'Quantidade deve ser maior que zero.'; end if;
  select coalesce(sum(remaining_quantity),0) into total from stock_batches where product_id = p_product;
  if total < p_qty then raise exception 'Estoque insuficiente (disponível: %).', total; end if;
  for r in select id, remaining_quantity from stock_batches where product_id = p_product and remaining_quantity > 0
           order by expiration_date nulls last, created_at for update loop
    exit when falta <= 0;
    usar := least(r.remaining_quantity, falta);
    update stock_batches set remaining_quantity = remaining_quantity - usar where id = r.id;
    insert into stock_movements (household_id, product_id, batch_id, movement_type, quantity, notes, created_by)
      values (h, p_product, r.id, p_tipo, -usar, p_notes, auth.uid());
    falta := falta - usar;
  end loop; end $$;

create function registrar_consumo(p_product uuid, p_qty numeric, p_notes text default null)
returns void language sql security definer set search_path = public as $$ select _saida(p_product, p_qty, 'consumo', p_notes) $$;

create function registrar_ajuste(p_product uuid, p_novo_total numeric, p_notes text default null)
returns void language plpgsql security definer set search_path = public as $$
declare h uuid := _household_of(p_product); atual numeric; begin
  if p_novo_total < 0 then raise exception 'Total inválido.'; end if;
  select coalesce(sum(remaining_quantity),0) into atual from stock_batches where product_id = p_product;
  if p_novo_total > atual then perform registrar_entrada(p_product, p_novo_total - atual, null, p_notes, 'ajuste');
  elsif p_novo_total < atual then perform _saida(p_product, atual - p_novo_total, 'ajuste', p_notes); end if; end $$;

revoke all on function registrar_entrada, registrar_consumo, registrar_ajuste, _saida, _household_of from public, anon;
grant execute on function registrar_entrada, registrar_consumo, registrar_ajuste to authenticated;
-- Atualização 02: administrador técnico "fantasma" com acesso a todas as casas
create or replace function is_member(h uuid) returns boolean language sql stable security definer set search_path = public as
$$ select is_tech_admin() or exists (select 1 from household_members where household_id = h and user_id = auth.uid()) $$;
create or replace function is_house_admin(h uuid) returns boolean language sql stable security definer set search_path = public as
$$ select is_tech_admin() or exists (select 1 from household_members where household_id = h and user_id = auth.uid() and role = 'admin') $$;
create or replace function is_technical(u uuid) returns boolean language sql stable security definer set search_path = public as
$$ select exists (select 1 from technical_admins where user_id = u) $$;

-- Contas técnicas nunca aparecem na lista de moradores
drop policy if exists members_select on household_members;
create policy members_select on household_members for select using (is_member(household_id) and not is_technical(user_id));
delete from household_members where user_id in (select user_id from technical_admins);
