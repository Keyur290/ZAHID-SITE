
import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { cookies } from "next/headers";
import type { User } from "@supabase/supabase-js";

export type ValvTechRole =
  | "admin"
  | "sales"
  | "engineer"
  | "quality"
  | "production"
  | "inventory"
  | "analyst"
  | "customer";

export type ValvTechProfile = {
  id: string;
  full_name: string | null;
  company: string | null;
  role: ValvTechRole;
};

type CookieToSet = {
  name: string;
  value: string;
  options?: CookieOptions;
};

function getSupabaseConfig() {
  const url =
    process.env.NEXT_PUBLIC_SUPABASE_URL ||
    process.env.SUPABASE_URL;

  const anonKey =
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    process.env.SUPABASE_ANON_KEY;

  if (!url || !anonKey) {
    throw new Error(
      "Supabase configuration is missing. Check the Supabase URL and anonymous key environment variables."
    );
  }

  return { url, anonKey };
}

export async function createSupabaseServerClient() {
  const { url, anonKey } = getSupabaseConfig();
  const cookieStore = await cookies();

  return createServerClient(url, anonKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },

      setAll(cookiesToSet: CookieToSet[]) {
        try {
          cookiesToSet.forEach(({ name, value, options }) => {
            cookieStore.set(name, value, options);
          });
        } catch {
          // Cookie writes may be unavailable in Server Components.
          // Route Handlers can write refreshed authentication cookies.
        }
      },
    },
  });
}

export const createClient = createSupabaseServerClient;

export async function getAuthenticatedContext(): Promise<{
  supabase: Awaited<ReturnType<typeof createSupabaseServerClient>>;
  user: User | null;
  profile: ValvTechProfile | null;
}> {
  const supabase = await createSupabaseServerClient();

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return {
      supabase,
      user: null,
      profile: null,
    };
  }

  const { data, error } = await supabase
    .from("profiles")
    .select("id, full_name, company, role")
    .eq("id", user.id)
    .maybeSingle();

  if (error || !data) {
    return {
      supabase,
      user,
      profile: null,
    };
  }

  return {
    supabase,
    user,
    profile: data as ValvTechProfile,
  };
}

export function isOneOf(
  role: string | null | undefined,
  allowed: readonly string[]
): boolean {
  return typeof role === "string" && allowed.includes(role);
}
