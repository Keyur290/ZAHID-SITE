const DEFAULT_PUBLIC_SITE_URL = "https://valvtech.keyurrajani29.workers.dev";

/** Stable public origin for links sent through Supabase email templates. */
export function getPublicSiteUrl() {
  return (process.env.NEXT_PUBLIC_SITE_URL || DEFAULT_PUBLIC_SITE_URL).replace(/\/+$/, "");
}
