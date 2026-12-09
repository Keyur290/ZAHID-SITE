
import { NextRequest, NextResponse } from "next/server";
import { getAuthenticatedContext } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

type Role =
  | "admin"
  | "sales"
  | "engineer"
  | "quality"
  | "production"
  | "inventory"
  | "analyst"
  | "customer";

type Payload = Record<string, any>;

const access: Record<string, Role[]> = {
  quotations: ["admin", "sales", "engineer"],
  materials: ["admin", "inventory", "production", "engineer", "quality"],
  inventory_movements: ["admin", "inventory", "production", "quality", "analyst"],
  work_orders: ["admin", "engineer", "production", "quality", "inventory"],
  quality_inspections: ["admin", "quality", "engineer", "production"],
  dispatches: ["admin", "sales", "inventory", "production"],
  products: ["admin", "engineer"],
  enquiries: ["admin", "sales"],
};

const writers: Record<string, Role[]> = {
  quotation_create: ["admin", "sales"],
  quotation_status: ["admin", "sales"],
  material_create: ["admin", "inventory"],
  inventory_post: ["admin", "inventory"],
  work_order_create: ["admin", "engineer"],
  work_order_transition: ["admin", "engineer", "production"],
  work_order_progress: ["admin", "production"],
  quality_sign: ["admin", "quality"],
  dispatch_create: ["admin", "sales", "inventory"],
  dispatch_status: ["admin", "sales", "inventory"],
};

const fail = (message: string, status = 400) =>
  NextResponse.json({ error: message }, { status });

function isPayload(value: unknown): value is Payload {
  return (
    typeof value === "object" &&
    value !== null &&
    !Array.isArray(value)
  );
}

function requiredString(
  payload: Payload,
  field: string
): boolean {
  return (
    typeof payload[field] === "string" &&
    payload[field].trim().length > 0
  );
}

function finiteNumber(value: unknown): number | null {
  if (value === null || value === undefined || value === "") {
    return null;
  }

  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

async function context() {
  const c = await getAuthenticatedContext();

  // Explicitly narrow the nullable authenticated user.
  const user = c.user;
  const profile = c.profile;

  if (!user || !profile) {
    return {
      error: fail("Authentication required", 401),
    } as const;
  }

  if (profile.role === "customer") {
    return {
      error: fail("Staff access required", 403),
    } as const;
  }

  const { data: aal, error } =
    await c.supabase.auth.mfa.getAuthenticatorAssuranceLevel();

  if (error || aal?.currentLevel !== "aal2") {
    return {
      error: NextResponse.json(
        {
          error: "MFA_REQUIRED",
          redirect: "/auth/mfa",
        },
        { status: 403 }
      ),
    } as const;
  }

  return {
    supabase: c.supabase,
    user,
    profile,
    role: profile.role as Role,
  } as const;
}

// GET: Read an authorised operations module.
export async function GET(req: NextRequest) {
  const c = await context();

  if ("error" in c) {
    return c.error;
  }

  const resource = req.nextUrl.searchParams.get("resource") || "";

  if (!access[resource]?.includes(c.role)) {
    return fail("Not authorised for this module", 403);
  }

  const select =
    resource === "quotations"
      ? "*,quotation_items(*)"
      : "*";

  const { data, error } = await c.supabase
    .from(resource)
    .select(select)
    .order("created_at", { ascending: false })
    .limit(150);

  if (error) {
    return fail("Unable to retrieve operations records", 400);
  }

  return NextResponse.json({ data });
}

// POST: Execute an authorised operations action.
export async function POST(req: NextRequest) {
  const c = await context();

  if ("error" in c) {
    return c.error;
  }

  const body: unknown = await req.json().catch(() => null);

  if (!isPayload(body) || typeof body.action !== "string") {
    return fail("Invalid request body");
  }

  const allowed = writers[body.action];

  if (!allowed?.includes(c.role)) {
    return fail("Not authorised for this action", 403);
  }

  if (!isPayload(body.payload)) {
    return fail("A valid payload is required");
  }

  const payload = body.payload;
  const db = c.supabase;

  let result: any = null;
  let error: any = null;
  let warning: string | undefined;

  switch (body.action) {
    case "quotation_create": {
      ({ data: result, error } = await db.rpc(
        "vt_create_quotation",
        {
          p_payload: payload,
        }
      ));
      break;
    }

    case "inventory_post": {
      if (
        !requiredString(payload, "material_id") ||
        !requiredString(payload, "movement_type")
      ) {
        return fail("Material and movement type are required");
      }

      const quantity = finiteNumber(payload.quantity);

      if (quantity === null || quantity <= 0) {
        return fail("Quantity must be a positive number");
      }

      const unitCost =
        payload.unit_cost === "" ||
        payload.unit_cost === null ||
        payload.unit_cost === undefined
          ? null
          : finiteNumber(payload.unit_cost);

      if (
        payload.unit_cost !== "" &&
        payload.unit_cost !== null &&
        payload.unit_cost !== undefined &&
        unitCost === null
      ) {
        return fail("Invalid unit cost");
      }

      ({ data: result, error } = await db.rpc(
        "vt_post_inventory_movement",
        {
          p_material_id: payload.material_id,
          p_type: payload.movement_type,
          p_quantity: quantity,
          p_reference: payload.reference || null,
          p_notes: payload.notes || null,
          p_unit_cost: unitCost,
          p_work_order_id: payload.work_order_id || null,
        }
      ));
      break;
    }

    case "material_create": {
      if (!requiredString(payload, "name")) {
        return fail("Material name is required");
      }

      const reorderLevel = finiteNumber(
        payload.reorder_level ?? 0
      );

      if (reorderLevel === null || reorderLevel < 0) {
        return fail("Reorder level must be zero or greater");
      }

      ({ data: result, error } = await db
        .from("materials")
        .insert({
          material_code: payload.material_code || null,
          name: payload.name.trim(),
          grade: payload.grade || null,
          unit: payload.unit || "Nos",
          reorder_level: reorderLevel,
        })
        .select()
        .single());
      break;
    }

    case "work_order_create": {
      if (
        !requiredString(payload, "work_order_number")
      ) {
        return fail("Work order number is required");
      }

      const plannedQuantity = finiteNumber(
        payload.planned_quantity
      );

      if (
        plannedQuantity === null ||
        plannedQuantity <= 0
      ) {
        return fail("Planned quantity must be positive");
      }

      ({ data: result, error } = await db
        .from("work_orders")
        .insert({
          work_order_number: payload.work_order_number.trim(),
          product_id: payload.product_id || null,
          planned_quantity: plannedQuantity,
          planned_start: payload.planned_start || null,
          planned_finish: payload.planned_finish || null,
          priority: payload.priority || "normal",
          notes: payload.notes || null,
          created_by: c.user.id,
        })
        .select()
        .single());
      break;
    }

    case "work_order_transition": {
      if (
        !requiredString(payload, "id") ||
        !requiredString(payload, "status")
      ) {
        return fail("Work order ID and status are required");
      }

      ({ error } = await db.rpc(
        "vt_transition_work_order",
        {
          p_id: payload.id,
          p_status: payload.status,
          p_note: payload.note || null,
        }
      ));

      result = !error;
      break;
    }

    case "work_order_progress": {
      if (!requiredString(payload, "id")) {
        return fail("Work order ID is required");
      }

      const completedQuantity = finiteNumber(
        payload.completed_quantity
      );

      if (
        completedQuantity === null ||
        completedQuantity < 0
      ) {
        return fail("Completed quantity must be zero or greater");
      }

      ({ error } = await db.rpc(
        "vt_record_work_order_output",
        {
          p_id: payload.id,
          p_completed: completedQuantity,
        }
      ));

      result = !error;
      break;
    }

    case "quality_sign": {
      if (
        !requiredString(payload, "inspection_type") ||
        !requiredString(payload, "result") ||
        !requiredString(payload, "signature_name")
      ) {
        return fail(
          "Inspection type, result and signature name are required"
        );
      }

      ({ data: result, error } = await db.rpc(
        "vt_sign_quality_inspection",
        {
          p_work_order_id: payload.work_order_id || null,
          p_product_id: payload.product_id || null,
          p_type: payload.inspection_type,
          p_result: payload.result,
          p_standard: payload.standard_reference || null,
          p_notes: payload.notes || null,
          p_corrective_action:
            payload.corrective_action || null,
          p_signature_name: payload.signature_name,
        }
      ));
      if (!error && requiredString(payload, "route_step_id")) {
        const routeUpdate: Payload = {
          quality_inspection_id: String(result), signed_by: c.user.id,
          signed_by_name: String(payload.signature_name).trim(), signed_at: new Date().toISOString(),
          result_notes: payload.notes || payload.corrective_action || null,
        };
        if (payload.result === "pass") routeUpdate.status = "passed";
        if (payload.result === "fail") routeUpdate.status = "failed";
        const { error: routeError } = await db.from("work_order_route_steps").update(routeUpdate).eq("id", payload.route_step_id);
        if (routeError) warning = "Inspection was signed, but it could not be linked to that route step. Refresh and link it from the route-card module.";
      }
      break;
    }

    case "dispatch_create": {
      ({ data: result, error } = await db.rpc(
        "vt_create_dispatch",
        {
          p_payload: payload,
        }
      ));
      break;
    }

    case "quotation_status": {
      if (
        !requiredString(payload, "id") ||
        !requiredString(payload, "status")
      ) {
        return fail("Quotation ID and status are required");
      }

      const status = payload.status;

      if (
        c.role === "sales" &&
        status !== "review"
      ) {
        return fail(
          "Sales can submit a draft for review; only an administrator can finalise a quotation",
          403
        );
      }

      const validStatuses = [
        "review",
        "sent",
        "accepted",
        "rejected",
        "expired",
      ];

      if (!validStatuses.includes(status)) {
        return fail("Invalid quotation status");
      }

      ({ data: result, error } = await db.rpc("vt_transition_quotation", {
        p_id: payload.id,
        p_status: status,
        p_rejected_reason: payload.rejected_reason || null,
      }));

      break;
    }

    case "dispatch_status": {
      if (
        !requiredString(payload, "id") ||
        !requiredString(payload, "status")
      ) {
        return fail("Dispatch ID and status are required");
      }

      ({ error } = await db.rpc(
        "vt_transition_dispatch",
        {
          p_id: payload.id,
          p_status: payload.status,
          p_carrier: payload.carrier || null,
          p_tracking:
            payload.tracking_reference || null,
        }
      ));

      result = !error;
      break;
    }

    default:
      return fail("Unsupported operations action", 400);
  }

  if (error) {
    return fail("The operations request could not be completed", 400);
  }

  return NextResponse.json(
    { data: result, warning },
    { status: 201 }
  );
}
