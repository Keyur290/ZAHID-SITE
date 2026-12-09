import { NextResponse } from "next/server";
import { getAuthenticatedContext } from "@/lib/supabase/server";

export async function requireStaffMfa() {
  const c=await getAuthenticatedContext();
  if(!c.user || !c.profile) return {ok:false as const,response:NextResponse.json({error:"Authentication required"},{status:401})};
  if(c.profile.role==="customer") return {ok:false as const,response:NextResponse.json({error:"Staff access required"},{status:403})};
  const {data,error}=await c.supabase.auth.mfa.getAuthenticatorAssuranceLevel();
  if(error || data?.currentLevel!=="aal2") return {ok:false as const,response:NextResponse.json({error:"MFA_REQUIRED",redirect:"/auth/mfa"},{status:403})};
  return {ok:true as const,...c};
}
