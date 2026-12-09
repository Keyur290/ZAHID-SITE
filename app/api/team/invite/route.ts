import {NextRequest,NextResponse} from "next/server";
import {createClient} from "@supabase/supabase-js";
import {getAuthenticatedContext} from "@/lib/supabase/server";
export const dynamic="force-dynamic";
const allowedRoles=["sales","engineer","quality","production","inventory","analyst"] as const;
export async function POST(req:NextRequest){
 const c=await getAuthenticatedContext();
 if(!c.user||!c.profile)return NextResponse.json({error:"Authentication required"},{status:401});
 if(c.profile.role!=="admin")return NextResponse.json({error:"Administrator access required"},{status:403});
 const {data:aal}=await c.supabase.auth.mfa.getAuthenticatorAssuranceLevel();
 if(aal?.currentLevel!=="aal2")return NextResponse.json({error:"MFA_REQUIRED"},{status:403});
 const body=await req.json().catch(()=>null);
 const email=String(body?.email||"").trim().toLowerCase(),role=String(body?.role||"");
 if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||!allowedRoles.includes(role as any))return NextResponse.json({error:"Valid email and permitted staff role are required"},{status:400});
 const url=process.env.SUPABASE_URL||process.env.NEXT_PUBLIC_SUPABASE_URL;
 const key=process.env.SUPABASE_SERVICE_ROLE_KEY;
 if(!url||!key)return NextResponse.json({error:"Server invitation credentials are not configured"},{status:500});
 const admin=createClient(url,key,{auth:{autoRefreshToken:false,persistSession:false}});
 const {data:invite,error:inviteError}=await admin.auth.admin.inviteUserByEmail(email,{redirectTo:`${req.nextUrl.origin}/auth`});
 if(inviteError)return NextResponse.json({error:inviteError.message},{status:400});
 const userId=invite.user?.id;
 if(!userId)return NextResponse.json({error:"Invitation did not return a user ID"},{status:502});
 const {error:profileError}=await admin.from("profiles").upsert({id:userId,role,full_name:String(body?.full_name||"").trim()||null,company:String(body?.company||"").trim()||null},{onConflict:"id"});
 if(profileError){await admin.auth.admin.deleteUser(userId);return NextResponse.json({error:`Profile role assignment failed; invite rolled back. ${profileError.message}`},{status:500});}
 await admin.from("audit_logs").insert({actor_id:c.user.id,action:"staff_invited",entity_table:"profiles",entity_id:userId,metadata:{email,role}});
 return NextResponse.json({ok:true,user_id:userId,email,role},{status:201});
}
