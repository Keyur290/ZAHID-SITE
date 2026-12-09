-- Product image/AR approval and traceable manufacturing route cards.
-- Apply once after the consolidated ValvTech production and workflow migrations.
begin;

alter table public.product_media add column if not exists verified_by uuid references public.profiles(id) on delete set null;
alter table public.product_media add column if not exists verified_at timestamptz;
drop policy if exists media_staff_manage on public.product_media;
drop policy if exists staff_manage_product_media on public.product_media;
drop policy if exists product_media_staff_read on public.product_media;
drop policy if exists product_media_staff_insert on public.product_media;
drop policy if exists product_media_staff_update on public.product_media;
drop policy if exists product_media_admin_delete on public.product_media;
create policy product_media_staff_read on public.product_media for select to authenticated
  using (public.has_any_role(array['admin','engineer','quality']));
create policy product_media_staff_insert on public.product_media for insert to authenticated
  with check (public.has_any_role(array['admin','engineer']));
create policy product_media_staff_update on public.product_media for update to authenticated
  using (public.has_any_role(array['admin','engineer','quality']))
  with check (public.has_any_role(array['admin','engineer','quality']) and (verified=false or public.has_any_role(array['admin','quality'])));
create policy product_media_admin_delete on public.product_media for delete to authenticated
  using (public.has_any_role(array['admin']));
grant select, insert, update, delete on public.product_media to authenticated;

create table if not exists public.product_models (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products(id) on delete cascade,
  glb_storage_path text not null,
  usdz_storage_path text,
  model_revision text,
  source_note text,
  verified boolean not null default false,
  verified_by uuid references public.profiles(id) on delete set null,
  verified_at timestamptz,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint product_models_glb_path_nonempty check (length(trim(glb_storage_path)) > 0)
);
create index if not exists product_models_public_idx on public.product_models(product_id, verified, updated_at desc);
alter table public.product_models enable row level security;
grant select on public.product_models to anon, authenticated;
grant insert, update on public.product_models to authenticated;
drop policy if exists product_models_public_read on public.product_models;
drop policy if exists product_models_staff_read on public.product_models;
drop policy if exists product_models_staff_insert on public.product_models;
drop policy if exists product_models_staff_update on public.product_models;
create policy product_models_public_read on public.product_models for select to anon, authenticated
  using (verified = true and exists(select 1 from public.products p where p.id=product_id and p.status='published'));
create policy product_models_staff_read on public.product_models for select to authenticated
  using (public.has_any_role(array['admin','engineer','quality']));
create policy product_models_staff_insert on public.product_models for insert to authenticated
  with check (public.has_any_role(array['admin','engineer','quality']) and created_by=auth.uid());
create policy product_models_staff_update on public.product_models for update to authenticated
  using (public.has_any_role(array['admin','engineer','quality']))
  with check (public.has_any_role(array['admin','engineer','quality']) and (verified=false or public.has_any_role(array['admin','quality'])));

-- Keep AR files in the existing private product bucket. Only a verified model
-- attached to a published product may be downloaded by public catalogue users.
drop policy if exists valvtech_verified_product_model_read on storage.objects;
create policy valvtech_verified_product_model_read on storage.objects for select to anon, authenticated
  using (bucket_id='valvtech-public' and exists (
    select 1 from public.product_models m join public.products p on p.id=m.product_id
    where (m.glb_storage_path=storage.objects.name or m.usdz_storage_path=storage.objects.name)
      and ((m.verified=true and p.status='published') or public.has_any_role(array['admin','engineer','quality']))
  ));

create table if not exists public.work_order_route_steps (
  id uuid primary key default gen_random_uuid(),
  work_order_id uuid not null references public.work_orders(id) on delete restrict,
  step_order integer not null check (step_order > 0),
  operation_code text,
  operation_name text not null,
  work_instruction_reference text,
  drawing_reference text,
  drawing_revision text,
  material_heat_number text,
  material_certificate_reference text,
  inspection_plan_reference text,
  quality_inspection_id uuid references public.quality_inspections(id) on delete restrict,
  status text not null default 'queued' check (status in ('queued','in_progress','on_hold','passed','failed','voided')),
  result_notes text,
  evidence jsonb not null default '{}'::jsonb,
  signed_by uuid references public.profiles(id) on delete set null,
  signed_by_name text,
  signed_at timestamptz,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(work_order_id,step_order),
  check (status not in ('passed','failed') or (signed_by is not null and signed_at is not null and nullif(trim(signed_by_name),'') is not null))
);
create index if not exists work_order_route_steps_order_idx on public.work_order_route_steps(work_order_id,step_order);
alter table public.work_order_route_steps enable row level security;
grant select, insert, update on public.work_order_route_steps to authenticated;
drop policy if exists route_steps_staff_read on public.work_order_route_steps;
drop policy if exists route_steps_staff_insert on public.work_order_route_steps;
drop policy if exists route_steps_staff_update on public.work_order_route_steps;
create policy route_steps_staff_read on public.work_order_route_steps for select to authenticated
  using (public.has_any_role(array['admin','engineer','production','quality','inventory']));
create policy route_steps_staff_insert on public.work_order_route_steps for insert to authenticated
  with check (public.has_any_role(array['admin','engineer']) and created_by=auth.uid());
create policy route_steps_staff_update on public.work_order_route_steps for update to authenticated
  using (public.has_any_role(array['admin','engineer','production','quality']))
  with check (public.has_any_role(array['admin','engineer','production','quality']));
-- Route events are append-only. Workflow rows are voided with a reason instead
-- of being physically deleted, preserving the manufacturing audit trail.
create table if not exists public.work_order_route_events (
  id uuid primary key default gen_random_uuid(),
  route_step_id uuid not null references public.work_order_route_steps(id) on delete restrict,
  action text not null,
  from_status text,
  to_status text,
  note text,
  actor_id uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);
alter table public.work_order_route_events enable row level security;
grant select on public.work_order_route_events to authenticated;
drop policy if exists route_events_staff_read on public.work_order_route_events;
create policy route_events_staff_read on public.work_order_route_events for select to authenticated
  using (public.has_any_role(array['admin','engineer','production','quality','inventory']));
create or replace function public.vt_guard_route_step_change()
returns trigger language plpgsql security invoker set search_path=public
as $$
declare r text;
begin
  select role::text into r from public.profiles where id=auth.uid();
  if TG_OP='INSERT' then
    if r not in ('admin','engineer') then raise exception 'INVALID_ROUTE_STEP_CREATOR_ROLE'; end if;
    if new.created_by is distinct from auth.uid() then raise exception 'INVALID_ROUTE_STEP_CREATOR'; end if;
    return new;
  end if;
  if r in ('production','quality') and
    (to_jsonb(new) - array['status','result_notes','evidence','quality_inspection_id','signed_by','signed_by_name','signed_at','updated_at']) is distinct from
    (to_jsonb(old) - array['status','result_notes','evidence','quality_inspection_id','signed_by','signed_by_name','signed_at','updated_at']) then
    raise exception 'ROUTE_REFERENCES_ENGINEERING_CONTROLLED';
  end if;
  if new.status is distinct from old.status then
    if old.status='queued' and new.status='in_progress' and r in ('admin','engineer','production') then null;
    elsif old.status='in_progress' and new.status in ('on_hold','voided') and r in ('admin','engineer','production') then null;
    elsif old.status='in_progress' and new.status in ('passed','failed') and r in ('admin','quality') then null;
    elsif old.status='on_hold' and new.status in ('in_progress','voided') and r in ('admin','engineer','production') then null;
    elsif old.status='failed' and new.status in ('in_progress','voided') and r in ('admin','engineer','production') then null;
    else raise exception 'INVALID_ROUTE_STEP_TRANSITION';
    end if;
  end if;
  if new.status in ('passed','failed') and (r not in ('admin','quality') or new.signed_by is distinct from auth.uid() or new.signed_at is null or nullif(trim(new.signed_by_name),'') is null) then
    raise exception 'ROUTE_STEP_SIGNOFF_REQUIRED';
  end if;
  if new.status='voided' and r not in ('admin','engineer') then raise exception 'ROUTE_STEP_VOID_ROLE_REQUIRED'; end if;
  new.updated_at=now();
  return new;
end;
$$;
drop trigger if exists work_order_route_step_guard on public.work_order_route_steps;
create trigger work_order_route_step_guard before insert or update on public.work_order_route_steps
  for each row execute function public.vt_guard_route_step_change();
create or replace function public.vt_audit_route_step_change()
returns trigger language plpgsql security definer set search_path=public
as $$
begin
  if TG_OP='INSERT' then
    insert into public.work_order_route_events(route_step_id,action,to_status,note,actor_id)
    values(new.id,'created',new.status,new.result_notes,auth.uid());
    return new;
  end if;
  insert into public.work_order_route_events(route_step_id,action,from_status,to_status,note,actor_id)
  values(new.id,case when old.status is distinct from new.status then 'status_changed' else 'record_updated' end,
    old.status,new.status,new.result_notes,auth.uid());
  return new;
end;
$$;
drop trigger if exists work_order_route_step_audit on public.work_order_route_steps;
create trigger work_order_route_step_audit after insert or update on public.work_order_route_steps
  for each row execute function public.vt_audit_route_step_change();

commit;
