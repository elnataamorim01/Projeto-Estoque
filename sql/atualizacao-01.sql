-- Atualização 01: nome dos moradores e exclusão de histórico (execute se o banco já existe)
alter table household_members add column if not exists name text;
create policy movements_delete on stock_movements for delete using (is_house_admin(household_id) or is_tech_admin());
