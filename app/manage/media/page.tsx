import { redirect } from "next/navigation";
import { getAuthenticatedContext } from "@/lib/supabase/server";
import ProductMediaManager from "@/components/product-media-manager";

export const dynamic = "force-dynamic";
export default async function ProductMediaPage() {
  const context = await getAuthenticatedContext();
  if (!context.user || !context.profile) redirect("/auth");
  if (!["admin", "engineer", "quality"].includes(context.profile.role)) redirect("/manage");
  const { data: assurance } = await context.supabase.auth.mfa.getAuthenticatorAssuranceLevel();
  if (assurance?.currentLevel !== "aal2") redirect("/auth/mfa?next=/manage/media");
  const { data } = await context.supabase.from("products").select("id,name,status").order("name");
  return <ProductMediaManager products={data || []} role={context.profile.role} />;
}
