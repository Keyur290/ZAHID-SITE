import { NextRequest, NextResponse } from "next/server";
import { getAuthenticatedContext } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";
const response = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: { "Cache-Control": "private, no-store" } });
const STAFF = ["admin", "engineer", "quality"];
const REVIEWERS = ["admin", "quality"];
function sameOrigin(request: NextRequest) {
  const origin = request.headers.get("origin"); const host = request.headers.get("host");
  if (!origin || !host) return true;
  try { return new URL(origin).host === host; } catch { return false; }
}
async function staffContext(request: NextRequest) {
  if (!sameOrigin(request)) return { error: response({ error: "Request origin not allowed." }, 403) } as const;
  const context = await getAuthenticatedContext();
  const user = context.user, profile = context.profile;
  if (!user || !profile) return { error: response({ error: "Sign in with a staff account." }, 401) } as const;
  if (!STAFF.includes(profile.role)) return { error: response({ error: "Product model access is restricted to engineering, quality and administrators." }, 403) } as const;
  const { data, error } = await context.supabase.auth.mfa.getAuthenticatorAssuranceLevel();
  if (error || data?.currentLevel !== "aal2") return { error: response({ error: "Complete MFA before managing product models.", requiresMfa: true }, 403) } as const;
  return { context: { ...context, user, profile } } as const;
}

export async function GET(request: NextRequest) {
  const auth = await staffContext(request);
  if ("error" in auth) return auth.error;
  const productId = request.nextUrl.searchParams.get("product_id");
  if (!productId) return response({ error: "Product ID is required." }, 400);
  const { data, error } = await auth.context.supabase.from("product_models").select("*").eq("product_id", productId).order("created_at", { ascending: false });
  if (error) return response({ error: "Unable to load product models. Apply the product-model migration first if the table is missing." }, 400);
  const rows = await Promise.all((data || []).map(async (model) => {
    const [{ data: glb }, usdzResult] = await Promise.all([
      auth.context.supabase.storage.from("valvtech-public").createSignedUrl(model.glb_storage_path, 3600),
      model.usdz_storage_path ? auth.context.supabase.storage.from("valvtech-public").createSignedUrl(model.usdz_storage_path, 3600) : Promise.resolve({ data: null }),
    ]);
    return { ...model, glb_url: glb?.signedUrl || null, usdz_url: usdzResult.data?.signedUrl || null };
  }));
  return response(rows);
}

export async function POST(request: NextRequest) {
  const auth = await staffContext(request);
  if ("error" in auth) return auth.error;
  let body: Record<string, unknown>;
  try { body = await request.json(); } catch { return response({ error: "Send valid model details." }, 400); }
  const productId = typeof body.product_id === "string" ? body.product_id : "";
  const glbPath = typeof body.glb_storage_path === "string" ? body.glb_storage_path.trim() : "";
  const usdzPath = typeof body.usdz_storage_path === "string" ? body.usdz_storage_path.trim() : "";
  if (!productId || !glbPath.startsWith(`products/${productId}/models/`) || (usdzPath && !usdzPath.startsWith(`products/${productId}/models/`))) return response({ error: "Provide this product's GLB file and optional USDZ file from its model folder." }, 400);
  const { data, error } = await auth.context.supabase.from("product_models").insert({
    product_id: productId, glb_storage_path: glbPath, usdz_storage_path: usdzPath || null,
    model_revision: typeof body.model_revision === "string" ? body.model_revision.trim().slice(0, 80) || null : null,
    source_note: typeof body.source_note === "string" ? body.source_note.trim().slice(0, 500) || null : null,
    created_by: auth.context.user.id, verified: false,
  }).select("*").single();
  if (error) return response({ error: "Unable to save the 3D model. Ensure the migration has been applied and the files uploaded." }, 400);
  return response(data, 201);
}

export async function PATCH(request: NextRequest) {
  const auth = await staffContext(request);
  if ("error" in auth) return auth.error;
  let body: Record<string, unknown>;
  try { body = await request.json(); } catch { return response({ error: "Send a valid model review." }, 400); }
  const id = typeof body.id === "string" ? body.id : "";
  if (!id || typeof body.verified !== "boolean") return response({ error: "Model ID and review decision are required." }, 400);
  if (body.verified && !REVIEWERS.includes(auth.context.profile.role)) return response({ error: "Only quality staff or administrators can approve a product AR model." }, 403);
  const patch = { verified: body.verified, verified_by: body.verified ? auth.context.user.id : null, verified_at: body.verified ? new Date().toISOString() : null, updated_at: new Date().toISOString() };
  const { data, error } = await auth.context.supabase.from("product_models").update(patch).eq("id", id).select("*").maybeSingle();
  if (error) return response({ error: "Unable to update model approval." }, 400);
  if (!data) return response({ error: "Model record not found." }, 404);
  return response(data);
}
