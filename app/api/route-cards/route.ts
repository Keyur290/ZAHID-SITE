import { NextRequest, NextResponse } from "next/server";
import { getAuthenticatedContext } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";
const READ_ROLES = ["admin", "engineer", "production", "quality", "inventory"];
const WRITE_ROLES = ["admin", "engineer", "production", "quality"];
const response = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: { "Cache-Control": "private, no-store" } });

async function staffContext(request: NextRequest) {
  const origin = request.headers.get("origin"); const host = request.headers.get("host");
  if (origin && host) { try { if (new URL(origin).host !== host) return { error: response({ error: "Request origin not allowed." }, 403) } as const; } catch { return { error: response({ error: "Invalid request origin." }, 403) } as const; } }
  const context = await getAuthenticatedContext();
  const user = context.user, profile = context.profile;
  if (!user || !profile) return { error: response({ error: "Sign in with a staff account." }, 401) } as const;
  if (!READ_ROLES.includes(profile.role)) return { error: response({ error: "Route cards are available to authorized operations staff." }, 403) } as const;
  const { data, error } = await context.supabase.auth.mfa.getAuthenticatorAssuranceLevel();
  if (error || data?.currentLevel !== "aal2") return { error: response({ error: "Complete MFA before accessing route cards.", requiresMfa: true }, 403) } as const;
  return { context: { ...context, user, profile } } as const;
}
const clean = (v: unknown, max = 500) => typeof v === "string" ? v.trim().slice(0, max) : "";

export async function GET(request: NextRequest) {
  const auth = await staffContext(request);
  if ("error" in auth) return auth.error;
  const workOrderId = request.nextUrl.searchParams.get("work_order_id");
  let query = auth.context.supabase.from("work_order_route_steps").select("*,work_orders(work_order_number)").order("step_order", { ascending: true }).limit(500);
  if (workOrderId) query = query.eq("work_order_id", workOrderId);
  const { data, error } = await query;
  if (error) return response({ error: "Unable to load route cards. Apply the manufacturing route-card migration if this module is new." }, 400);
  const steps = data || [];
  const { data: events } = steps.length ? await auth.context.supabase.from("work_order_route_events").select("*").in("route_step_id", steps.map((step) => step.id)).order("created_at", { ascending: false }).limit(500) : { data: [] };
  return response({ data: steps, events: events || [] });
}

export async function POST(request: NextRequest) {
  const auth = await staffContext(request);
  if ("error" in auth) return auth.error;
  if (!["admin", "engineer"].includes(auth.context.profile.role)) return response({ error: "Only engineering or administrators can define and revise route steps." }, 403);
  let body: Record<string, unknown>;
  try { body = await request.json(); } catch { return response({ error: "Send valid route-step details." }, 400); }
  const workOrderId = clean(body.work_order_id, 80), operationName = clean(body.operation_name, 160);
  const stepOrder = Number(body.step_order);
  if (!workOrderId || !operationName || !Number.isInteger(stepOrder) || stepOrder < 1) return response({ error: "Work order, operation name and positive step number are required." }, 400);
  const { data, error } = await auth.context.supabase.from("work_order_route_steps").insert({
    work_order_id: workOrderId, step_order: stepOrder, operation_code: clean(body.operation_code, 80) || null,
    operation_name: operationName, work_instruction_reference: clean(body.work_instruction_reference, 500) || null,
    drawing_reference: clean(body.drawing_reference, 500) || null, drawing_revision: clean(body.drawing_revision, 80) || null,
    material_heat_number: clean(body.material_heat_number, 120) || null, material_certificate_reference: clean(body.material_certificate_reference, 500) || null,
    inspection_plan_reference: clean(body.inspection_plan_reference, 500) || null, created_by: auth.context.user.id,
  }).select("*").single();
  if (error) return response({ error: error.code === "23505" ? "That route step number already exists for this work order." : "Unable to create the route step." }, 400);
  return response(data, 201);
}

export async function PATCH(request: NextRequest) {
  const auth = await staffContext(request);
  if ("error" in auth) return auth.error;
  if (!WRITE_ROLES.includes(auth.context.profile.role)) return response({ error: "Your role cannot update route steps." }, 403);
  let body: Record<string, unknown>;
  try { body = await request.json(); } catch { return response({ error: "Send a valid route-step update." }, 400); }
  const id = clean(body.id, 80);
  if (!id) return response({ error: "Route step ID is required." }, 400);
  const patch: Record<string, unknown> = {};
  if (typeof body.status === "string") {
    const status = body.status;
    const role = auth.context.profile.role;
    if (!["queued","in_progress","on_hold","passed","failed","voided"].includes(status)) return response({ error: "Invalid route step status." }, 400);
    if (["passed","failed"].includes(status) && !["admin","quality"].includes(role)) return response({ error: "Quality staff must sign off pass/fail results." }, 403);
    if (status === "voided" && !["admin","engineer"].includes(role)) return response({ error: "Only engineering or administrators can void a route step." }, 403);
    if (status === "voided" && clean(body.result_notes, 2000).length < 4) return response({ error: "Enter a reason before voiding a route step." }, 400);
    if (["passed","failed"].includes(status)) {
      const signature = clean(body.signed_by_name || auth.context.profile.full_name, 120);
      if (signature.length < 2) return response({ error: "A sign-off name is required." }, 400);
      patch.signed_by = auth.context.user.id; patch.signed_by_name = signature; patch.signed_at = new Date().toISOString();
    } else if (status === "in_progress") { patch.signed_by = null; patch.signed_by_name = null; patch.signed_at = null; }
    patch.status = status;
  }
  if (body.result_notes !== undefined) patch.result_notes = clean(body.result_notes, 2000) || null;
  if (body.evidence && typeof body.evidence === "object" && !Array.isArray(body.evidence)) patch.evidence = body.evidence;
  if (body.quality_inspection_id !== undefined) patch.quality_inspection_id = clean(body.quality_inspection_id, 80) || null;
  if (["drawing_reference","drawing_revision","work_instruction_reference","material_heat_number","material_certificate_reference","inspection_plan_reference"].some((key) => body[key] !== undefined) && !["admin","engineer"].includes(auth.context.profile.role)) return response({ error: "Only engineering or administrators can revise controlled route references." }, 403);
  for (const key of ["drawing_reference","drawing_revision","work_instruction_reference","material_heat_number","material_certificate_reference","inspection_plan_reference"]) if (body[key] !== undefined) patch[key] = clean(body[key], 500) || null;
  if (!Object.keys(patch).length) return response({ error: "No supported changes were provided." }, 400);
  patch.updated_at = new Date().toISOString();
  const { data, error } = await auth.context.supabase.from("work_order_route_steps").update(patch).eq("id", id).select("*").maybeSingle();
  if (error) return response({ error: error.message.includes("INVALID_ROUTE") ? "That route-step transition is not allowed." : "Unable to update the route step." }, 400);
  if (!data) return response({ error: "Route step not found or access denied." }, 404);
  return response(data);
}
