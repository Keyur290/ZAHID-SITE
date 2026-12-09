import { NextRequest, NextResponse } from "next/server";
import { getAuthenticatedContext } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";
const STAFF = ["admin", "engineer", "quality"];
const REVIEWERS = ["admin", "quality"];
const response = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: { "Cache-Control": "private, no-store" } });

function sameOrigin(request: NextRequest) {
  const origin = request.headers.get("origin");
  const host = request.headers.get("host");
  if (!origin || !host) return true;
  try { return new URL(origin).host === host; } catch { return false; }
}

async function staffContext(request: NextRequest) {
  if (!sameOrigin(request)) return { error: response({ error: "Request origin not allowed." }, 403) } as const;
  const context = await getAuthenticatedContext();
  const user = context.user, profile = context.profile;
  if (!user || !profile) return { error: response({ error: "Sign in with a staff account." }, 401) } as const;
  if (!STAFF.includes(profile.role)) return { error: response({ error: "Product media access is restricted to approved staff roles." }, 403) } as const;
  const { data, error } = await context.supabase.auth.mfa.getAuthenticatorAssuranceLevel();
  if (error || data?.currentLevel !== "aal2") return { error: response({ error: "Complete MFA before managing product media.", requiresMfa: true }, 403) } as const;
  return { context: { ...context, user, profile } } as const;
}

export async function GET(request: NextRequest) {
  const auth = await staffContext(request);
  if ("error" in auth) return auth.error;
  const productId = request.nextUrl.searchParams.get("product_id");
  if (!productId) return response({ error: "Product ID is required." }, 400);
  const { data, error } = await auth.context.supabase.from("product_media").select("*").eq("product_id", productId).order("sort_order");
  if (error) return response({ error: "Unable to load product gallery." }, 400);
  const rows = await Promise.all((data || []).map(async (media) => {
    if (!media.storage_path) return { ...media, image_url: media.external_url };
    const { data: signed } = await auth.context.supabase.storage.from("valvtech-public").createSignedUrl(media.storage_path, 3600);
    return { ...media, image_url: signed?.signedUrl || null };
  }));
  return response(rows);
}

export async function POST(request: NextRequest) {
  const auth = await staffContext(request);
  if ("error" in auth) return auth.error;
  if (!["admin", "engineer"].includes(auth.context.profile.role)) return response({ error: "Only engineers or administrators can add product images." }, 403);
  let body: Record<string, unknown>;
  try { body = await request.json(); } catch { return response({ error: "Send valid media details." }, 400); }
  const productId = typeof body.product_id === "string" ? body.product_id : "";
  const storagePath = typeof body.storage_path === "string" ? body.storage_path.trim() : "";
  const externalUrl = typeof body.external_url === "string" ? body.external_url.trim() : "";
  const alt = typeof body.alt_text === "string" ? body.alt_text.trim().slice(0, 240) : "";
  const angle = typeof body.view_angle === "string" ? body.view_angle.trim().slice(0, 80) : "";
  if (!productId || !alt || !angle || Boolean(storagePath) === Boolean(externalUrl)) return response({ error: "Product, one image source, view label and alt text are required." }, 400);
  if (storagePath && !storagePath.startsWith(`products/${productId}/media/`)) return response({ error: "Image uploads must be inside this product's media folder." }, 400);
  if (externalUrl) {
    try { const url = new URL(externalUrl); if (!(["http:", "https:"].includes(url.protocol))) throw new Error(); }
    catch { return response({ error: "Image URL must use HTTPS or HTTP." }, 400); }
  }
  const verified = REVIEWERS.includes(auth.context.profile.role) && body.verified === true;
  const { data, error } = await auth.context.supabase.from("product_media").insert({
    product_id: productId,
    storage_path: storagePath || null,
    external_url: externalUrl || null,
    alt_text: alt,
    view_angle: angle,
    sort_order: Number.isInteger(body.sort_order) ? Number(body.sort_order) : 0,
    is_primary: body.is_primary === true,
    verified,
    verified_by: verified ? auth.context.user.id : null,
    verified_at: verified ? new Date().toISOString() : null,
  }).select("*").single();
  if (error) return response({ error: "Unable to save the product image." }, 400);
  return response(data, 201);
}

export async function PATCH(request: NextRequest) {
  const auth = await staffContext(request);
  if ("error" in auth) return auth.error;
  let body: Record<string, unknown>;
  try { body = await request.json(); } catch { return response({ error: "Send a valid update." }, 400); }
  const id = typeof body.id === "string" ? body.id : "";
  if (!id) return response({ error: "Media record ID is required." }, 400);
  const patch: Record<string, unknown> = {};
  if (typeof body.view_angle === "string") patch.view_angle = body.view_angle.trim().slice(0, 80);
  if (typeof body.alt_text === "string") patch.alt_text = body.alt_text.trim().slice(0, 240);
  if (Number.isInteger(body.sort_order)) patch.sort_order = Number(body.sort_order);
  if (typeof body.verified === "boolean") {
    if (body.verified && !REVIEWERS.includes(auth.context.profile.role)) return response({ error: "Only quality staff or administrators can approve public images." }, 403);
    patch.verified = body.verified;
    patch.verified_by = body.verified ? auth.context.user.id : null;
    patch.verified_at = body.verified ? new Date().toISOString() : null;
  }
  if (!Object.keys(patch).length) return response({ error: "No supported changes were provided." }, 400);
  const { data, error } = await auth.context.supabase.from("product_media").update(patch).eq("id", id).select("*").maybeSingle();
  if (error) return response({ error: "Unable to update the product image." }, 400);
  if (!data) return response({ error: "Image record not found." }, 404);
  return response(data);
}

export async function DELETE(request: NextRequest) {
  const auth = await staffContext(request);
  if ("error" in auth) return auth.error;
  if (auth.context.profile.role !== "admin") return response({ error: "Only administrators can remove gallery records." }, 403);
  const id = request.nextUrl.searchParams.get("id");
  if (!id) return response({ error: "Media record ID is required." }, 400);
  const { data, error } = await auth.context.supabase.from("product_media").delete().eq("id", id).select("storage_path").maybeSingle();
  if (error) return response({ error: "Unable to remove the gallery record." }, 400);
  if (!data) return response({ error: "Image record not found." }, 404);
  if (data.storage_path) await auth.context.supabase.storage.from("valvtech-public").remove([data.storage_path]);
  return response({ success: true });
}
