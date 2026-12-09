-- Consolidated ValvTech/Valson migration. Apply once in Supabase SQL Editor after taking a backup.
-- This replaces the four project migration files; do not run those files separately as well.
-- Existing legacy products/enquiries/customer_profiles data is retained.
BEGIN;

-- ValvTech initial production data model. Review and run in Supabase SQL Editor.
-- This schema intentionally does not grant anonymous access to private business records.
create extension if not exists pgcrypto;

do $$ begin create type public.app_role as enum ('customer','sales','engineer','quality','production','inventory','analyst','admin'); exception when duplicate_object then null; end $$;
do $$ begin create type public.record_status as enum ('draft','published','archived'); exception when duplicate_object then null; end $$;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text,
  company text,
  role public.app_role not null default 'customer',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create or replace function public.is_admin_or_staff()
returns boolean language sql stable security definer set search_path = public
as $$ select exists(select 1 from public.profiles p where p.id = auth.uid() and p.role in ('admin','sales','engineer','quality','production','inventory','analyst')); $$;

create or replace function public.touch_updated_at()
returns trigger language plpgsql as $$ begin new.updated_at = now(); return new; end; $$;

do $$ begin
  if not exists (select 1 from pg_trigger where tgname='profiles_touch_updated_at') then
    create trigger profiles_touch_updated_at before update on public.profiles for each row execute function public.touch_updated_at();
  end if;
end $$;

create table if not exists public.product_categories (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  slug text not null unique,
  description text,
  sort_order int not null default 0,
  status public.record_status not null default 'draft',
  created_at timestamptz not null default now()
);
create table if not exists public.products (
  id uuid primary key default gen_random_uuid(),
  category_id uuid references public.product_categories(id) on delete set null,
  sku text unique,
  slug text not null unique,
  name text not null,
  summary text,
  description text,
  material_options text[] not null default '{}',
  size_range text,
  pressure_class text,
  end_connections text[] not null default '{}',
  standards text[] not null default '{}',
  datasheet_path text,
  status public.record_status not null default 'draft',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Legacy compatibility: the original website schema used category/material/pressure_rating/
-- temperature_rating/connection_type/specifications/images/is_active. Keep those columns and
-- their data; the new normalized fields are additive.
alter table public.products add column if not exists category text;
alter table public.products add column if not exists material text;
alter table public.products add column if not exists pressure_rating text;
alter table public.products add column if not exists temperature_rating text;
alter table public.products add column if not exists connection_type text;
alter table public.products add column if not exists specifications jsonb;
alter table public.products add column if not exists images text[];
alter table public.products add column if not exists is_active boolean default true;
alter table public.products add column if not exists category_id uuid references public.product_categories(id) on delete set null;
alter table public.products add column if not exists sku text;
alter table public.products add column if not exists summary text;
alter table public.products add column if not exists material_options text[] default '{}'::text[];
alter table public.products add column if not exists size_range text;
alter table public.products add column if not exists pressure_class text;
alter table public.products add column if not exists end_connections text[] default '{}'::text[];
alter table public.products add column if not exists standards text[] default '{}'::text[];
alter table public.products add column if not exists datasheet_path text;
alter table public.products add column if not exists status public.record_status;
alter table public.products alter column id set default gen_random_uuid();
alter table public.products alter column category drop not null;
update public.products
set material_options = case when coalesce(array_length(material_options,1),0)=0 and nullif(trim(material),'') is not null then array[material] else coalesce(material_options,'{}'::text[]) end,
    pressure_class = coalesce(nullif(pressure_class,''), nullif(pressure_rating,'')),
    end_connections = case when coalesce(array_length(end_connections,1),0)=0 and nullif(trim(connection_type),'') is not null then array[connection_type] else coalesce(end_connections,'{}'::text[]) end,
    status = coalesce(status, case when coalesce(is_active,true) then 'published'::public.record_status else 'draft'::public.record_status end)
where true;
alter table public.products alter column material_options set default '{}'::text[];
alter table public.products alter column material_options set not null;
alter table public.products alter column end_connections set default '{}'::text[];
alter table public.products alter column end_connections set not null;
alter table public.products alter column standards set default '{}'::text[];
alter table public.products alter column standards set not null;
alter table public.products alter column status set default 'draft';
alter table public.products alter column status set not null;

create table if not exists public.product_media (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products(id) on delete cascade,
  storage_path text,
  external_url text,
  alt_text text not null,
  view_angle text not null default 'primary',
  sort_order int not null default 0,
  is_primary boolean not null default false,
  verified boolean not null default false,
  created_at timestamptz not null default now(),
  constraint product_media_source_check check ((storage_path is not null)::int + (external_url is not null)::int = 1)
);

create table if not exists public.enquiries (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid references public.profiles(id) on delete set null,
  name text not null check (char_length(name) between 2 and 120),
  email text not null,
  company text,
  need text not null,
  message text not null,
  product_id uuid references public.products(id) on delete set null,
  status text not null default 'new' check (status in ('new','assigned','in_progress','quoted','closed','spam')),
  assigned_to uuid references public.profiles(id) on delete set null,
  source text not null default 'website',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
-- Upgrade the earlier ValvTech/HybTech starter enquiry table safely when reusing its Supabase project.
alter table public.enquiries add column if not exists customer_id uuid references public.profiles(id) on delete set null;
alter table public.enquiries add column if not exists message text;
update public.enquiries set message = 'Legacy enquiry imported before message capture was added.' where message is null;
alter table public.enquiries alter column message set not null;
alter table public.enquiries add column if not exists product_id uuid references public.products(id) on delete set null;
alter table public.enquiries add column if not exists assigned_to uuid references public.profiles(id) on delete set null;
alter table public.enquiries add column if not exists source text not null default 'website';
alter table public.enquiries add column if not exists updated_at timestamptz not null default now();
do $$ declare c record; begin
  for c in
    select conname from pg_constraint
    where conrelid='public.enquiries'::regclass and contype='c'
      and pg_get_constraintdef(oid) ilike '%status%'
  loop
    execute format('alter table public.enquiries drop constraint %I', c.conname);
  end loop;
end $$;
alter table public.enquiries add constraint enquiries_status_allowed_check
  check (status in ('new','assigned','in_progress','quoted','closed','spam')) not valid;

-- Legacy compatibility: preserve customer_name/company_name/phone while exposing the
-- current API fields name/company/need. The sync trigger below keeps both naming schemes usable.
alter table public.enquiries add column if not exists customer_name text;
alter table public.enquiries add column if not exists company_name text;
alter table public.enquiries add column if not exists phone text;
alter table public.enquiries add column if not exists name text;
alter table public.enquiries add column if not exists company text;
alter table public.enquiries add column if not exists need text;
alter table public.enquiries add column if not exists email text;
alter table public.enquiries add column if not exists message text;
alter table public.enquiries add column if not exists created_at timestamptz default now();
alter table public.enquiries add column if not exists updated_at timestamptz default now();
alter table public.enquiries alter column id set default gen_random_uuid();
update public.enquiries
set name = coalesce(nullif(trim(name),''), nullif(trim(customer_name),''), 'Legacy customer'),
    customer_name = coalesce(nullif(trim(customer_name),''), nullif(trim(name),''), 'Legacy customer'),
    company = coalesce(nullif(trim(company),''), nullif(trim(company_name),'')),
    company_name = coalesce(nullif(trim(company_name),''), nullif(trim(company),'')),
    need = coalesce(nullif(trim(need),''), 'General enquiry'),
    message = coalesce(nullif(trim(message),''), 'Legacy enquiry imported before message capture was added.'),
    created_at = coalesce(created_at, now()),
    updated_at = coalesce(updated_at, created_at, now());
alter table public.enquiries alter column name set not null;
alter table public.enquiries alter column need set default 'General enquiry';
alter table public.enquiries alter column need set not null;
alter table public.enquiries alter column message set not null;
alter table public.enquiries alter column created_at set default now();
alter table public.enquiries alter column updated_at set default now();

do $$ begin
  if not exists (select 1 from pg_constraint where conrelid='public.enquiries'::regclass and conname='enquiries_name_length_check') then
    alter table public.enquiries add constraint enquiries_name_length_check check (char_length(name) between 2 and 120) not valid;
  end if;
end $$;


create table if not exists public.quotations (
  id uuid primary key default gen_random_uuid(),
  enquiry_id uuid references public.enquiries(id) on delete set null,
  quote_number text not null unique,
  customer_name text not null,
  customer_email text not null,
  currency char(3) not null default 'INR',
  subtotal numeric(14,2),
  tax_total numeric(14,2),
  total numeric(14,2),
  validity_until date,
  terms text,
  status text not null default 'draft' check (status in ('draft','review','sent','accepted','rejected','expired')),
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table if not exists public.quotation_items (
  id uuid primary key default gen_random_uuid(),
  quotation_id uuid not null references public.quotations(id) on delete cascade,
  product_id uuid references public.products(id) on delete set null,
  description text not null,
  quantity numeric(14,3) not null check (quantity > 0),
  unit text not null default 'Nos',
  unit_price numeric(14,2),
  line_total numeric(14,2)
);

create table if not exists public.materials (
  id uuid primary key default gen_random_uuid(),
  material_code text unique,
  name text not null,
  grade text,
  unit text not null default 'Nos',
  reorder_level numeric(14,3) not null default 0,
  active boolean not null default true,
  created_at timestamptz not null default now()
);
create table if not exists public.inventory_movements (
  id uuid primary key default gen_random_uuid(),
  material_id uuid references public.materials(id) on delete restrict,
  movement_type text not null check (movement_type in ('receipt','issue','adjustment','return')),
  quantity numeric(14,3) not null check (quantity > 0),
  reference text,
  notes text,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);
create table if not exists public.work_orders (
  id uuid primary key default gen_random_uuid(),
  work_order_number text not null unique,
  product_id uuid references public.products(id) on delete set null,
  planned_quantity numeric(14,3) not null check (planned_quantity > 0),
  completed_quantity numeric(14,3) not null default 0,
  status text not null default 'planned' check (status in ('planned','released','in_progress','on_hold','completed','cancelled')),
  planned_start date,
  planned_finish date,
  actual_start timestamptz,
  actual_finish timestamptz,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table if not exists public.quality_inspections (
  id uuid primary key default gen_random_uuid(),
  work_order_id uuid references public.work_orders(id) on delete set null,
  product_id uuid references public.products(id) on delete set null,
  inspection_type text not null,
  result text not null check (result in ('pending','pass','fail','conditional')),
  standard_reference text,
  report_path text,
  inspected_by uuid references public.profiles(id) on delete set null,
  inspected_at timestamptz,
  notes text,
  created_at timestamptz not null default now()
);
create table if not exists public.ai_conversations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.profiles(id) on delete cascade,
  session_key text,
  title text,
  created_at timestamptz not null default now()
);
create table if not exists public.ai_messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.ai_conversations(id) on delete cascade,
  role text not null check (role in ('user','assistant','system','tool')),
  content text not null,
  citations jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);
create table if not exists public.analytics_snapshots (
  id uuid primary key default gen_random_uuid(),
  metric_key text not null,
  period_start date not null,
  period_end date not null,
  dimension jsonb not null default '{}'::jsonb,
  metric_value numeric,
  source_note text,
  created_at timestamptz not null default now(),
  unique(metric_key,period_start,period_end,dimension)
);
create table if not exists public.forecast_runs (
  id uuid primary key default gen_random_uuid(),
  forecast_type text not null,
  target_period date not null,
  model_version text not null,
  point_estimate numeric,
  lower_bound numeric,
  upper_bound numeric,
  confidence_level numeric,
  input_window_start date,
  input_window_end date,
  assumptions jsonb not null default '{}'::jsonb,
  evaluation jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  check (lower_bound is null or upper_bound is null or lower_bound <= upper_bound)
);
create table if not exists public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references public.profiles(id) on delete set null,
  action text not null,
  entity_table text not null,
  entity_id uuid,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists products_category_status_idx on public.products(category_id,status);
create index if not exists enquiries_created_status_idx on public.enquiries(created_at desc,status);
create index if not exists quotations_status_idx on public.quotations(status,created_at desc);
create index if not exists inventory_material_created_idx on public.inventory_movements(material_id,created_at desc);
create index if not exists work_orders_status_idx on public.work_orders(status,planned_start);
create index if not exists ai_messages_conversation_idx on public.ai_messages(conversation_id,created_at);
create index if not exists forecast_runs_type_period_idx on public.forecast_runs(forecast_type,target_period desc);

-- Enable RLS on every business table.
do $$ declare t text; begin
  foreach t in array array['profiles','product_categories','products','product_media','enquiries','quotations','quotation_items','materials','inventory_movements','work_orders','quality_inspections','ai_conversations','ai_messages','analytics_snapshots','forecast_runs','audit_logs'] loop
    execute format('alter table public.%I enable row level security',t);
  end loop;
end $$;

-- Public catalogue read access is limited to published catalogue content.
drop policy if exists published_categories_read on public.product_categories;
create policy published_categories_read on public.product_categories for select using (status='published');
drop policy if exists published_products_read on public.products;
create policy published_products_read on public.products for select using (status='published');
drop policy if exists verified_product_media_read on public.product_media;
create policy verified_product_media_read on public.product_media for select using (verified=true and exists(select 1 from public.products p where p.id=product_id and p.status='published'));

-- Signed-in users can read/update their own non-role profile fields. Role is assigned by trusted admin workflows only.
drop policy if exists profile_self_read on public.profiles;
create policy profile_self_read on public.profiles for select to authenticated using (id=auth.uid() or public.is_admin_or_staff());
drop policy if exists profile_self_update on public.profiles;
create policy profile_self_update on public.profiles for update to authenticated using (id=auth.uid()) with check (id=auth.uid());

-- Staff access to internal operational tables. Anonymous enquiry intake is handled by the server API using a server-only key.
do $$ declare t text; begin
  foreach t in array array['enquiries','quotations','quotation_items','materials','inventory_movements','work_orders','quality_inspections','analytics_snapshots','forecast_runs','audit_logs'] loop
    execute format('drop policy if exists staff_manage_%I on public.%I',t,t);
    execute format('create policy staff_manage_%I on public.%I for all to authenticated using (public.is_admin_or_staff()) with check (public.is_admin_or_staff())',t,t);
  end loop;
end $$;

-- Users can access only their own AI conversations; staff can access conversations for support when authorized.
drop policy if exists ai_conversation_owner_access on public.ai_conversations;
create policy ai_conversation_owner_access on public.ai_conversations for all to authenticated using (user_id=auth.uid() or public.is_admin_or_staff()) with check (user_id=auth.uid() or public.is_admin_or_staff());
drop policy if exists ai_message_owner_access on public.ai_messages;
create policy ai_message_owner_access on public.ai_messages for all to authenticated using (exists(select 1 from public.ai_conversations c where c.id=conversation_id and (c.user_id=auth.uid() or public.is_admin_or_staff()))) with check (exists(select 1 from public.ai_conversations c where c.id=conversation_id and (c.user_id=auth.uid() or public.is_admin_or_staff())));

-- Product/category/media management is restricted to staff.
do $$ declare t text; begin
  foreach t in array array['product_categories','products','product_media'] loop
    execute format('drop policy if exists staff_manage_%I on public.%I',t,t);
    execute format('create policy staff_manage_%I on public.%I for all to authenticated using (public.is_admin_or_staff()) with check (public.is_admin_or_staff())',t,t);
  end loop;
end $$;

insert into public.product_categories(name,slug,description,sort_order,status) values
('Ball valves','ball-valves','Quarter-turn isolation valves.',1,'published'),
('Globe valves','globe-valves','Linear-motion throttling and shut-off valves.',2,'published'),
('Gate valves','gate-valves','Isolation valves for suitable on/off service.',3,'published'),
('Butterfly valves','butterfly-valves','Compact quarter-turn flow-control valves.',4,'published'),
('Check valves / NRV','check-valves','Non-return and backflow prevention valves.',5,'published'),
('Strainers','strainers','Pipeline filtration and debris protection.',6,'published'),
('Steam traps','steam-traps','Condensate discharge and steam management.',7,'published'),
('Rotary joints','rotary-joints','Rotating unions for media transfer.',8,'published'),
('Sight flow indicators','sight-flow-indicators','Visual process-flow monitoring equipment.',9,'published'),
('Forged steel valves','forged-steel-valves','Forged construction valve configurations.',10,'published'),
('Pressure gauges','pressure-gauges','Industrial pressure measurement instruments.',11,'published'),
('Control valves & actuators','control-valves-actuators','Automated and modulating flow-control assemblies.',12,'published')
on conflict(slug) do nothing;

-- Private-by-default product media. Only files linked to verified media rows for published products are readable.
insert into storage.buckets(id,name,public) values ('valvtech-public','valvtech-public',false) on conflict(id) do update set public=false;
drop policy if exists valvtech_public_media_read on storage.objects;
drop policy if exists valvtech_approved_product_media_read on storage.objects;
create policy valvtech_approved_product_media_read on storage.objects for select to anon, authenticated
using (
  bucket_id='valvtech-public'
  and exists (
    select 1 from public.product_media pm
    join public.products p on p.id=pm.product_id
    where pm.storage_path=storage.objects.name
      and pm.verified=true
      and p.status='published'
  )
);
drop policy if exists valvtech_staff_media_upload on storage.objects;
create policy valvtech_staff_media_upload on storage.objects for insert to authenticated with check (bucket_id='valvtech-public' and public.is_admin_or_staff());
drop policy if exists valvtech_staff_media_update on storage.objects;
create policy valvtech_staff_media_update on storage.objects for update to authenticated using (bucket_id='valvtech-public' and public.is_admin_or_staff()) with check (bucket_id='valvtech-public' and public.is_admin_or_staff());
drop policy if exists valvtech_staff_media_delete on storage.objects;
create policy valvtech_staff_media_delete on storage.objects for delete to authenticated using (bucket_id='valvtech-public' and public.is_admin_or_staff());

-- NOTE: Do not make a user an admin by editing a client-writable profile. Assign privileged roles only through a trusted owner-controlled SQL/admin process.


-- Create a least-privilege customer profile automatically for new Auth users.
create or replace function public.handle_new_auth_user()
returns trigger language plpgsql security definer set search_path = public
as $$
begin
  insert into public.profiles(id,full_name,company,role)
  values (new.id, coalesce(new.raw_user_meta_data->>'full_name',''), new.raw_user_meta_data->>'company', 'customer')
  on conflict (id) do nothing;
  return new;
end;
$$;
drop trigger if exists on_auth_user_created_valvtech on auth.users;
create trigger on_auth_user_created_valvtech after insert on auth.users for each row execute function public.handle_new_auth_user();

-- Prevent customers from escalating their own access by editing profiles.role.
create or replace function public.guard_profile_role_change()
returns trigger language plpgsql security definer set search_path = public
as $$
begin
  if new.role is distinct from old.role and not public.is_admin_or_staff() then
    raise exception 'Only an authorized administrator can change account roles';
  end if;
  return new;
end;
$$;
drop trigger if exists profiles_guard_role_change on public.profiles;
create trigger profiles_guard_role_change before update on public.profiles for each row execute function public.guard_profile_role_change();

-- Starter catalogue records are drafts until product engineering verifies each specification and image license.
insert into public.products(category_id,slug,name,summary,description,status)
select c.id,v.slug,v.name,v.summary,v.description,'draft'::public.record_status
from (values
 ('ball-valves','cast-steel-ball-valve-flanged','Cast Steel Ball Valve · Flanged','Quarter-turn industrial isolation valve.','Verify body grade, trim, pressure class, size and connection from the approved datasheet.'),
 ('globe-valves','ss-globe-valve-flanged-asa150-ic','SS Globe Valve · Flanged ASA 150','Stainless steel globe valve reference variant.','Verify material grade, pressure-temperature limits, trim, dimensions and applicable standards.'),
 ('globe-valves','ss-globe-valve-screwed','SS Globe Valve · Screwed Ends','Screwed-end stainless steel globe valve.','Verify thread standard, size, material grade and pressure-temperature limits.'),
 ('globe-valves','ss-globe-valve-flanged-asa300','SS Globe Valve · Flanged ASA 300','Higher-class flanged globe valve variant.','Family image is illustrative only; verify exact Class 300 configuration and drawing.'),
 ('globe-valves','forged-steel-globe-valve','Forged Steel Globe Valve','Forged construction globe valve.','Verify class, bore, bonnet, trim and material specification.'),
 ('gate-valves','ss-gate-valve-flanged-asa150','SS Gate Valve · Flanged ASA 150','Stainless steel flanged gate valve reference variant.','Verify material, dimensions, pressure-temperature rating and applicable standard.'),
 ('butterfly-valves','stainless-steel-butterfly-valve','Stainless Steel Butterfly Valve','Quarter-turn flow isolation valve.','Verify body, disc, seat, end type and actuation.'),
 ('check-valves','ss-swing-check-valve-nrv','SS Swing Check Valve · NRV','Non-return valve for compatible pipeline services.','Verify orientation, cracking pressure, pressure loss, material and connection.'),
 ('strainers','cs-wcb-y-type-strainer-asa150','CS WCB Y-Type Strainer · ASA 150','Pipeline debris protection strainer.','Verify screen mesh, pressure class, material, dimensions and connection.'),
 ('steam-traps','thermodynamic-steam-trap','Thermodynamic Steam Trap','Condensate discharge solution.','Verify pressure range, condensate load, connection and operating conditions.'),
 ('rotary-joints','industrial-rotary-joint','Industrial Rotary Joint','Rotating media-transfer union.','Verify medium, speed, pressure, temperature, seal material and connection.'),
 ('sight-flow-indicators','double-window-sight-flow-indicator','Double Window Sight Flow Indicator','Visual process-flow monitoring equipment.','Verify body material, glass type, pressure, temperature and connection.'),
 ('pressure-gauges','industrial-pressure-gauge-reference','Industrial Pressure Gauge · Reference','Illustrative reference only; not a confirmed ValvTech model.','Verify dial range, accuracy, case, wetted material, process connection and mounting.'),
 ('control-valves-actuators','cs-wcb-diaphragm-control-valve-asa150','CS WCB Diaphragm Operated Control Valve · ASA 150','Control valve reference configuration.','Verify process sizing, trim, actuator, fail action, pressure class and control requirements.')
) as v(category_slug,slug,name,summary,description)
join public.product_categories c on c.slug=v.category_slug
on conflict(slug) do nothing;


-- Consolidated schema addition: 2026-11-15 catalogue and commercial specifications
-- ValvTech extended catalogue and controlled commercial/technical specification model.
-- Empty values are intentional: do not populate unverified grades, ratings, pricing or MOQ.

create table if not exists public.product_brands (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  website text,
  description text,
  status text not null default 'draft' check (status in ('draft','active','archived')),
  verified boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.business_units (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  unit_type text not null default 'division' check (unit_type in ('parent','subsidiary','division','associated_brand')),
  legal_name text,
  website text,
  description text,
  status text not null default 'draft' check (status in ('draft','active','archived')),
  verified boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.product_variants (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products(id) on delete cascade,
  sku text unique,
  variant_name text not null,
  brand_id uuid references public.product_brands(id) on delete set null,
  size_dn text,
  size_nps text,
  material_grade text,
  body_material text,
  trim_material text,
  end_connection text,
  pressure_rating text,
  operation_type text,
  seat_material text,
  valve_type text,
  bore_type text,
  application text,
  temperature_min_c numeric(8,2),
  temperature_max_c numeric(8,2),
  standard_references text[] not null default '{}',
  availability_status text not null default 'unverified' check (availability_status in ('unverified','available','made_to_order','discontinued')),
  lead_time_days integer,
  status public.record_status not null default 'draft',
  verified boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (temperature_min_c is null or temperature_max_c is null or temperature_min_c <= temperature_max_c),
  check (lead_time_days is null or lead_time_days >= 0)
);

create table if not exists public.product_specifications (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products(id) on delete cascade,
  variant_id uuid references public.product_variants(id) on delete cascade,
  specification_key text not null,
  specification_value text not null,
  unit text,
  source_document text,
  verified boolean not null default false,
  is_public boolean not null default false,
  approved_by uuid references public.profiles(id) on delete set null,
  approved_at timestamptz,
  created_at timestamptz not null default now(),
  unique nulls not distinct (product_id, variant_id, specification_key)
);

create table if not exists public.product_moq (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products(id) on delete cascade,
  variant_id uuid references public.product_variants(id) on delete cascade,
  minimum_quantity numeric(14,3) not null check (minimum_quantity > 0),
  unit text not null default 'Nos',
  effective_from date,
  effective_until date,
  approval_status text not null default 'pending' check (approval_status in ('pending','approved','rejected','expired')),
  approved_by uuid references public.profiles(id) on delete set null,
  approved_at timestamptz,
  created_at timestamptz not null default now(),
  check (effective_until is null or effective_from is null or effective_until >= effective_from)
);

create table if not exists public.product_price_lists (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products(id) on delete cascade,
  variant_id uuid references public.product_variants(id) on delete cascade,
  currency char(3) not null default 'INR',
  unit_price numeric(14,2) not null check (unit_price >= 0),
  unit text not null default 'Nos',
  quantity_break_min numeric(14,3),
  quantity_break_max numeric(14,3),
  effective_from date,
  effective_until date,
  approval_status text not null default 'pending' check (approval_status in ('pending','approved','rejected','expired')),
  approved_by uuid references public.profiles(id) on delete set null,
  approved_at timestamptz,
  created_at timestamptz not null default now(),
  check (quantity_break_min is null or quantity_break_min > 0),
  check (quantity_break_max is null or quantity_break_min is null or quantity_break_max >= quantity_break_min),
  check (effective_until is null or effective_from is null or effective_until >= effective_from)
);

create table if not exists public.product_documents (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products(id) on delete cascade,
  variant_id uuid references public.product_variants(id) on delete cascade,
  document_type text not null check (document_type in ('datasheet','drawing','manual','test_certificate','material_certificate','compliance','catalogue','other')),
  title text not null,
  storage_path text,
  external_url text,
  revision text,
  verified boolean not null default false,
  is_public boolean not null default false,
  approved_by uuid references public.profiles(id) on delete set null,
  approved_at timestamptz,
  created_at timestamptz not null default now(),
  check ((storage_path is not null)::int + (external_url is not null)::int = 1)
);

create index if not exists product_variants_product_idx on public.product_variants(product_id,status);
create index if not exists product_specifications_product_idx on public.product_specifications(product_id,variant_id);
create index if not exists product_price_approval_idx on public.product_price_lists(product_id,approval_status,effective_from,effective_until);
create index if not exists product_moq_approval_idx on public.product_moq(product_id,approval_status,effective_from,effective_until);
create index if not exists product_documents_product_idx on public.product_documents(product_id,verified,is_public);

alter table public.product_brands enable row level security;
alter table public.business_units enable row level security;
alter table public.product_variants enable row level security;
alter table public.product_specifications enable row level security;
alter table public.product_moq enable row level security;
alter table public.product_price_lists enable row level security;
alter table public.product_documents enable row level security;

drop policy if exists approved_brands_public_read on public.product_brands;
create policy approved_brands_public_read on public.product_brands for select to anon, authenticated using (status='active' and verified=true);
drop policy if exists approved_business_units_public_read on public.business_units;
create policy approved_business_units_public_read on public.business_units for select to anon, authenticated using (status='active' and verified=true);
drop policy if exists published_variants_public_read on public.product_variants;
create policy published_variants_public_read on public.product_variants for select to anon, authenticated using (status='published' and verified=true and exists(select 1 from public.products p where p.id=product_id and p.status='published'));
drop policy if exists verified_public_specs_read on public.product_specifications;
create policy verified_public_specs_read on public.product_specifications for select to anon, authenticated using (verified=true and is_public=true and exists(select 1 from public.products p where p.id=product_id and p.status='published'));
drop policy if exists approved_moq_public_read on public.product_moq;
create policy approved_moq_public_read on public.product_moq for select to anon, authenticated using (approval_status='approved' and (effective_from is null or effective_from <= current_date) and (effective_until is null or effective_until >= current_date) and exists(select 1 from public.products p where p.id=product_id and p.status='published'));
drop policy if exists approved_prices_public_read on public.product_price_lists;
create policy approved_prices_public_read on public.product_price_lists for select to anon, authenticated using (approval_status='approved' and (effective_from is null or effective_from <= current_date) and (effective_until is null or effective_until >= current_date) and exists(select 1 from public.products p where p.id=product_id and p.status='published'));
drop policy if exists verified_documents_public_read on public.product_documents;
create policy verified_documents_public_read on public.product_documents for select to anon, authenticated using (verified=true and is_public=true and exists(select 1 from public.products p where p.id=product_id and p.status='published'));

do $$ declare t text; begin
  foreach t in array array['product_brands','business_units','product_variants','product_specifications','product_moq','product_price_lists','product_documents'] loop
    execute format('drop policy if exists staff_manage_%I on public.%I',t,t);
    execute format('create policy staff_manage_%I on public.%I for all to authenticated using (public.is_admin_or_staff()) with check (public.is_admin_or_staff())',t,t);
  end loop;
end $$;

-- Extend the taxonomy. These are product-type categories, not a claim of stock or manufacturing capability.
insert into public.product_categories(name,slug,description,sort_order,status) values
('Plug valves','plug-valves','Quarter-turn plug valve configurations.',13,'published'),
('Knife gate valves','knife-gate-valves','Gate-style valves for selected solids and slurry duties.',14,'published'),
('Diaphragm valves','diaphragm-valves','Diaphragm isolation and control valves.',15,'published'),
('Pinch valves','pinch-valves','Sleeve-based valves for selected abrasive services.',16,'published'),
('Lift check valves','lift-check-valves','Lift-pattern non-return valves.',17,'published'),
('Wafer check valves','wafer-check-valves','Wafer and compact non-return configurations.',18,'published'),
('Dual plate check valves','dual-plate-check-valves','Dual-disc spring-assisted check valves.',19,'published'),
('Axial check valves','axial-check-valves','Axial-flow and nozzle check configurations.',20,'published'),
('Pressure reducing valves','pressure-reducing-valves','Pressure control and reduction valves.',21,'published'),
('Safety relief valves','safety-relief-valves','Overpressure protection valves.',22,'published'),
('Vacuum relief valves','vacuum-relief-valves','Vacuum and low-pressure protection devices.',23,'published'),
('Solenoid valves','solenoid-valves','Electrically actuated on/off valves.',24,'published'),
('Needle valves','needle-valves','Fine metering and instrumentation isolation valves.',25,'published'),
('Manifold valves','manifold-valves','Instrumentation valve manifolds.',26,'published'),
('DBB and monoflange valves','dbb-monoflange-valves','Double-block-and-bleed and monoflange assemblies.',27,'published'),
('Basket strainers','basket-strainers','Basket-pattern pipeline strainers.',28,'published'),
('Duplex strainers','duplex-strainers','Changeover duplex filtration assemblies.',29,'published'),
('Thermostatic steam traps','thermostatic-steam-traps','Temperature-responsive steam trap configurations.',30,'published'),
('Cryogenic valves','cryogenic-valves','Valves designed for qualified low-temperature service.',31,'published'),
('Bellows seal valves','bellows-seal-valves','Bellows-stem-seal valve configurations.',32,'published'),
('Choke valves','choke-valves','Specialised pressure-drop and flow restriction valves.',33,'published')
on conflict(slug) do nothing;

-- Public visibility is limited to approved and currently effective price rows by RLS.
-- Public visibility is limited to approved and currently effective MOQ rows by RLS.
comment on table public.business_units is 'Only verified legal entities, subsidiaries and divisions should be activated and published.';


-- -----------------------------------------------------------------------------
-- Legacy product category mapping. Unknown legacy labels are retained as draft
-- categories rather than silently treated as verified catalogue taxonomy.
-- -----------------------------------------------------------------------------
insert into public.product_categories(name,slug,description,sort_order,status)
select distinct
  trim(p.category),
  coalesce(nullif(trim(both '-' from regexp_replace(lower(trim(p.category)), '[^a-z0-9]+', '-', 'g')), ''), 'legacy-' || substr(md5(p.category),1,10)),
  'Imported from the pre-existing products.category field; review before publication.',
  1000,
  'draft'::public.record_status
from public.products p
where nullif(trim(p.category),'') is not null
on conflict (slug) do nothing;

update public.products p
set category_id = c.id
from public.product_categories c
where p.category_id is null
  and nullif(trim(p.category),'') is not null
  and c.slug = coalesce(nullif(trim(both '-' from regexp_replace(lower(trim(p.category)), '[^a-z0-9]+', '-', 'g')), ''), 'legacy-' || substr(md5(p.category),1,10));

-- Keep the legacy is_active flag and normalized status synchronized.
create or replace function public.sync_product_legacy_fields()
returns trigger language plpgsql set search_path = public
as $$
begin
  if tg_op = 'INSERT' then
    new.is_active := (new.status = 'published');
  elsif new.status is distinct from old.status then
    new.is_active := (new.status = 'published');
  elsif new.is_active is distinct from old.is_active then
    new.status := case when coalesce(new.is_active,false) then 'published'::public.record_status else 'draft'::public.record_status end;
  end if;
  return new;
end;
$$;
drop trigger if exists products_sync_legacy_fields on public.products;
update public.products set is_active = (status = 'published') where is_active is distinct from (status = 'published');
create trigger products_sync_legacy_fields before insert or update on public.products
for each row execute function public.sync_product_legacy_fields();

-- Keep old enquiry integrations using customer_name/company_name compatible with
-- the current website API, which writes name/company/need.
create or replace function public.sync_enquiry_legacy_fields()
returns trigger language plpgsql set search_path = public
as $$
begin
  new.name := coalesce(nullif(trim(new.name),''), nullif(trim(new.customer_name),''), 'Legacy customer');
  new.customer_name := coalesce(nullif(trim(new.customer_name),''), nullif(trim(new.name),''), 'Legacy customer');
  new.company := coalesce(nullif(trim(new.company),''), nullif(trim(new.company_name),''));
  new.company_name := coalesce(nullif(trim(new.company_name),''), nullif(trim(new.company),''));
  new.need := coalesce(nullif(trim(new.need),''), 'General enquiry');
  new.message := coalesce(nullif(trim(new.message),''), '');
  new.updated_at := now();
  return new;
end;
$$;
drop trigger if exists enquiries_sync_legacy_fields on public.enquiries;
create trigger enquiries_sync_legacy_fields before insert or update on public.enquiries
for each row execute function public.sync_enquiry_legacy_fields();

-- Ensure all mutable tables have consistent updated_at behavior.
create or replace function public.touch_updated_at()
returns trigger language plpgsql set search_path = public
as $$ begin new.updated_at = now(); return new; end; $$;
do $$ declare t text; begin
  foreach t in array array['profiles','products','enquiries','quotations','work_orders','product_variants'] loop
    if to_regclass(format('public.%I',t)) is not null then
      execute format('drop trigger if exists %I on public.%I', t || '_touch_updated_at', t);
      execute format('create trigger %I before update on public.%I for each row execute function public.touch_updated_at()', t || '_touch_updated_at', t);
    end if;
  end loop;
end $$;

-- Customer portal profile table used by the shipped signup/account pages.
create table if not exists public.customer_profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text,
  company_name text,
  phone text,
  created_at timestamptz not null default now()
);
alter table public.customer_profiles add column if not exists full_name text;
alter table public.customer_profiles add column if not exists company_name text;
alter table public.customer_profiles add column if not exists phone text;
alter table public.customer_profiles add column if not exists created_at timestamptz not null default now();

-- Explicit role helpers. Staff is not equivalent to administrator.
create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = public
as $$ select exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'admin'); $$;

create or replace function public.has_any_role(p_roles text[])
returns boolean language sql stable security definer set search_path = public
as $$ select exists (select 1 from public.profiles p where p.id = auth.uid() and p.role::text = any(p_roles)); $$;

create or replace function public.is_admin_or_staff()
returns boolean language sql stable security definer set search_path = public
as $$ select public.has_any_role(array['admin','sales','engineer','quality','production','inventory','analyst']); $$;

revoke all on function public.is_admin() from public;
revoke all on function public.has_any_role(text[]) from public;
revoke all on function public.is_admin_or_staff() from public;
grant execute on function public.is_admin() to authenticated, service_role;
grant execute on function public.has_any_role(text[]) to authenticated, service_role;
grant execute on function public.is_admin_or_staff() to authenticated, service_role;

-- A signed-in user can never promote themselves (or another user) to admin.
-- Trusted SQL Editor/service-role workflows may assign roles; client JWTs require admin.
create or replace function public.guard_profile_role_change()
returns trigger language plpgsql security definer set search_path = public
as $$
begin
  if new.role is distinct from old.role and auth.uid() is not null and not public.is_admin() then
    raise exception 'Only an administrator can change account roles';
  end if;
  return new;
end;
$$;
drop trigger if exists profiles_guard_role_change on public.profiles;
create trigger profiles_guard_role_change before update on public.profiles
for each row execute function public.guard_profile_role_change();

-- Approval metadata is administrator-controlled. Sales may maintain pending rows,
-- but cannot approve a price or MOQ by editing approval columns.
create or replace function public.guard_commercial_approval()
returns trigger language plpgsql security definer set search_path = public
as $$
begin
  if tg_op = 'INSERT' then
    if (new.approval_status <> 'pending' or new.approved_by is not null or new.approved_at is not null)
       and auth.uid() is not null and not public.is_admin() then
      raise exception 'Only an administrator can approve commercial records';
    end if;
  else
    if (new.approval_status is distinct from old.approval_status
        or new.approved_by is distinct from old.approved_by
        or new.approved_at is distinct from old.approved_at)
       and auth.uid() is not null and not public.is_admin() then
      raise exception 'Only an administrator can approve commercial records';
    end if;
  end if;
  return new;
end;
$$;
drop trigger if exists product_price_lists_guard_approval on public.product_price_lists;
create trigger product_price_lists_guard_approval before insert or update on public.product_price_lists
for each row execute function public.guard_commercial_approval();
drop trigger if exists product_moq_guard_approval on public.product_moq;
create trigger product_moq_guard_approval before insert or update on public.product_moq
for each row execute function public.guard_commercial_approval();

-- Auth signup creates least-privilege profile rows; customer portal upsert remains compatible.
create or replace function public.handle_new_auth_user()
returns trigger language plpgsql security definer set search_path = public
as $$
begin
  insert into public.profiles(id,full_name,company,role)
  values (new.id, coalesce(new.raw_user_meta_data->>'full_name',''), new.raw_user_meta_data->>'company_name', 'customer')
  on conflict (id) do nothing;
  insert into public.customer_profiles(id,full_name,company_name)
  values (new.id, new.raw_user_meta_data->>'full_name', new.raw_user_meta_data->>'company_name')
  on conflict (id) do nothing;
  return new;
end;
$$;
drop trigger if exists on_auth_user_created_valvtech on auth.users;
create trigger on_auth_user_created_valvtech after insert on auth.users
for each row execute function public.handle_new_auth_user();

-- Backfill profile rows for accounts created before this trigger was installed.
insert into public.profiles(id,full_name,company,role)
select u.id, coalesce(u.raw_user_meta_data->>'full_name',''), u.raw_user_meta_data->>'company_name', 'customer'
from auth.users u on conflict (id) do nothing;
insert into public.customer_profiles(id,full_name,company_name)
select u.id, u.raw_user_meta_data->>'full_name', u.raw_user_meta_data->>'company_name'
from auth.users u on conflict (id) do nothing;

-- RLS is enabled explicitly on every business and customer table.
do $$ declare t text; begin
  foreach t in array array[
    'profiles','customer_profiles','product_categories','products','product_media','enquiries',
    'quotations','quotation_items','materials','inventory_movements','work_orders','quality_inspections',
    'ai_conversations','ai_messages','analytics_snapshots','forecast_runs','audit_logs',
    'product_brands','business_units','product_variants','product_specifications','product_moq',
    'product_price_lists','product_documents'
  ] loop
    execute format('alter table public.%I enable row level security',t);
  end loop;
end $$;

-- This migration owns the RLS policy set for the managed ValvTech tables below.
-- Drop existing policies on these tables before installing the explicit policy matrix,
-- preventing an older permissive policy from OR-ing with and weakening the new rules.
do $$ declare t text; p record; begin
  foreach t in array array[
    'profiles','customer_profiles','product_categories','products','product_media','enquiries',
    'quotations','quotation_items','materials','inventory_movements','work_orders','quality_inspections',
    'ai_conversations','ai_messages','analytics_snapshots','forecast_runs','audit_logs',
    'product_brands','business_units','product_variants','product_specifications','product_moq',
    'product_price_lists','product_documents'
  ] loop
    for p in select policyname from pg_policies where schemaname='public' and tablename=t loop
      execute format('drop policy %I on public.%I',p.policyname,t);
    end loop;
  end loop;
end $$;

-- Remove any bucket-specific ValvTech storage policies before replacing them.
do $$ declare p record; begin
  for p in select policyname from pg_policies
    where schemaname='storage' and tablename='objects'
      and (policyname like 'valvtech_%'
        or coalesce(qual,'') ilike '%valvtech-public%'
        or coalesce(with_check,'') ilike '%valvtech-public%')
  loop
    execute format('drop policy %I on storage.objects',p.policyname);
  end loop;
end $$;

-- Remove the project starter policies that were broader than the role model below.
drop policy if exists published_categories_read on public.product_categories;
drop policy if exists published_products_read on public.products;
drop policy if exists verified_product_media_read on public.product_media;
drop policy if exists profile_self_read on public.profiles;
drop policy if exists profile_self_update on public.profiles;
drop policy if exists ai_conversation_owner_access on public.ai_conversations;
drop policy if exists ai_message_owner_access on public.ai_messages;
drop policy if exists approved_brands_public_read on public.product_brands;
drop policy if exists approved_business_units_public_read on public.business_units;
drop policy if exists published_variants_public_read on public.product_variants;
drop policy if exists verified_public_specs_read on public.product_specifications;
drop policy if exists approved_moq_public_read on public.product_moq;
drop policy if exists approved_prices_public_read on public.product_price_lists;
drop policy if exists verified_documents_public_read on public.product_documents;
do $$ declare t text; begin
  foreach t in array array[
    'enquiries','quotations','quotation_items','materials','inventory_movements','work_orders',
    'quality_inspections','analytics_snapshots','forecast_runs','audit_logs','product_categories',
    'products','product_media','product_brands','business_units','product_variants',
    'product_specifications','product_moq','product_price_lists','product_documents'
  ] loop
    execute format('drop policy if exists staff_manage_%I on public.%I',t,t);
  end loop;
end $$;

-- Profiles: users may read/update their own profile fields; staff may read profiles.
drop policy if exists profile_self_read on public.profiles;
create policy profile_self_read on public.profiles for select to authenticated
using (id = auth.uid() or public.is_admin_or_staff());
drop policy if exists profile_self_update on public.profiles;
create policy profile_self_update on public.profiles for update to authenticated
using (id = auth.uid()) with check (id = auth.uid());

-- Customer portal profile: customer can only read/create/update their own row.
drop policy if exists "Customers view own profile" on public.customer_profiles;
create policy "Customers view own profile" on public.customer_profiles for select to authenticated using (id=auth.uid() or public.is_admin());
drop policy if exists "Customers create own profile" on public.customer_profiles;
create policy "Customers create own profile" on public.customer_profiles for insert to authenticated with check (id=auth.uid());
drop policy if exists "Customers update own profile" on public.customer_profiles;
create policy "Customers update own profile" on public.customer_profiles for update to authenticated using (id=auth.uid()) with check (id=auth.uid());
drop policy if exists "Admins manage customer profiles" on public.customer_profiles;
create policy "Admins manage customer profiles" on public.customer_profiles for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- Public catalogue reads. Management is limited to engineering/quality/admin roles.
create policy published_categories_read on public.product_categories for select to anon, authenticated using (status='published');
create policy staff_manage_product_categories on public.product_categories for all to authenticated
using (public.has_any_role(array['admin','engineer'])) with check (public.has_any_role(array['admin','engineer']));
create policy published_products_read on public.products for select to anon, authenticated using (status='published');
create policy staff_manage_products on public.products for all to authenticated
using (public.has_any_role(array['admin','engineer'])) with check (public.has_any_role(array['admin','engineer']));
create policy verified_product_media_read on public.product_media for select to anon, authenticated
using (verified=true and exists(select 1 from public.products p where p.id=product_id and p.status='published'));
create policy staff_manage_product_media on public.product_media for all to authenticated
using (public.has_any_role(array['admin','engineer','quality'])) with check (public.has_any_role(array['admin','engineer','quality']));

-- Internal operational records are not exposed to anonymous visitors.
create policy staff_manage_enquiries on public.enquiries for all to authenticated
using (public.has_any_role(array['admin','sales'])) with check (public.has_any_role(array['admin','sales']));
create policy staff_manage_quotations on public.quotations for all to authenticated
using (public.has_any_role(array['admin','sales'])) with check (public.has_any_role(array['admin','sales']));
create policy staff_manage_quotation_items on public.quotation_items for all to authenticated
using (public.has_any_role(array['admin','sales'])) with check (public.has_any_role(array['admin','sales']));
create policy staff_manage_materials on public.materials for all to authenticated
using (public.has_any_role(array['admin','inventory','production'])) with check (public.has_any_role(array['admin','inventory','production']));
create policy staff_manage_inventory_movements on public.inventory_movements for all to authenticated
using (public.has_any_role(array['admin','inventory','production'])) with check (public.has_any_role(array['admin','inventory','production']));
create policy staff_manage_work_orders on public.work_orders for all to authenticated
using (public.has_any_role(array['admin','production'])) with check (public.has_any_role(array['admin','production']));
create policy staff_manage_quality_inspections on public.quality_inspections for all to authenticated
using (public.has_any_role(array['admin','quality','engineer'])) with check (public.has_any_role(array['admin','quality','engineer']));
create policy staff_manage_analytics_snapshots on public.analytics_snapshots for all to authenticated
using (public.has_any_role(array['admin','analyst'])) with check (public.has_any_role(array['admin','analyst']));
create policy staff_manage_forecast_runs on public.forecast_runs for all to authenticated
using (public.has_any_role(array['admin','analyst'])) with check (public.has_any_role(array['admin','analyst']));

-- Audit logs are append-only from trusted server-side workflows; admins can read them.
drop policy if exists staff_manage_audit_logs on public.audit_logs;
create policy admin_read_audit_logs on public.audit_logs for select to authenticated using (public.is_admin());

-- AI conversation ownership; authorized staff may support customers.
create policy ai_conversation_owner_access on public.ai_conversations for all to authenticated
using (user_id=auth.uid() or public.is_admin_or_staff())
with check (user_id=auth.uid() or public.is_admin_or_staff());
create policy ai_message_owner_access on public.ai_messages for all to authenticated
using (exists(select 1 from public.ai_conversations c where c.id=conversation_id and (c.user_id=auth.uid() or public.is_admin_or_staff())))
with check (exists(select 1 from public.ai_conversations c where c.id=conversation_id and (c.user_id=auth.uid() or public.is_admin_or_staff())));

-- Prevent a variant from being attached to a different parent product.
create or replace function public.validate_product_variant_parent()
returns trigger language plpgsql security definer set search_path = public
as $$
begin
  if new.variant_id is not null and not exists (
    select 1 from public.product_variants v
    where v.id=new.variant_id and v.product_id=new.product_id
  ) then
    raise exception 'The selected variant does not belong to the selected product';
  end if;
  return new;
end;
$$;
drop trigger if exists product_price_lists_validate_variant on public.product_price_lists;
create trigger product_price_lists_validate_variant before insert or update on public.product_price_lists
for each row execute function public.validate_product_variant_parent();
drop trigger if exists product_moq_validate_variant on public.product_moq;
create trigger product_moq_validate_variant before insert or update on public.product_moq
for each row execute function public.validate_product_variant_parent();
drop trigger if exists product_specifications_validate_variant on public.product_specifications;
create trigger product_specifications_validate_variant before insert or update on public.product_specifications
for each row execute function public.validate_product_variant_parent();
drop trigger if exists product_documents_validate_variant on public.product_documents;
create trigger product_documents_validate_variant before insert or update on public.product_documents
for each row execute function public.validate_product_variant_parent();

-- Verified brands/business units and approved technical/commercial catalogue records.
create policy approved_brands_public_read on public.product_brands for select to anon, authenticated
using (status='active' and verified=true);
create policy staff_manage_product_brands on public.product_brands for all to authenticated
using (public.has_any_role(array['admin','quality'])) with check (public.has_any_role(array['admin','quality']));
create policy approved_business_units_public_read on public.business_units for select to anon, authenticated
using (status='active' and verified=true);
create policy staff_manage_business_units on public.business_units for all to authenticated
using (public.is_admin()) with check (public.is_admin());
create policy published_variants_public_read on public.product_variants for select to anon, authenticated
using (status='published' and verified=true and exists(select 1 from public.products p where p.id=product_id and p.status='published'));
create policy staff_manage_product_variants on public.product_variants for all to authenticated
using (public.has_any_role(array['admin','engineer','quality'])) with check (public.has_any_role(array['admin','engineer','quality']));
create policy verified_public_specs_read on public.product_specifications for select to anon, authenticated
using (verified=true and is_public=true and exists(select 1 from public.products p where p.id=product_id and p.status='published') and (variant_id is null or exists(select 1 from public.product_variants v where v.id=variant_id and v.product_id=product_specifications.product_id and v.status='published' and v.verified=true)));
create policy staff_manage_product_specifications on public.product_specifications for all to authenticated
using (public.has_any_role(array['admin','engineer','quality'])) with check (public.has_any_role(array['admin','engineer','quality']));

-- Commit the consolidated migration so SQL Editor persists all schema changes.
COMMIT;
