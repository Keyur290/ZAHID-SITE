import { redirect } from "next/navigation";
import { getAuthenticatedContext } from "@/lib/supabase/server";
import OperationsConsole from "./operations-console";
import "./operations.css";

export const dynamic="force-dynamic";
export default async function OperationsPage() {
  const c=await getAuthenticatedContext();
  if(!c.user || !c.profile) redirect("/auth");
  if(c.profile.role==="customer") redirect("/portal");
  const {data}=await c.supabase.auth.mfa.getAuthenticatorAssuranceLevel();
  if(data?.currentLevel!=="aal2") redirect("/auth/mfa?next=/operations");
  return <OperationsConsole role={c.profile.role} name={c.profile.full_name||"Team member"} />;
}
