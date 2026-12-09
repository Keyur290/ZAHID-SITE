-- ValvTech role/workflow hardening.
-- Run only AFTER 202611150002_valvtech_production_compatibility.sql
-- and enterprise-workflows.sql have completed successfully.
-- This migration removes direct table-write paths for ledger/sign-off/dispatch
-- records and routes those mutations through the checked workflow functions.

begin;

-- Fail early if this patch is being applied to the wrong database state.
do $$
begin
  if to_regclass('public.profiles') is null
     or to_regclass('public.enquiries') is null
     or to_regclass('public.products') is null
     or to_regclass('public.quotations') is null
     or to_regclass('public.quotation_items') is null
     or to_regclass('public.materials') is null
     or to_regclass('public.inventory_movements') is null
     or to_regclass('public.work_orders') is null
     or to_regclass('public.quality_inspections') is null
     or to_regclass('public.dispatches') is null
     or to_regclass('public.workflow_events') is null then
    raise exception 'ValvTech base and enterprise workflow migrations must be applied first';
  end if;
end $$;

-- Role helper is server-controlled and cannot be called by anonymous users.
create or replace function public.vt_current_role()
returns text language sql stable security definer set search_path = public
as $$ select role::text from public.profiles where id = auth.uid(); $$;
revoke all on function public.vt_current_role() from public;
grant execute on function public.vt_current_role() to authenticated;

-- Sales may submit a draft for review. Only administrators may send, accept,
-- reject or expire a quotation. This is the only status mutation entry point.
create or replace function public.vt_transition_quotation(
  p_id uuid,
  p_status text,
  p_rejected_reason text default null
) returns void
language plpgsql security definer set search_path = public
as $$
declare
  v_old text;
  v_role text := public.vt_current_role();
begin
  if v_role not in ('admin','sales') then raise exception 'FORBIDDEN'; end if;
  select status into v_old from public.quotations where id = p_id for update;
  if not found then raise exception 'NOT_FOUND'; end if;

  if v_role = 'sales' then
    if not (v_old = 'draft' and p_status = 'review') then
      raise exception 'SALES_CAN_ONLY_SUBMIT_DRAFT_FOR_REVIEW';
    end if;
  else
    if not (
      (v_old = 'draft' and p_status = 'review') or
      (v_old = 'review' and p_status in ('sent','rejected','expired')) or
      (v_old = 'sent' and p_status in ('accepted','rejected','expired'))
    ) then raise exception 'INVALID_QUOTATION_TRANSITION'; end if;
  end if;

  if p_status = 'rejected' and length(trim(coalesce(p_rejected_reason,''))) < 4 then
    raise exception 'REJECTION_REASON_REQUIRED';
  end if;

  update public.quotations set
    status = p_status,
    review_by = case when p_status = 'review' then auth.uid() else review_by end,
    reviewed_at = case when p_status = 'review' then now() else reviewed_at end,
    sent_at = case when p_status = 'sent' then now() else sent_at end,
    accepted_at = case when p_status = 'accepted' then now() else accepted_at end,
    rejected_reason = case when p_status = 'rejected' then nullif(trim(p_rejected_reason),'') else rejected_reason end,
    updated_at = now()
  where id = p_id;
end $$;

-- Draft quotation totals are populated by vt_create_quotation after its line
-- items have been inserted. Sales cannot directly update quotation rows because
-- the RLS policy below is read-only for sales; the trigger protects submitted rows.
create or replace function public.vt_guard_quotation_update()
returns trigger language plpgsql as $$
declare r text := public.vt_current_role();
begin
  if r = 'sales' then
    if old.status <> 'draft' and
       (to_jsonb(new) - array['status','updated_at','review_by','reviewed_at','sent_at','accepted_at','rejected_reason'])
       is distinct from
       (to_jsonb(old) - array['status','updated_at','review_by','reviewed_at','sent_at','accepted_at','rejected_reason']) then
      raise exception 'SALES_CANNOT_EDIT_A_SUBMITTED_QUOTATION';
    end if;
    if new.status is distinct from old.status and not (old.status = 'draft' and new.status = 'review') then
      raise exception 'SALES_CAN_ONLY_SUBMIT_DRAFT_FOR_REVIEW';
    end if;
  end if;
  return new;
end $$;

-- Privileged workflow functions still check vt_current_role internally. They
-- run as the function owner so users do not need broad direct-write RLS grants.
alter function public.vt_post_inventory_movement(uuid,text,numeric,text,text,numeric,uuid) security definer;
alter function public.vt_post_inventory_movement(uuid,text,numeric,text,text,numeric,uuid) set search_path to public;
alter function public.vt_create_quotation(jsonb) security definer;
alter function public.vt_create_quotation(jsonb) set search_path to public;
alter function public.vt_transition_work_order(uuid,text,text) security definer;
alter function public.vt_transition_work_order(uuid,text,text) set search_path to public;
alter function public.vt_record_work_order_output(uuid,numeric) security definer;
alter function public.vt_record_work_order_output(uuid,numeric) set search_path to public;
alter function public.vt_sign_quality_inspection(uuid,uuid,text,text,text,text,text,text) security definer;
alter function public.vt_sign_quality_inspection(uuid,uuid,text,text,text,text,text,text) set search_path to public;
alter function public.vt_create_dispatch(jsonb) security definer;
alter function public.vt_create_dispatch(jsonb) set search_path to public;
alter function public.vt_transition_dispatch(uuid,text,text,text) security definer;
alter function public.vt_transition_dispatch(uuid,text,text,text) set search_path to public;

revoke all on function public.vt_transition_quotation(uuid,text,text) from public;
grant execute on function public.vt_transition_quotation(uuid,text,text) to authenticated;
revoke all on function public.vt_post_inventory_movement(uuid,text,numeric,text,text,numeric,uuid) from public;
revoke all on function public.vt_create_quotation(jsonb) from public;
revoke all on function public.vt_transition_work_order(uuid,text,text) from public;
revoke all on function public.vt_record_work_order_output(uuid,numeric) from public;
revoke all on function public.vt_sign_quality_inspection(uuid,uuid,text,text,text,text,text,text) from public;
revoke all on function public.vt_create_dispatch(jsonb) from public;
revoke all on function public.vt_transition_dispatch(uuid,text,text,text) from public;
grant execute on function public.vt_post_inventory_movement(uuid,text,numeric,text,text,numeric,uuid) to authenticated;
grant execute on function public.vt_create_quotation(jsonb) to authenticated;
grant execute on function public.vt_transition_work_order(uuid,text,text) to authenticated;
grant execute on function public.vt_record_work_order_output(uuid,numeric) to authenticated;
grant execute on function public.vt_sign_quality_inspection(uuid,uuid,text,text,text,text,text,text) to authenticated;
grant execute on function public.vt_create_dispatch(jsonb) to authenticated;
grant execute on function public.vt_transition_dispatch(uuid,text,text,text) to authenticated;

-- Remove known broad policies before installing a narrow policy matrix.
drop policy if exists staff_manage_products on public.products;
drop policy if exists staff_manage_product_categories on public.product_categories;
drop policy if exists staff_manage_product_media on public.product_media;
drop policy if exists staff_manage_enquiries on public.enquiries;
drop policy if exists customer_read_own_enquiries on public.enquiries;
drop policy if exists staff_read_enquiries on public.enquiries;
drop policy if exists staff_insert_enquiries on public.enquiries;
drop policy if exists staff_update_enquiries on public.enquiries;
drop policy if exists admin_delete_enquiries on public.enquiries;
drop policy if exists quote_access on public.quotations;
drop policy if exists quote_items_access on public.quotation_items;
drop policy if exists staff_manage_quotations on public.quotations;
drop policy if exists staff_manage_quotation_items on public.quotation_items;
drop policy if exists materials_read on public.materials;
drop policy if exists materials_admin_inventory on public.materials;
drop policy if exists staff_manage_materials on public.materials;
drop policy if exists inventory_movement_read on public.inventory_movements;
drop policy if exists inventory_movement_insert on public.inventory_movements;
drop policy if exists staff_manage_inventory_movements on public.inventory_movements;
drop policy if exists work_order_read on public.work_orders;
drop policy if exists work_order_write on public.work_orders;
drop policy if exists work_order_update on public.work_orders;
drop policy if exists staff_manage_work_orders on public.work_orders;
drop policy if exists quality_read on public.quality_inspections;
drop policy if exists quality_insert on public.quality_inspections;
drop policy if exists quality_update on public.quality_inspections;
drop policy if exists staff_manage_quality_inspections on public.quality_inspections;
drop policy if exists dispatch_read on public.dispatches;
drop policy if exists dispatch_insert on public.dispatches;
drop policy if exists dispatch_update on public.dispatches;
drop policy if exists workflow_events_read on public.workflow_events;
drop policy if exists workflow_events_insert on public.workflow_events;
drop policy if exists staff_manage_dispatches on public.dispatches;
drop policy if exists staff_manage_workflow_events on public.workflow_events;
drop policy if exists staff_manage_audit_logs on public.audit_logs;
drop policy if exists admin_read_audit_logs on public.audit_logs;

drop policy if exists products_staff_read on public.products;
drop policy if exists products_staff_insert on public.products;
drop policy if exists products_staff_update on public.products;
drop policy if exists products_staff_delete on public.products;
drop policy if exists categories_staff_manage on public.product_categories;
drop policy if exists media_staff_manage on public.product_media;
drop policy if exists quote_staff_read on public.quotations;
drop policy if exists quote_items_staff_read on public.quotation_items;
drop policy if exists materials_staff_read on public.materials;
drop policy if exists materials_staff_insert on public.materials;
drop policy if exists materials_staff_update on public.materials;
drop policy if exists materials_admin_delete on public.materials;
drop policy if exists inventory_movements_staff_read on public.inventory_movements;
drop policy if exists work_orders_staff_read on public.work_orders;
drop policy if exists work_orders_staff_insert on public.work_orders;
drop policy if exists quality_inspections_staff_read on public.quality_inspections;
drop policy if exists dispatches_staff_read on public.dispatches;
drop policy if exists workflow_events_staff_read on public.workflow_events;
drop policy if exists audit_logs_admin_read on public.audit_logs;

-- Public catalogue policies from the base migration remain in place. These
-- policies add the authenticated staff write scope without granting all staff CRUD.
create policy products_staff_read on public.products for select to authenticated
using (public.has_any_role(array['admin','engineer']));
create policy products_staff_insert on public.products for insert to authenticated
with check (public.has_any_role(array['admin','engineer']));
create policy products_staff_update on public.products for update to authenticated
using (public.has_any_role(array['admin','engineer']))
with check (public.has_any_role(array['admin','engineer']));
create policy products_staff_delete on public.products for delete to authenticated
using (public.has_any_role(array['admin','engineer']));

create policy categories_staff_manage on public.product_categories for all to authenticated
using (public.has_any_role(array['admin','engineer']))
with check (public.has_any_role(array['admin','engineer']));
create policy media_staff_manage on public.product_media for all to authenticated
using (public.has_any_role(array['admin','engineer']))
with check (public.has_any_role(array['admin','engineer']));

-- Anonymous/customer enquiry insertion is intentionally absent. The verified
-- website endpoint inserts with the server-only service-role key after OTP proof.
create policy customer_read_own_enquiries on public.enquiries for select to authenticated
using (customer_id = auth.uid() and public.has_any_role(array['customer']));
create policy staff_read_enquiries on public.enquiries for select to authenticated
using (public.has_any_role(array['admin','sales']));
create policy staff_insert_enquiries on public.enquiries for insert to authenticated
with check (public.has_any_role(array['admin','sales']));
create policy staff_update_enquiries on public.enquiries for update to authenticated
using (public.has_any_role(array['admin','sales']))
with check (public.has_any_role(array['admin','sales']));
create policy admin_delete_enquiries on public.enquiries for delete to authenticated
using (public.has_any_role(array['admin']));

-- Engineers can inspect quotations but cannot create, edit or delete them.
create policy quote_staff_read on public.quotations for select to authenticated
using (public.has_any_role(array['admin','sales','engineer']));
-- No direct INSERT: create via vt_create_quotation().
-- No direct UPDATE/DELETE: quotation status changes use vt_transition_quotation().
create policy quote_items_staff_read on public.quotation_items for select to authenticated
using (public.has_any_role(array['admin','sales','engineer']));
-- Quote line-item writes are performed only by the checked quotation RPC.

create policy materials_staff_read on public.materials for select to authenticated
using (public.has_any_role(array['admin','inventory','production','engineer','quality']));
create policy materials_staff_insert on public.materials for insert to authenticated
with check (public.has_any_role(array['admin','inventory']));
create policy materials_staff_update on public.materials for update to authenticated
using (public.has_any_role(array['admin','inventory']))
with check (public.has_any_role(array['admin','inventory']));
create policy materials_admin_delete on public.materials for delete to authenticated
using (public.has_any_role(array['admin']));

create policy inventory_movements_staff_read on public.inventory_movements for select to authenticated
using (public.has_any_role(array['admin','inventory','production','quality','analyst']));
-- No direct INSERT/UPDATE/DELETE: post via vt_post_inventory_movement().

create policy work_orders_staff_read on public.work_orders for select to authenticated
using (public.has_any_role(array['admin','engineer','production','quality','inventory']));
create policy work_orders_staff_insert on public.work_orders for insert to authenticated
with check (public.has_any_role(array['admin','engineer']));
-- No direct UPDATE/DELETE: use transition/output RPCs.

create policy quality_inspections_staff_read on public.quality_inspections for select to authenticated
using (public.has_any_role(array['admin','quality','engineer','production']));
-- No direct INSERT/UPDATE/DELETE: signed records are created via the sign-off RPC.

create policy dispatches_staff_read on public.dispatches for select to authenticated
using (public.has_any_role(array['admin','sales','inventory','production']));
-- No direct INSERT/UPDATE/DELETE: use dispatch create/transition RPCs.

create policy workflow_events_staff_read on public.workflow_events for select to authenticated
using (public.has_any_role(array['admin','analyst']));
-- Workflow events are written only by trusted RPCs and database triggers.

create policy audit_logs_admin_read on public.audit_logs for select to authenticated
using (public.has_any_role(array['admin']));
-- Audit logs are written by trusted database triggers, never by browser clients.

commit;
