-- ValvTech enterprise workflow extension. Apply after the consolidated base migration.
begin;

create or replace function public.vt_current_role()
returns text language sql stable security definer set search_path=public
as $$ select role::text from public.profiles where id=auth.uid(); $$;

create table if not exists public.dispatches (
  id uuid primary key default gen_random_uuid(),
  dispatch_number text not null unique,
  work_order_id uuid references public.work_orders(id) on delete restrict,
  quotation_id uuid references public.quotations(id) on delete set null,
  customer_name text not null,
  delivery_address text not null,
  carrier text,
  tracking_reference text,
  quantity numeric(14,3) not null check(quantity>0),
  status text not null default 'planned'
    check(status in ('planned','packed','dispatched','delivered','returned','cancelled')),
  planned_dispatch_date date,
  dispatched_at timestamptz,
  delivered_at timestamptz,
  packing_notes text,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.workflow_events (
  id uuid primary key default gen_random_uuid(),
  module text not null,
  record_id uuid not null,
  event_type text not null,
  from_status text,
  to_status text,
  note text,
  actor_id uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

alter table public.work_orders add column if not exists created_by uuid references public.profiles(id) on delete set null;
alter table public.quotations add column if not exists review_by uuid references public.profiles(id);
alter table public.quotations add column if not exists reviewed_at timestamptz;
alter table public.quotations add column if not exists sent_at timestamptz;
alter table public.quotations add column if not exists accepted_at timestamptz;
alter table public.quotations add column if not exists rejected_reason text;
alter table public.quotations add column if not exists customer_reference text;
alter table public.quotation_items add column if not exists tax_rate numeric(7,4) not null default 0 check(tax_rate between 0 and 100);
alter table public.quotation_items add column if not exists tax_amount numeric(14,2) not null default 0;
alter table public.quotation_items add column if not exists sort_order integer not null default 0;
alter table public.inventory_movements add column if not exists unit_cost numeric(14,2);
alter table public.inventory_movements add column if not exists work_order_id uuid references public.work_orders(id);
alter table public.inventory_movements add column if not exists posted boolean not null default true;
alter table public.work_orders add column if not exists quotation_id uuid references public.quotations(id);
alter table public.work_orders add column if not exists assigned_to uuid references public.profiles(id);
alter table public.work_orders add column if not exists priority text not null default 'normal' check(priority in ('low','normal','high','urgent'));
alter table public.work_orders add column if not exists released_at timestamptz;
alter table public.work_orders add column if not exists hold_reason text;
alter table public.quality_inspections add column if not exists signed boolean not null default false;
alter table public.quality_inspections add column if not exists signature_name text;
alter table public.quality_inspections add column if not exists signed_at timestamptz;
alter table public.quality_inspections add column if not exists corrective_action text;

create index if not exists dispatches_status_date_idx on public.dispatches(status,planned_dispatch_date);
create index if not exists workflow_events_record_idx on public.workflow_events(module,record_id,created_at desc);

alter table public.dispatches enable row level security;
alter table public.workflow_events enable row level security;

-- Remove broad starter staff policies on operational tables and replace with role-based policies.
do $$ declare t text; begin
  foreach t in array array['quotations','quotation_items','materials','inventory_movements','work_orders','quality_inspections','dispatches','workflow_events'] loop
    execute format('drop policy if exists staff_manage_%I on public.%I',t,t);
  end loop;
end $$;

create policy quote_access on public.quotations for all to authenticated
using (public.vt_current_role() in ('admin','sales','engineer'))
with check (public.vt_current_role() in ('admin','sales'));
create policy quote_items_access on public.quotation_items for all to authenticated
using (public.vt_current_role() in ('admin','sales','engineer'))
with check (public.vt_current_role() in ('admin','sales'));
create policy materials_read on public.materials for select to authenticated
using (public.vt_current_role() in ('admin','inventory','production','engineer','quality'));
create policy materials_admin_inventory on public.materials for all to authenticated
using (public.vt_current_role() in ('admin','inventory'))
with check (public.vt_current_role() in ('admin','inventory'));
create policy inventory_movement_read on public.inventory_movements for select to authenticated
using (public.vt_current_role() in ('admin','inventory','production','quality','analyst'));
create policy inventory_movement_insert on public.inventory_movements for insert to authenticated
with check (public.vt_current_role() in ('admin','inventory'));
create policy work_order_read on public.work_orders for select to authenticated
using (public.vt_current_role() in ('admin','engineer','production','quality','inventory'));
create policy work_order_write on public.work_orders for insert to authenticated
with check (public.vt_current_role() in ('admin','engineer'));
create policy work_order_update on public.work_orders for update to authenticated
using (public.vt_current_role() in ('admin','engineer','production'))
with check (public.vt_current_role() in ('admin','engineer','production'));
create policy quality_read on public.quality_inspections for select to authenticated
using (public.vt_current_role() in ('admin','quality','engineer','production'));
create policy quality_insert on public.quality_inspections for insert to authenticated
with check (public.vt_current_role() in ('admin','quality'));
create policy quality_update on public.quality_inspections for update to authenticated
using (public.vt_current_role() in ('admin','quality') and (not signed or public.vt_current_role()='admin'))
with check (public.vt_current_role() in ('admin','quality'));
create policy dispatch_read on public.dispatches for select to authenticated
using (public.vt_current_role() in ('admin','sales','inventory','production'));
create policy dispatch_insert on public.dispatches for insert to authenticated
with check (public.vt_current_role() in ('admin','sales','inventory'));
create policy dispatch_update on public.dispatches for update to authenticated
using (public.vt_current_role() in ('admin','sales','inventory'))
with check (public.vt_current_role() in ('admin','sales','inventory'));
create policy workflow_events_read on public.workflow_events for select to authenticated
using (public.vt_current_role() in ('admin','analyst'));
create policy workflow_events_insert on public.workflow_events for insert to authenticated
with check (public.is_admin_or_staff());

-- Inventory movements are immutable. Corrections are compensating transactions.
create or replace function public.vt_block_inventory_mutation()
returns trigger language plpgsql as $$
begin raise exception 'Inventory movements are immutable; post a compensating transaction'; end $$;
drop trigger if exists inventory_movement_no_update on public.inventory_movements;
create trigger inventory_movement_no_update before update or delete on public.inventory_movements
for each row execute function public.vt_block_inventory_mutation();

create or replace function public.vt_post_inventory_movement(
  p_material_id uuid, p_type text, p_quantity numeric, p_reference text default null,
  p_notes text default null, p_unit_cost numeric default null, p_work_order_id uuid default null
) returns uuid language plpgsql security invoker set search_path=public
as $$
declare v_id uuid; v_balance numeric;
begin
  if public.vt_current_role() not in ('admin','inventory') then raise exception 'FORBIDDEN'; end if;
  if p_type not in ('receipt','issue','adjustment','return') or p_quantity<=0 then raise exception 'Invalid movement'; end if;
  perform pg_advisory_xact_lock(hashtext(p_material_id::text));
  select coalesce(sum(case when movement_type in ('receipt','return') then quantity
                           when movement_type='issue' then -quantity
                           else quantity end),0)
    into v_balance from public.inventory_movements
    where material_id=p_material_id and posted=true;
  if p_type='issue' and v_balance<p_quantity then raise exception 'INSUFFICIENT_STOCK'; end if;
  if p_type='adjustment' and p_quantity < 0 then raise exception 'Adjustment quantity must be positive'; end if;
  insert into public.inventory_movements(material_id,movement_type,quantity,reference,notes,created_by,unit_cost,work_order_id,posted)
  values(p_material_id,p_type,p_quantity,nullif(p_reference,''),nullif(p_notes,''),auth.uid(),p_unit_cost,p_work_order_id,true)
  returning id into v_id;
  insert into public.workflow_events(module,record_id,event_type,note,actor_id)
  values('inventory',v_id,p_type,concat('Material ',p_material_id,' · Qty ',p_quantity),auth.uid());
  return v_id;
end $$;

create or replace function public.vt_create_quotation(p_payload jsonb)
returns uuid language plpgsql security invoker set search_path=public
as $$
declare v_id uuid; v_num text; v_item jsonb; v_sub numeric:=0; v_tax numeric:=0;
begin
  if public.vt_current_role() not in ('admin','sales') then raise exception 'FORBIDDEN'; end if;
  v_num := coalesce(nullif(p_payload->>'quote_number',''),'VTQ-'||to_char(now(),'YYMMDD')||'-'||upper(substr(replace(gen_random_uuid()::text,'-',''),1,6)));
  insert into public.quotations(enquiry_id,quote_number,customer_name,customer_email,currency,validity_until,terms,status,created_by,customer_reference)
  values(nullif(p_payload->>'enquiry_id','')::uuid,v_num,p_payload->>'customer_name',p_payload->>'customer_email',
         coalesce(nullif(p_payload->>'currency',''),'INR'),nullif(p_payload->>'validity_until','')::date,
         p_payload->>'terms','draft',auth.uid(),p_payload->>'customer_reference')
  returning id into v_id;
  for v_item in select * from jsonb_array_elements(coalesce(p_payload->'items','[]'::jsonb)) loop
    if coalesce((v_item->>'quantity')::numeric,0)<=0 or coalesce((v_item->>'unit_price')::numeric,-1)<0 then raise exception 'Invalid quotation item'; end if;
    insert into public.quotation_items(quotation_id,product_id,description,quantity,unit,unit_price,tax_rate,line_total,tax_amount,sort_order)
    values(v_id,nullif(v_item->>'product_id','')::uuid,v_item->>'description',(v_item->>'quantity')::numeric,
      coalesce(nullif(v_item->>'unit',''),'Nos'),(v_item->>'unit_price')::numeric,
      coalesce((v_item->>'tax_rate')::numeric,0),
      round((v_item->>'quantity')::numeric*(v_item->>'unit_price')::numeric,2),
      round((v_item->>'quantity')::numeric*(v_item->>'unit_price')::numeric*coalesce((v_item->>'tax_rate')::numeric,0)/100,2),
      coalesce((v_item->>'sort_order')::integer,0));
  end loop;
  select coalesce(sum(line_total),0),coalesce(sum(tax_amount),0) into v_sub,v_tax from public.quotation_items where quotation_id=v_id;
  update public.quotations set subtotal=v_sub,tax_total=v_tax,total=v_sub+v_tax where id=v_id;
  insert into public.workflow_events(module,record_id,event_type,to_status,actor_id)
  values('quotation',v_id,'created','draft',auth.uid());
  return v_id;
end $$;

create or replace function public.vt_transition_work_order(p_id uuid,p_status text,p_note text default null)
returns void language plpgsql security invoker set search_path=public
as $$
declare v_old text; v_role text:=public.vt_current_role();
begin
  select status into v_old from public.work_orders where id=p_id for update;
  if not found then raise exception 'NOT_FOUND'; end if;
  if not (
    (v_role in ('admin','engineer') and (p_status in ('released','cancelled','on_hold') or (v_old='planned' and p_status='planned')))
    or (v_role='production' and ((v_old='released' and p_status='in_progress') or (v_old='in_progress' and p_status in ('on_hold','completed')) or (v_old='on_hold' and p_status in ('in_progress','cancelled'))))
    or (v_role='admin' and p_status in ('planned','released','in_progress','on_hold','completed','cancelled'))
  ) then raise exception 'INVALID_TRANSITION_OR_ROLE'; end if;
  update public.work_orders set status=p_status,
    actual_start=case when p_status='in_progress' and actual_start is null then now() else actual_start end,
    actual_finish=case when p_status='completed' then now() else actual_finish end,
    released_at=case when p_status='released' then now() else released_at end,
    hold_reason=case when p_status='on_hold' then p_note else null end,
    updated_at=now()
  where id=p_id;
  insert into public.workflow_events(module,record_id,event_type,from_status,to_status,note,actor_id)
  values('work_order',p_id,'status_change',v_old,p_status,p_note,auth.uid());
end $$;

create or replace function public.vt_sign_quality_inspection(
  p_work_order_id uuid,p_product_id uuid,p_type text,p_result text,
  p_standard text,p_notes text,p_corrective_action text,p_signature_name text
) returns uuid language plpgsql security invoker set search_path=public
as $$
declare v_id uuid;
begin
  if public.vt_current_role() not in ('admin','quality') then raise exception 'FORBIDDEN'; end if;
  if p_result not in ('pass','fail','conditional') then raise exception 'Invalid result'; end if;
  if length(trim(coalesce(p_signature_name,'')))<2 then raise exception 'Inspector signature name is required'; end if;
  if p_result='fail' and length(trim(coalesce(p_corrective_action,'')))<4 then raise exception 'Corrective action is required for failed inspection'; end if;
  insert into public.quality_inspections(work_order_id,product_id,inspection_type,result,standard_reference,notes,corrective_action,inspected_by,inspected_at,signed,signature_name,signed_at)
  values(p_work_order_id,p_product_id,p_type,p_result,p_standard,p_notes,p_corrective_action,auth.uid(),now(),true,p_signature_name,now())
  returning id into v_id;
  insert into public.workflow_events(module,record_id,event_type,to_status,note,actor_id)
  values('quality',v_id,'signed',p_result,concat(p_type,' · ',p_signature_name),auth.uid());
  return v_id;
end $$;

create or replace function public.vt_create_dispatch(p_payload jsonb)
returns uuid language plpgsql security invoker set search_path=public
as $$
declare v_id uuid; v_wo public.work_orders%rowtype; v_sent numeric;
begin
  if public.vt_current_role() not in ('admin','sales','inventory') then raise exception 'FORBIDDEN'; end if;
  if nullif(p_payload->>'work_order_id','') is not null then
    select * into v_wo from public.work_orders where id=(p_payload->>'work_order_id')::uuid for update;
    if not found then raise exception 'WORK_ORDER_NOT_FOUND'; end if;
    select coalesce(sum(quantity),0) into v_sent from public.dispatches
      where work_order_id=v_wo.id and status not in ('cancelled','returned');
    if (p_payload->>'quantity')::numeric > v_wo.completed_quantity-v_sent then
      raise exception 'DISPATCH_EXCEEDS_COMPLETED_QUANTITY';
    end if;
  end if;
  insert into public.dispatches(dispatch_number,work_order_id,quotation_id,customer_name,delivery_address,carrier,tracking_reference,quantity,planned_dispatch_date,packing_notes,created_by)
  values(coalesce(nullif(p_payload->>'dispatch_number',''),'VTD-'||to_char(now(),'YYMMDD')||'-'||upper(substr(replace(gen_random_uuid()::text,'-',''),1,6))),
    nullif(p_payload->>'work_order_id','')::uuid,nullif(p_payload->>'quotation_id','')::uuid,
    p_payload->>'customer_name',p_payload->>'delivery_address',p_payload->>'carrier',p_payload->>'tracking_reference',
    (p_payload->>'quantity')::numeric,nullif(p_payload->>'planned_dispatch_date','')::date,p_payload->>'packing_notes',auth.uid())
  returning id into v_id;
  insert into public.workflow_events(module,record_id,event_type,to_status,actor_id)
  values('dispatch',v_id,'created','planned',auth.uid());
  return v_id;
end $$;


-- Guard state transitions even when a caller bypasses the supplied UI/API.
create or replace function public.vt_guard_work_order_update()
returns trigger language plpgsql as $$
declare r text:=public.vt_current_role();
begin
  if new.completed_quantity<old.completed_quantity or new.completed_quantity>new.planned_quantity then
    raise exception 'INVALID_WORK_ORDER_OUTPUT';
  end if;
  if new.status is distinct from old.status and not (
    (r in ('admin','engineer') and new.status in ('released','cancelled','on_hold')) or
    (r='production' and ((old.status='released' and new.status='in_progress') or
      (old.status='in_progress' and new.status in ('on_hold','completed')) or
      (old.status='on_hold' and new.status in ('in_progress','cancelled')))) or
    (r='admin' and new.status in ('planned','released','in_progress','on_hold','completed','cancelled'))
  ) then raise exception 'INVALID_TRANSITION_OR_ROLE'; end if;
  return new;
end $$;
drop trigger if exists work_order_guard_update on public.work_orders;
create trigger work_order_guard_update before update on public.work_orders
for each row execute function public.vt_guard_work_order_update();


create or replace function public.vt_guard_quotation_item_mutation()
returns trigger language plpgsql as $$
declare v_status text; r text:=public.vt_current_role(); v_quote_id uuid;
begin
  v_quote_id:=coalesce(new.quotation_id,old.quotation_id);
  select status into v_status from public.quotations where id=v_quote_id;
  if r='sales' and v_status<>'draft' then raise exception 'QUOTATION_ITEMS_LOCKED_AFTER_SUBMISSION'; end if;
  if tg_op='DELETE' then return old; else return new; end if;
end $$;
drop trigger if exists quotation_item_guard on public.quotation_items;
create trigger quotation_item_guard before insert or update or delete on public.quotation_items
for each row execute function public.vt_guard_quotation_item_mutation();

create or replace function public.vt_guard_quotation_update()
returns trigger language plpgsql as $$
declare r text:=public.vt_current_role();
begin
  if r='sales' then
    if old.status <> 'draft' and (to_jsonb(new) - array['status','updated_at','review_by','reviewed_at']) is distinct from (to_jsonb(old) - array['status','updated_at','review_by','reviewed_at']) then
      raise exception 'SALES_CANNOT_EDIT_A_SUBMITTED_QUOTATION';
    end if;
    if new.status is distinct from old.status and not (old.status='draft' and new.status='review') then
      raise exception 'ONLY_ADMIN_CAN_FINALIZE_QUOTATION';
    end if;
    if new.total is distinct from old.total or new.subtotal is distinct from old.subtotal or
       new.tax_total is distinct from old.tax_total or new.customer_email is distinct from old.customer_email or
       new.customer_name is distinct from old.customer_name or new.currency is distinct from old.currency or
       new.quote_number is distinct from old.quote_number then
      raise exception 'SALES_CANNOT_EDIT_PRICING_OR_CUSTOMER_IDENTITY_AFTER_CREATE';
    end if;
  end if;
  return new;
end $$;
drop trigger if exists quotation_guard_update on public.quotations;
create trigger quotation_guard_update before update on public.quotations
for each row execute function public.vt_guard_quotation_update();

create or replace function public.vt_guard_dispatch_update()
returns trigger language plpgsql as $$
declare r text:=public.vt_current_role();
begin
  if new.status is distinct from old.status and not (
    (old.status='planned' and new.status in ('packed','cancelled')) or
    (old.status='packed' and new.status in ('dispatched','cancelled')) or
    (old.status='dispatched' and new.status in ('delivered','returned')) or
    (r='admin' and new.status in ('planned','packed','dispatched','delivered','returned','cancelled'))
  ) then raise exception 'INVALID_DISPATCH_TRANSITION'; end if;
  return new;
end $$;
drop trigger if exists dispatch_guard_update on public.dispatches;
create trigger dispatch_guard_update before update on public.dispatches
for each row execute function public.vt_guard_dispatch_update();

-- Quality sign-offs are append-only evidence. A correction must be a new inspection record.
create or replace function public.vt_block_quality_mutation()
returns trigger language plpgsql as $$
begin raise exception 'Quality inspection records are immutable; create a superseding inspection'; end $$;
drop trigger if exists quality_inspection_immutable on public.quality_inspections;
create trigger quality_inspection_immutable before update or delete on public.quality_inspections
for each row execute function public.vt_block_quality_mutation();

-- Trigger-based audit trail for state changes, not a substitute for external immutable backups.
create or replace function public.vt_audit_workflow_change()
returns trigger language plpgsql security definer set search_path=public
as $$
declare v_id uuid; v_old text; v_new text;
begin
  v_id := coalesce(new.id,old.id);
  v_old := case when tg_op='INSERT' then null else to_jsonb(old)->>'status' end;
  v_new := case when tg_op='DELETE' then null else to_jsonb(new)->>'status' end;
  if tg_op='INSERT' or v_old is distinct from v_new then
    insert into public.workflow_events(module,record_id,event_type,from_status,to_status,actor_id)
    values(tg_table_name,v_id,tg_op,v_old,v_new,auth.uid());
  end if;
  return coalesce(new,old);
end $$;

drop trigger if exists quote_workflow_audit on public.quotations;
create trigger quote_workflow_audit after insert or update on public.quotations
for each row execute function public.vt_audit_workflow_change();
drop trigger if exists work_order_workflow_audit on public.work_orders;
create trigger work_order_workflow_audit after insert or update on public.work_orders
for each row execute function public.vt_audit_workflow_change();
drop trigger if exists dispatch_workflow_audit on public.dispatches;
create trigger dispatch_workflow_audit after insert or update on public.dispatches
for each row execute function public.vt_audit_workflow_change();


-- Record cumulative production output without allowing over-completion or regression.
create or replace function public.vt_record_work_order_output(p_id uuid,p_completed numeric)
returns void language plpgsql security invoker set search_path=public
as $$
declare v_wo public.work_orders%rowtype;
begin
  if public.vt_current_role() not in ('admin','production') then raise exception 'FORBIDDEN'; end if;
  if p_completed<0 then raise exception 'Completed quantity cannot be negative'; end if;
  select * into v_wo from public.work_orders where id=p_id for update;
  if not found then raise exception 'NOT_FOUND'; end if;
  if p_completed>v_wo.planned_quantity then raise exception 'COMPLETED_EXCEEDS_PLAN'; end if;
  if p_completed<v_wo.completed_quantity then raise exception 'OUTPUT_CANNOT_REGRESS'; end if;
  update public.work_orders set completed_quantity=p_completed,updated_at=now() where id=p_id;
  insert into public.workflow_events(module,record_id,event_type,note,actor_id)
  values('work_order',p_id,'output_recorded',concat(p_completed,' / ',v_wo.planned_quantity),auth.uid());
end $$;

create or replace function public.vt_transition_dispatch(
  p_id uuid,p_status text,p_carrier text default null,p_tracking text default null
) returns void language plpgsql security invoker set search_path=public
as $$
declare v_old text; v_role text:=public.vt_current_role();
begin
  select status into v_old from public.dispatches where id=p_id for update;
  if not found then raise exception 'NOT_FOUND'; end if;
  if v_role not in ('admin','sales','inventory') then raise exception 'FORBIDDEN'; end if;
  if not (
    (v_old='planned' and p_status in ('packed','cancelled')) or
    (v_old='packed' and p_status in ('dispatched','cancelled')) or
    (v_old='dispatched' and p_status in ('delivered','returned')) or
    (v_role='admin' and p_status in ('planned','packed','dispatched','delivered','returned','cancelled'))
  ) then raise exception 'INVALID_DISPATCH_TRANSITION'; end if;
  update public.dispatches set status=p_status,carrier=coalesce(p_carrier,carrier),
    tracking_reference=coalesce(p_tracking,tracking_reference),
    dispatched_at=case when p_status='dispatched' then now() else dispatched_at end,
    delivered_at=case when p_status='delivered' then now() else delivered_at end,updated_at=now()
  where id=p_id;
  insert into public.workflow_events(module,record_id,event_type,from_status,to_status,actor_id)
  values('dispatch',p_id,'status_change',v_old,p_status,auth.uid());
end $$;

grant execute on function public.vt_post_inventory_movement(uuid,text,numeric,text,text,numeric,uuid) to authenticated;
grant execute on function public.vt_create_quotation(jsonb) to authenticated;
grant execute on function public.vt_transition_work_order(uuid,text,text) to authenticated;
grant execute on function public.vt_record_work_order_output(uuid,numeric) to authenticated;
grant execute on function public.vt_transition_dispatch(uuid,text,text,text) to authenticated;
grant execute on function public.vt_sign_quality_inspection(uuid,uuid,text,text,text,text,text,text) to authenticated;
grant execute on function public.vt_create_dispatch(jsonb) to authenticated;

commit;
