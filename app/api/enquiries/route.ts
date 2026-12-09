import { NextRequest, NextResponse } from "next/server";
import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import {
  getAuthenticatedContext,
  isOneOf,
} from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

const STAFF_ROLES = ["admin", "sales"] as const;
const VALID_STATUSES = ["new", "assigned", "in_progress", "quoted", "closed", "spam"] as const;

function cleanText(value: unknown, max: number) {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

type DeliveryStatus = "sent" | "not_configured" | "failed";

async function sendEnquiryEmail(input: { name: string; email: string; company: string; need: string; message: string }): Promise<DeliveryStatus> {
  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.ENQUIRY_FROM_EMAIL;
  const recipients = (process.env.ENQUIRY_TO_EMAIL || "").split(",").map((value) => value.trim()).filter(Boolean);
  if (!apiKey || !from || !recipients.length) return "not_configured";

  try {
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from,
        to: recipients,
        reply_to: input.email,
        subject: `New ValvTech enquiry: ${input.need}`,
        text: [
          "A new verified website enquiry was received.",
          `Name: ${input.name}`,
          `Email: ${input.email}`,
          `Company: ${input.company || "Not provided"}`,
          `Requirement: ${input.need}`,
          "",
          "Application details:",
          input.message,
        ].join("\n"),
      }),
      signal: AbortSignal.timeout(10_000),
    });
    return response.ok ? "sent" : "failed";
  } catch {
    return "failed";
  }
}

async function sendEnquirySms(input: { name: string; email: string; need: string }): Promise<DeliveryStatus> {
  const accountSid = process.env.TWILIO_ACCOUNT_SID;
  const authToken = process.env.TWILIO_AUTH_TOKEN;
  const from = process.env.TWILIO_FROM_NUMBER;
  const to = process.env.ENQUIRY_TO_PHONE;
  if (!accountSid || !authToken || !from || !to) return "not_configured";

  try {
    const form = new URLSearchParams({
      From: from,
      To: to,
      Body: `New ValvTech enquiry: ${input.need}. From ${input.name} (${input.email}). Review it in the staff dashboard.`,
    });
    const response = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(accountSid)}/Messages.json`, {
      method: "POST",
      headers: {
        Authorization: `Basic ${btoa(`${accountSid}:${authToken}`)}`,
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: form.toString(),
      signal: AbortSignal.timeout(10_000),
    });
    return response.ok ? "sent" : "failed";
  } catch {
    return "failed";
  }
}

function sameOrigin(request: NextRequest) {
  const origin = request.headers.get("origin");
  const host = request.headers.get("host");
  if (!origin || !host) return true;
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

async function requireStaff() {
  const context = await getAuthenticatedContext();

  if (!context.user) {
    return { context, response: NextResponse.json({ error: "Sign in is required." }, { status: 401 }) };
  }
  if (!context.profile || !isOneOf(context.profile.role, STAFF_ROLES)) {
    return { context, response: NextResponse.json({ error: "Sales or administrator access is required." }, { status: 403 }) };
  }
  const { data: assurance, error: assuranceError } = await context.supabase.auth.mfa.getAuthenticatorAssuranceLevel();
  if (assuranceError || assurance?.currentLevel !== "aal2") {
    return { context, response: NextResponse.json({ error: "MFA_REQUIRED", redirect: "/auth/mfa" }, { status: 403 }) };
  }
  return { context, response: null };
}

async function databaseError(error: { message: string }) {
  return NextResponse.json({ error: error.message }, { status: 400 });
}

// Staff can read all enquiries allowed by RLS. Customers can read only their
// own linked records. Anonymous visitors cannot read enquiry records.
export async function GET() {
  try {
    const context = await getAuthenticatedContext();
    if (!context.user || !context.profile) {
      return NextResponse.json({ error: "Sign in is required." }, { status: 401 });
    }

    let query = context.supabase
      .from("enquiries")
      .select("id,name,email,company,need,message,status,assigned_to,customer_id,source,created_at,updated_at")
      .order("created_at", { ascending: false })
      .limit(500);

    if (context.profile.role === "customer") {
      query = query.eq("customer_id", context.user.id);
    } else if (!isOneOf(context.profile.role, STAFF_ROLES)) {
      return NextResponse.json({ error: "Your account cannot view enquiries." }, { status: 403 });
    } else {
      const { data: assurance, error: assuranceError } = await context.supabase.auth.mfa.getAuthenticatorAssuranceLevel();
      if (assuranceError || assurance?.currentLevel !== "aal2") {
        return NextResponse.json({ error: "MFA_REQUIRED", redirect: "/auth/mfa" }, { status: 403 });
      }
    }

    const { data, error } = await query;
    if (error) return databaseError(error);
    return NextResponse.json(data ?? []);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unable to load enquiries.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

// Public intake is deliberately available without a website login, but the email
// must be verified at the moment of submission. The browser sends the short-lived
// Supabase access token obtained by verifyOtp; the service-role key is used only
// after the server independently validates that token and the confirmed email.
export async function POST(request: NextRequest) {
  if (!sameOrigin(request)) {
    return NextResponse.json({ error: "Request origin not allowed." }, { status: 403 });
  }

  const url = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey =
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
  process.env.SUPABASE_ANON_KEY;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !anonKey || !serviceKey) {
    return NextResponse.json({ error: "Verified enquiry intake is not configured." }, { status: 503 });
  }

  const authorization = request.headers.get("authorization") || "";
  const tokenMatch = authorization.match(/^Bearer\s+(.+)$/i);
  if (!tokenMatch) {
    return NextResponse.json({ error: "Verify your email before submitting the enquiry." }, { status: 401 });
  }
  const accessToken = tokenMatch[1].trim();
  if (accessToken.length < 20 || accessToken.length > 8192) {
    return NextResponse.json({ error: "Invalid verification session." }, { status: 401 });
  }

  let body: Record<string, unknown>;
  try { body = await request.json(); }
  catch { return NextResponse.json({ error: "Invalid enquiry payload." }, { status: 400 }); }

  if (cleanText(body.website, 200)) return NextResponse.json({ success: true }, { status: 201 });

  const name = cleanText(body.name, 120);
  const email = cleanText(body.email, 240).toLowerCase();
  const company = cleanText(body.company, 180);
  const need = cleanText(body.need, 500);
  const message = cleanText(body.message, 5000);
  if (name.length < 2 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || need.length < 2 || message.length < 8) {
    return NextResponse.json({ error: "Provide a valid name, email, requirement and application details." }, { status: 400 });
  }

  const verifier = createSupabaseClient(url, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${accessToken}` } },
  });
  const { data: verified, error: verifyError } = await verifier.auth.getUser(accessToken);
  const user = verified.user;
  if (verifyError || !user || !user.email_confirmed_at || (user.email || "").toLowerCase() !== email) {
    return NextResponse.json({ error: "Email verification is missing, expired or does not match this enquiry." }, { status: 401 });
  }

  // The profile trigger created a least-privilege customer profile on signup.
  // Refuse staff identities here so a team login cannot be repurposed as a client account.
  const { data: profile, error: profileError } = await verifier
    .from("profiles")
    .select("id,role")
    .eq("id", user.id)
    .maybeSingle();
  if (profileError || !profile) {
    return NextResponse.json({ error: "Your verified email has no ValvTech customer profile yet. Please retry in a moment." }, { status: 409 });
  }
  if (profile.role !== "customer") {
    return NextResponse.json({ error: "This email belongs to a ValvTech staff account. Please use a customer email address." }, { status: 403 });
  }

  const admin = createSupabaseClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const { error: insertError } = await admin.from("enquiries").insert({
    customer_id: user.id,
    name,
    email,
    company: company || null,
    need,
    message,
    source: "website",
  });
  if (insertError) {
    return NextResponse.json({ error: "We verified your email but could not save the enquiry. Please try again." }, { status: 500 });
  }

  const notificationInput = { name, email, company, need, message };
  const [emailNotification, smsNotification] = await Promise.all([
    sendEnquiryEmail(notificationInput),
    sendEnquirySms(notificationInput),
  ]);
  return NextResponse.json({
    success: true,
    customer_id: user.id,
    notifications: { email: emailNotification, sms: smsNotification },
  }, { status: 201 });
}

export async function PATCH(request: NextRequest) {
  if (!sameOrigin(request)) {
    return NextResponse.json({ error: "Request origin not allowed." }, { status: 403 });
  }

  const auth = await requireStaff();
  if (auth.response) return auth.response;

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid update payload." }, { status: 400 });
  }

  const id = cleanText(body.id, 80);
  const status = cleanText(body.status, 30);
  if (!id || !VALID_STATUSES.includes(status as (typeof VALID_STATUSES)[number])) {
    return NextResponse.json({ error: "A valid enquiry ID and status are required." }, { status: 400 });
  }

  const updates: { status: string; assigned_to?: string | null } = { status };
  if ("assigned_to" in body) {
    updates.assigned_to = body.assigned_to === null || body.assigned_to === ""
      ? null
      : cleanText(body.assigned_to, 80) || null;
  }

  const { data, error } = await auth.context.supabase
    .from("enquiries")
    .update(updates)
    .eq("id", id)
    .select("id,name,email,company,need,message,status,assigned_to,created_at,updated_at")
    .maybeSingle();

  if (error) return databaseError(error);
  if (!data) return NextResponse.json({ error: "Enquiry not found or access denied." }, { status: 404 });
  return NextResponse.json(data);
}

export async function DELETE(request: NextRequest) {
  if (!sameOrigin(request)) {
    return NextResponse.json({ error: "Request origin not allowed." }, { status: 403 });
  }

  const auth = await getAuthenticatedContext();
  if (!auth.user) return NextResponse.json({ error: "Sign in is required." }, { status: 401 });
  if (auth.profile?.role !== "admin") {
    return NextResponse.json({ error: "Administrator access is required to delete enquiries." }, { status: 403 });
  }
  const { data: assurance, error: assuranceError } = await auth.supabase.auth.mfa.getAuthenticatorAssuranceLevel();
  if (assuranceError || assurance?.currentLevel !== "aal2") {
    return NextResponse.json({ error: "MFA_REQUIRED", redirect: "/auth/mfa" }, { status: 403 });
  }

  const id = request.nextUrl.searchParams.get("id");
  if (!id) return NextResponse.json({ error: "Enquiry ID is required." }, { status: 400 });

  const { error, count } = await auth.supabase
    .from("enquiries")
    .delete({ count: "exact" })
    .eq("id", id);

  if (error) return databaseError(error);
  if (!count) return NextResponse.json({ error: "Enquiry not found or access denied." }, { status: 404 });
  return NextResponse.json({ success: true });
}
