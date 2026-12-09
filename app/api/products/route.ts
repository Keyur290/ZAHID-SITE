import { NextRequest, NextResponse } from "next/server";
import {
  createSupabaseServerClient,
  getAuthenticatedContext,
  isOneOf,
} from "@/lib/supabase/server";


export const dynamic = "force-dynamic";
export const revalidate = 0;

const PRODUCT_ROLES = ["admin", "engineer"] as const;

const NO_STORE_HEADERS = {
  "Cache-Control": "private, no-store, max-age=0",
};

type ProductPayloadResult = {
  payload: Record<string, unknown> | null;
  error: string | null;
};

function json(
  body: unknown,
  status = 200
) {
  return NextResponse.json(body, {
    status,
    headers: NO_STORE_HEADERS,
  });
}

function text(
  value: unknown,
  maxLength = 5000
): string | null {
  if (value === null || value === undefined || value === "") {
    return null;
  }

  if (typeof value !== "string") {
    return null;
  }

  const cleaned = value.trim();

  if (!cleaned) return null;

  return cleaned.slice(0, maxLength);
}

function slugify(value: string): string {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function stringArray(
  value: unknown,
  fieldName: string
): { value: string[] | null; error: string | null } {
  if (value === undefined) {
    return { value: null, error: null };
  }

  if (!Array.isArray(value)) {
    return {
      value: null,
      error: `${fieldName} must be an array of text values.`,
    };
  }

  if (!value.every((item) => typeof item === "string")) {
    return {
      value: null,
      error: `${fieldName} must contain only text values.`,
    };
  }

  const cleaned = value
    .map((item) => item.trim())
    .filter(Boolean);

  return {
    value: cleaned,
    error: null,
  };
}

function isRecord(
  value: unknown
): value is Record<string, unknown> {
  return (
    typeof value === "object" &&
    value !== null &&
    !Array.isArray(value)
  );
}

function productPayload(
  input: unknown,
  requireName: boolean
): ProductPayloadResult {
  if (!isRecord(input)) {
    return {
      payload: null,
      error: "The product data must be a valid object.",
    };
  }

  const payload: Record<string, unknown> = {};

  const stringFields = [
    "sku",
    "slug",
    "name",
    "category",
    "summary",
    "description",
    "material",
    "size_range",
    "pressure_class",
    "pressure_rating",
    "temperature_rating",
    "connection_type",
    "datasheet_path",
    "status",
  ] as const;

  for (const field of stringFields) {
    if (input[field] === undefined) continue;

    if (
      input[field] !== null &&
      typeof input[field] !== "string"
    ) {
      return {
        payload: null,
        error: `${field} must be text.`,
      };
    }

    payload[field] =
      input[field] === null
        ? null
        : text(input[field], field === "description" ? 12000 : 5000);
  }

  if (requireName && !text(input.name, 200)) {
    return {
      payload: null,
      error: "A product name is required.",
    };
  }

  if (input.name !== undefined && !text(input.name, 200)) {
    return {
      payload: null,
      error: "Product name cannot be empty.",
    };
  }

  if (input.name !== undefined && input.slug === undefined) {
    const name = text(input.name, 200);

    if (name) {
      payload.slug = slugify(name);
    }
  }

  if (input.slug !== undefined) {
    const slug = text(input.slug, 200);

    if (!slug) {
      return {
        payload: null,
        error: "Product slug cannot be empty.",
      };
    }

    payload.slug = slugify(slug);
  }

  if (input.category_id !== undefined) {
    if (
      input.category_id !== null &&
      (
        typeof input.category_id !== "string" ||
        !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
          input.category_id
        )
      )
    ) {
      return {
        payload: null,
        error: "category_id must be a valid UUID or null.",
      };
    }

    payload.category_id = input.category_id;
  }

  const arrayFields = [
    "material_options",
    "end_connections",
    "standards",
    "images",
  ] as const;

  for (const field of arrayFields) {
    const result = stringArray(input[field], field);

    if (result.error) {
      return {
        payload: null,
        error: result.error,
      };
    }

    if (result.value !== null) {
      payload[field] = result.value;
    }
  }

  if (input.specifications !== undefined) {
    if (
      input.specifications !== null &&
      !isRecord(input.specifications)
    ) {
      return {
        payload: null,
        error: "specifications must be a JSON object or null.",
      };
    }

    payload.specifications = input.specifications;
  }

  if (input.is_active !== undefined) {
    if (typeof input.is_active !== "boolean") {
      return {
        payload: null,
        error: "is_active must be true or false.",
      };
    }

    payload.is_active = input.is_active;
  }

  if (Object.keys(payload).length === 0) {
    return {
      payload: null,
      error: "No valid product fields were supplied.",
    };
  }

  return {
    payload,
    error: null,
  };
}

function databaseError(error: {
  code?: string;
  message?: string;
  details?: string;
  hint?: string;
}) {
  // Keep the detailed database error in server logs, never in public responses.
  console.error("[ValvTech products API]", {
    code: error.code,
    message: error.message,
    details: error.details,
    hint: error.hint,
  });

  if (error.code === "23505") {
    return json(
      {
        success: false,
        error: "A product with this SKU or slug already exists.",
      },
      409
    );
  }

  if (error.code === "42501") {
    return json(
      {
        success: false,
        error: "Your account does not have permission to perform this operation.",
      },
      403
    );
  }

  if (error.code === "23514" || error.code === "22P02") {
    return json(
      {
        success: false,
        error: "Some product fields contain invalid values.",
      },
      400
    );
  }

  if (error.code === "23502") {
    return json(
      {
        success: false,
        error: "A required product field is missing.",
      },
      400
    );
  }

  return json(
    {
      success: false,
      error: "The product database operation failed. Please try again or contact the administrator.",
    },
    500
  );
}

function invalidId(id: string | null): boolean {
  return (
    !id ||
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
      id
    )
  );
}

/**
 * Staff write access:
 * - verified Supabase user
 * - valid ValvTech staff profile
 * - admin or engineer role
 * - MFA assurance level AAL2
 */
async function requireProductStaff() {
  const context = await getAuthenticatedContext();

  if (!context.user) {
    return {
      context: null,
      response: json(
        {
          success: false,
          error: "Authentication required.",
        },
        401
      ),
    };
  }

  if (!context.profile) {
    return {
      context: null,
      response: json(
        {
          success: false,
          error: "Your ValvTech staff profile is missing or unavailable.",
        },
        403
      ),
    };
  }

  if (!isOneOf(context.profile.role, PRODUCT_ROLES)) {
    return {
      context: null,
      response: json(
        {
          success: false,
          error: "Your account is not authorised to manage products.",
        },
        403
      ),
    };
  }

  const { data: assurance, error: assuranceError } =
    await context.supabase.auth.mfa.getAuthenticatorAssuranceLevel();

  if (assuranceError) {
    console.error("[ValvTech product MFA check]", assuranceError.message);

    return {
      context: null,
      response: json(
        {
          success: false,
          error: "Unable to verify your MFA session. Please sign in again.",
        },
        401
      ),
    };
  }

  if (assurance.currentLevel !== "aal2") {
    return {
      context: null,
      response: json(
        {
          success: false,
          error: "Complete multi-factor authentication before managing products.",
          requiresMfa: true,
        },
        403
      ),
    };
  }

  return {
    context,
    response: null,
  };
}

/**
 * GET /api/products
 *
 * Public catalogue read.
 * Supabase RLS determines which product rows are visible.
 */
export async function GET() {
  try {
    const supabase = await createSupabaseServerClient();

    const { data, error } = await supabase
      .from("products")
      .select("*")
      .order("name", { ascending: true })
      .limit(500);

    if (error) return databaseError(error);
    const products = data ?? [];
    if (products.length === 0) return json([], 200);

    const { data: media, error: mediaError } = await supabase
      .from("product_media")
      .select("id,product_id,storage_path,external_url,alt_text,view_angle,sort_order,is_primary")
      .eq("verified", true)
      .in("product_id", products.map((product) => product.id))
      .order("sort_order", { ascending: true });
    if (mediaError) return databaseError(mediaError);

    // The AR migration is additive: keep the catalogue working before it has
    // been applied, but expose models only after quality/admin approval.
    const { data: models, error: modelsError } = await supabase
      .from("product_models")
      .select("id,product_id,glb_storage_path,usdz_storage_path,model_revision")
      .eq("verified", true)
      .in("product_id", products.map((product) => product.id))
      .order("updated_at", { ascending: false });
    if (modelsError) console.info("ValvTech AR models are not configured yet.");
    const modelByProduct = new Map<string, { glb_url: string; usdz_url: string | null; revision: string | null }>();
    for (const model of models || []) {
      if (modelByProduct.has(model.product_id)) continue;
      const [{ data: glb }, usdzResult] = await Promise.all([
        supabase.storage.from("valvtech-public").createSignedUrl(model.glb_storage_path, 3600),
        model.usdz_storage_path ? supabase.storage.from("valvtech-public").createSignedUrl(model.usdz_storage_path, 3600) : Promise.resolve({ data: null }),
      ]);
      if (glb?.signedUrl) modelByProduct.set(model.product_id, { glb_url: glb.signedUrl, usdz_url: usdzResult.data?.signedUrl || null, revision: model.model_revision });
    }

    const galleryByProduct = new Map<string, { url: string; label: string; alt: string; sort_order: number; is_primary: boolean }[]>();
    const seenMedia = new Map<string, Set<string>>();
    for (const item of media ?? []) {
      const identity = item.storage_path || (() => { try { const parsed = new URL(item.external_url || ""); return `${parsed.origin}${parsed.pathname}`; } catch { return item.external_url || ""; } })();
      const seen = seenMedia.get(item.product_id) ?? new Set<string>();
      if (!identity || seen.has(identity)) continue;
      seen.add(identity); seenMedia.set(item.product_id, seen);
      let url = item.external_url;
      if (item.storage_path) {
        const { data: signed, error: signedError } = await supabase.storage
          .from("valvtech-public")
          .createSignedUrl(item.storage_path, 3600);
        if (signedError || !signed?.signedUrl) continue;
        url = signed.signedUrl;
      }
      if (!url) continue;
      const entries = galleryByProduct.get(item.product_id) ?? [];
      entries.push({ url, label: item.view_angle || "Product view", alt: item.alt_text, sort_order: item.sort_order ?? 0, is_primary: item.is_primary ?? false });
      galleryByProduct.set(item.product_id, entries);
    }

    return json(products.map((product) => ({
      ...product,
      gallery_images: (galleryByProduct.get(product.id) ?? [])
        .sort((a, b) => Number(b.is_primary) - Number(a.is_primary) || a.sort_order - b.sort_order)
        .map(({ url, label, alt }) => ({ url, label, alt })),
      ar_model: modelByProduct.get(product.id) || null,
    })), 200);
  } catch (error) {
    console.error("[ValvTech products GET]", error);

    return json(
      {
        success: false,
        error: "Unable to load the product catalogue.",
      },
      500
    );
  }
}

/**
 * A request-scoped anonymous/session client is used for catalogue reads.
 * No service-role credentials are used.
 */
async function requireReadContext() {
  try {
    const { createSupabaseServerClient } = await import(
      "@/lib/supabase/server"
    );

    const supabase = await createSupabaseServerClient();

    return {
      context: { supabase },
      response: null,
    };
  } catch (error) {
    console.error("[ValvTech products read configuration]", error);

    return {
      context: null,
      response: json(
        {
          success: false,
          error: "The product catalogue is temporarily unavailable.",
        },
        500
      ),
    };
  }
}

/**
 * POST /api/products
 */
export async function POST(request: NextRequest) {
  try {
    const { context, response } = await requireProductStaff();

    if (response) return response;

    let body: unknown;

    try {
      body = await request.json();
    } catch {
      return json(
        {
          success: false,
          error: "Request body must contain valid JSON.",
        },
        400
      );
    }

    const result = productPayload(body, true);

    if (!result.payload || result.error) {
      return json(
        {
          success: false,
          error: result.error ?? "Invalid product data.",
        },
        400
      );
    }

    const { data, error } = await context!.supabase
      .from("products")
      .insert(result.payload)
      .select("*")
      .single();

    if (error) return databaseError(error);

    return json(
      {
        success: true,
        message: "Product created successfully.",
        data,
      },
      201
    );
  } catch (error) {
    console.error("[ValvTech products POST]", error);

    return json(
      {
        success: false,
        error: "Unable to create the product.",
      },
      500
    );
  }
}

/**
 * PATCH /api/products?id=<product-uuid>
 */
export async function PATCH(request: NextRequest) {
  try {
    const { context, response } = await requireProductStaff();

    if (response) return response;

    const id = request.nextUrl.searchParams.get("id");

    if (invalidId(id)) {
      return json(
        {
          success: false,
          error: "A valid product ID is required.",
        },
        400
      );
    }

    let body: unknown;

    try {
      body = await request.json();
    } catch {
      return json(
        {
          success: false,
          error: "Request body must contain valid JSON.",
        },
        400
      );
    }

    const result = productPayload(body, false);

    if (!result.payload || result.error) {
      return json(
        {
          success: false,
          error: result.error ?? "Invalid product data.",
        },
        400
      );
    }

    const { data, error } = await context!.supabase
      .from("products")
      .update(result.payload)
      .eq("id", id!)
      .select("*")
      .maybeSingle();

    if (error) return databaseError(error);

    if (!data) {
      return json(
        {
          success: false,
          error: "Product not found or you do not have permission to update it.",
        },
        404
      );
    }

    return json(
      {
        success: true,
        message: "Product updated successfully.",
        data,
      },
      200
    );
  } catch (error) {
    console.error("[ValvTech products PATCH]", error);

    return json(
      {
        success: false,
        error: "Unable to update the product.",
      },
      500
    );
  }
}

/**
 * DELETE /api/products?id=<product-uuid>
 */
export async function DELETE(request: NextRequest) {
  try {
    const { context, response } = await requireProductStaff();

    if (response) return response;

    // Restrict permanent deletion to administrators.
    if (context!.profile!.role !== "admin") {
      return json(
        {
          success: false,
          error: "Only administrators can permanently delete products.",
        },
        403
      );
    }

    const id = request.nextUrl.searchParams.get("id");

    if (invalidId(id)) {
      return json(
        {
          success: false,
          error: "A valid product ID is required.",
        },
        400
      );
    }

    const { data, error } = await context!.supabase
      .from("products")
      .delete()
      .eq("id", id!)
      .select("id")
      .maybeSingle();

    if (error) return databaseError(error);

    if (!data) {
      return json(
        {
          success: false,
          error: "Product not found or you do not have permission to delete it.",
        },
        404
      );
    }

    return json(
      {
        success: true,
        message: "Product deleted successfully.",
        id: data.id,
      },
      200
    );
  } catch (error) {
    console.error("[ValvTech products DELETE]", error);

    return json(
      {
        success: false,
        error: "Unable to delete the product.",
      },
      500
    );
  }
}
