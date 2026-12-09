import { NextResponse } from "next/server";
import { getAuthenticatedContext } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const { user, profile, supabase } = await getAuthenticatedContext();

    if (!user) {
      return NextResponse.json({ error: "Not signed in." }, { status: 401 });
    }

    if (!profile) {
      return NextResponse.json(
        { error: "Your account profile is not provisioned. Contact ValvTech support." },
        { status: 403 }
      );
    }

    const { data: assurance } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
    const mfaRequired = profile.role !== "customer" && assurance?.currentLevel !== "aal2";

    return NextResponse.json({
      mfaRequired,
      user: {
        id: user.id,
        email: user.email,
      },
      profile,
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Unable to verify session.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
