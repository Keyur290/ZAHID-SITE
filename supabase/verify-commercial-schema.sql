-- Read-only post-migration schema check. Run in Supabase SQL Editor and inspect every row.
with required_tables(table_name) as (values
 ('profiles'),('products'),('enquiries'),('quotations'),('quotation_items'),
 ('materials'),('inventory_movements'),('work_orders'),('quality_inspections'),
 ('dispatches'),('workflow_events'),('audit_logs')
), table_check as (
 select r.table_name, (to_regclass('public.'||r.table_name) is not null) as is_present
 from required_tables r
), required_columns(table_name,column_name) as (values
 ('enquiries','customer_id'),('enquiries','name'),('enquiries','email'),('enquiries','company'),('enquiries','need'),('enquiries','message'),
 ('quotations','review_by'),('quotations','reviewed_at'),('quotations','sent_at'),('quotations','accepted_at'),('quotations','rejected_reason'),
 ('quotation_items','tax_rate'),('quotation_items','tax_amount'),('quotation_items','sort_order'),
 ('inventory_movements','unit_cost'),('inventory_movements','work_order_id'),('inventory_movements','posted'),
 ('work_orders','quotation_id'),('work_orders','assigned_to'),('work_orders','priority'),('work_orders','released_at'),('work_orders','hold_reason'),
 ('quality_inspections','signed'),('quality_inspections','signature_name'),('quality_inspections','signed_at'),('quality_inspections','corrective_action'),
 ('dispatches','dispatch_number'),('dispatches','quantity'),('dispatches','status'),('dispatches','updated_at'),
 ('workflow_events','module'),('workflow_events','record_id'),('workflow_events','event_type')
), column_check as (
 select r.table_name||'.'||r.column_name as object_name,
        exists(select 1 from information_schema.columns c where c.table_schema='public' and c.table_name=r.table_name and c.column_name=r.column_name) as is_present
 from required_columns r
), required_functions(signature) as (values
 ('vt_post_inventory_movement(uuid,text,numeric,text,text,numeric,uuid)'),
 ('vt_create_quotation(jsonb)'),
 ('vt_transition_quotation(uuid,text,text)'),
 ('vt_transition_work_order(uuid,text,text)'),
 ('vt_record_work_order_output(uuid,numeric)'),
 ('vt_sign_quality_inspection(uuid,uuid,text,text,text,text,text,text)'),
 ('vt_create_dispatch(jsonb)'),
 ('vt_transition_dispatch(uuid,text,text,text)')
), function_check as (
 select signature as object_name,
        to_regprocedure('public.'||signature) is not null as is_present
 from required_functions
)
select 'table' as object_type, table_name as object_name, is_present from table_check
union all
select 'column', object_name, is_present from column_check
union all
select 'function', object_name, is_present from function_check
order by object_type, object_name;
