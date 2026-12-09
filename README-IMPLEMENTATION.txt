VALVTECH — ENTERPRISE WORKFLOW EXTENSION
========================================

This is an additive implementation pack for the existing ValvTech Next.js + Supabase
project. It adds dedicated workflows for quotations, inventory transactions, work orders,
quality sign-offs, dispatch, mandatory staff MFA (AAL2), password recovery, and staff
invitations.

IMPORTANT DEPLOYMENT ORDER
--------------------------
1. Back up the Supabase project.
2. Confirm the existing consolidated migration has been applied:
   202611150002_valvtech_production_compatibility.sql
3. Apply supabase/enterprise-workflows.sql in Supabase SQL Editor.
4. Install @supabase/ssr if not already installed:
   npm install @supabase/ssr
5. Set server-only environment variables:
   SUPABASE_URL=https://YOUR_PROJECT.supabase.co
   SUPABASE_SERVICE_ROLE_KEY=YOUR_SERVICE_ROLE_KEY
   NEXT_PUBLIC_SUPABASE_URL=https://YOUR_PROJECT.supabase.co
   NEXT_PUBLIC_SUPABASE_ANON_KEY=YOUR_PUBLISHABLE_OR_ANON_KEY
   Never expose SUPABASE_SERVICE_ROLE_KEY with a NEXT_PUBLIC_ prefix.
6. Copy the files to the exact paths shown in this archive. Merge the new operations
   link into the existing staff navigation; do not replace the rest of the site.
7. Configure Supabase Auth:
   - Email/password enabled.
   - MFA TOTP enabled in Authentication > Providers / MFA.
   - Set production Site URL and allowed redirect URLs:
       https://YOUR_DOMAIN/auth
       https://YOUR_DOMAIN/auth/forgot-password
       https://YOUR_DOMAIN/auth/reset-password
   - Configure SMTP before using invitations or password recovery in production.
   - Disable public sign-ups if only invited customers/staff are allowed.
8. Apply the guidance in EXISTING-API-MFA-PATCH.txt to the existing products/enquiries CRUD routes. Public catalogue read and public enquiry submission remain public; staff mutations and private enquiry operations require AAL2.\n9. Run npm run typecheck and npm run build, then execute the acceptance tests below.

NEW ROUTES
----------
app/operations/page.tsx
app/operations/operations.css\napp/operations/operations-console.tsx
app/api/operations/route.ts
app/api/team/invite/route.ts\nlib/supabase/require-staff-mfa.ts\napp/manage/team/page.tsx
app/auth/mfa/page.tsx
app/auth/forgot-password/page.tsx
app/auth/reset-password/page.tsx
supabase/enterprise-workflows.sql

ROLE DESIGN
-----------
admin: all operational modules and staff invitations.
sales: create/manage quotations; view customer and dispatch information; create dispatch.
engineer: create/release/execute work orders; view product and quotation context.
production: execute work orders and record production progress.
inventory: manage materials, receive/issue/return/adjust stock, create dispatches.
quality: record and sign inspection outcomes; cannot change a signed inspection.
customer: no internal operational workspace. Existing /portal remains customer-only.

MFA
---
All staff API operations and the /operations screen require Supabase AAL2. A staff user
must enrol a TOTP authenticator and verify a challenge. Customers are not forced into
staff MFA by these routes. The auth project must have TOTP MFA enabled. Enrolment QR
codes are rendered as the Supabase-provided QR SVG. Recovery codes and factor secrets
must never be logged or stored by this application.

PASSWORD RESET
--------------
Forgot-password sends Supabase's recovery email. Reset-password accepts the recovery
session and updates the password. SMTP and redirect URLs must be configured in Supabase.

STAFF INVITATIONS
-----------------
Only an AAL2 admin can invite staff. The server creates the Auth invitation using the
service-role key and then assigns the requested role in public.profiles. Public role
selection is not provided. If profile assignment fails, the endpoint attempts to delete
the newly-created Auth user to avoid an orphaned privileged invitation. Invitations
require working SMTP. Use this endpoint only over HTTPS.

FINANCIAL / INVENTORY CONTROLS
------------------------------
Quotation totals are calculated server-side in a database function. A quotation starts
as draft; only sales/admin can submit for review and only admin can mark it sent/accepted/
rejected. Inventory movements are append-only and posted through a transaction function
that prevents an issue from taking stock below zero. Corrections use a new adjustment or
return movement, never editing/deleting historical movement rows.
Work-order status changes follow a constrained state machine.
Quality sign-off records the authenticated inspector and timestamp; signed rows are
immutable except by admin through a separately audited correction process.
Dispatch quantities cannot exceed the remaining quantity on the linked work order.
The UI is a workflow console, not a substitute for approved engineering drawings,
statutory compliance, calibrated test equipment, ERP accounting, or an authorised
commercial approval matrix.

ACCEPTANCE TESTS
----------------
- Staff with AAL1 is redirected from /operations to /auth/mfa.
- Staff API calls at AAL1 receive HTTP 403 with MFA_REQUIRED.
- Customer cannot access /operations or any operational API.
- Sales can create a quote but cannot post inventory, execute work orders, sign quality,
  or invite staff.
- Inventory can post receipt/issue/return/adjustment; issue that would create negative
  stock is rejected atomically.
- Production can update only permitted work-order transitions.
- Quality can sign an inspection; after sign-off, ordinary users cannot alter it.
- Dispatch quantity cannot exceed the work-order balance.
- Only admin can invite staff and assign roles.
- Password recovery link opens /auth/reset-password and allows a new password.
- RLS is tested using real separate accounts for every role, not only an admin account.

The archive includes code and SQL, but cannot connect to your private Supabase project,
send real email, enrol a real authenticator, or execute production acceptance tests from
this chat. Run the tests above in your own Supabase project before exposing the workflows
to customers or production staff.
