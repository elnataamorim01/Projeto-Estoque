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
