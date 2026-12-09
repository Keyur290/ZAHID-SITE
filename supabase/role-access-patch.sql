==========================================================================================
-- ValvTech role access patch
-- Run AFTER the consolidated 202611150002_valvtech_production_compatibility.sql migration.
-- This adds the customer read-only enquiry portal policy. It does not grant customers
-- access to other customers' records and does not permit customers to update/delete.

begin;

alter table public.enquiries enable row level security;

drop policy if exists customer_read_own_enquiries on public.enquiries;
create policy customer_read_own_enquiries
on public.enquiries
for select
to authenticated
using (customer_id = auth.uid());

-- Sales can read and update enquiries, but only administrators can delete.
-- Replace the original broad FOR ALL policy so direct Supabase calls cannot
-- bypass the API's administrator-only delete rule.
drop policy if exists staff_manage_enquiries on public.enquiries;
drop policy if exists staff_read_enquiries on public.enquiries;
drop policy if exists staff_insert_enquiries on public.enquiries;
drop policy if exists staff_update_enquiries on public.enquiries;
drop policy if exists admin_delete_enquiries on public.enquiries;

create policy staff_read_enquiries
on public.enquiries for select to authenticated
using (public.has_any_role(array['admin','sales']));

create policy staff_insert_enquiries
on public.enquiries for insert to authenticated
with check (public.has_any_role(array['admin','sales']));

create policy staff_update_enquiries
on public.enquiries for update to authenticated
using (public.has_any_role(array['admin','sales']))
with check (public.has_any_role(array['admin','sales']));

create policy admin_delete_enquiries
on public.enquiries for delete to authenticated
using (public.has_any_role(array['admin']));

-- Append-only audit trail for catalogue and enquiry changes.
create or replace function public.valvtech_write_audit_log()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  target_id uuid;
  details jsonb;
begin
  if tg_op = 'DELETE' then
    target_id := old.id;
    details := jsonb_build_object('before', to_jsonb(old));
  elsif tg_op = 'INSERT' then
    target_id := new.id;
    details := jsonb_build_object('after', to_jsonb(new));
  else
    target_id := new.id;
    details := jsonb_build_object('before', to_jsonb(old), 'after', to_jsonb(new));
  end if;

  insert into public.audit_logs(actor_id, action, entity_table, entity_id, metadata)
  values (auth.uid(), lower(tg_op), tg_table_name, target_id, details);

  if tg_op = 'DELETE' then return old; end if;
  return new;
end;
$$;

drop trigger if exists valvtech_products_audit on public.products;
create trigger valvtech_products_audit
after insert or update or delete on public.products
for each row execute function public.valvtech_write_audit_log();

drop trigger if exists valvtech_enquiries_audit on public.enquiries;
create trigger valvtech_enquiries_audit
after insert or update or delete on public.enquiries
for each row execute function public.valvtech_write_audit_log();

-- Ensure the role helper is executable by authenticated sessions.
grant execute on function public.has_any_role(text[]) to authenticated;
grant execute on function public.is_admin_or_staff() to authenticated;

commit;
