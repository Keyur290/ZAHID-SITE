# ValvTech repair and release setup

## What this repair changes

- Restores `lib/supabase/server.ts`, including cookie-aware Supabase SSR sessions, profile lookup, role types and the existing `createClient` alias.
- Restores the public brand/PWA assets from the previous ValvTech public-assets package and adds the missing `/sw.js` service worker.
- Keeps public browsing and the catalogue anonymous.
- Changes website enquiry intake to a two-step email OTP flow. A customer account is created/linked only when the visitor starts an enquiry. The API validates the Supabase access token, confirmed email, matching submitted email and `customer` profile before using the server-only service key to insert the enquiry.
- Fixes the MFA step-up experience: an already-enrolled staff authenticator now receives a challenge after password login; a stale pending enrollment is replaced so a fresh QR can be displayed.
- Routes quotation status changes through `vt_transition_quotation` and includes the role/workflow RLS hardening SQL.
- Adds a read-only database schema verification query.

## Environment variables

Copy `.env.example` to `.env.local` and set real values:

```env
NEXT_PUBLIC_SUPABASE_URL=https://YOUR_PROJECT.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=YOUR_PUBLIC_ANON_OR_PUBLISHABLE_KEY
SUPABASE_URL=https://YOUR_PROJECT.supabase.co
SUPABASE_SERVICE_ROLE_KEY=YOUR_SERVER_ONLY_SERVICE_ROLE_KEY
```

Never prefix `SUPABASE_SERVICE_ROLE_KEY` with `NEXT_PUBLIC_`, never commit `.env.local`, and never put the service key in browser code.

## Supabase email OTP configuration

In Supabase Dashboard:

1. Open Authentication → Providers → Email and ensure email sign-in is enabled.
2. Open Authentication → Email Templates → Magic Link.
3. Use the OTP token placeholder `{{ .Token }}` in the message body (rather than only a confirmation URL), so the visitor receives the six-digit code entered by the form.
4. Set a suitable OTP expiry and keep Supabase's email rate limits enabled.
5. Configure SMTP for reliable delivery before public launch; the default provider has sending limits.

## Staff enquiry notifications

Verified enquiries are saved to Supabase first. Optional staff notifications can then be sent by email (Resend) and/or SMS (Twilio). Set these as server-only environment variables in `.env.local` for local development and in the hosting provider for production:

- Email: `RESEND_API_KEY`, `ENQUIRY_FROM_EMAIL`, and `ENQUIRY_TO_EMAIL` (one or more comma-separated recipients). Verify the sender domain with Resend.
- SMS: `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_FROM_NUMBER`, and `ENQUIRY_TO_PHONE`.

Never prefix these secrets with `NEXT_PUBLIC_`. The form reports whether an enquiry was saved and whether each configured notification was delivered. If no recipient/provider is configured, it states that the enquiry was saved to the staff workspace but no notification was sent. Failed notification delivery does not discard the saved enquiry or ask the customer to submit it again.

The website does not require a login to browse. The first submit sends the code; the second submit verifies the code and creates the enquiry. The verified session is signed out after successful submission.

## Database migration order

Back up the database first. Do not blindly rerun migrations that have already succeeded.

1. If the consolidated base migration has not been applied, apply `supabase/202611150002_valvtech_production_compatibility.sql` once.
2. If the enterprise workflow extension has not been applied, apply `supabase/enterprise-workflows.sql` once. This copy fixes the malformed literal `\\n` before the `vt_transition_dispatch` grant.
3. Apply `supabase/20261207_role_workflow_hardening.sql` after both migrations. It narrows direct RLS writes and moves ledger, inspection, dispatch and workflow-event mutations behind role-checked RPC functions. It also adds `vt_transition_quotation` used by the API.
4. Run `supabase/verify-commercial-schema.sql`. Every required table, column and function should return `exists = true`.

If the base or enterprise migration previously failed inside its transaction, it should have rolled back. Confirm the actual database state before choosing which step to rerun. Do not run the role-hardening patch before the extension, because it intentionally expects those tables and RPC functions.

## Staff login and MFA

- Staff sign in at `/auth` with the provisioned Supabase account.
- First staff sign-in redirects to `/auth/mfa` to enrol a TOTP authenticator.
- Subsequent staff sign-ins challenge the already-enrolled authenticator and require AAL2 before dashboard/API access.
- Create the first administrator in Supabase Auth, then assign `profiles.role = 'admin'` from the trusted Supabase SQL Editor using that Auth user's UUID. Never add a public role selector.
- Team invitations use the server-only service-role key and are administrator/MFA gated.

## Commercial workflow mapping

The operations API is mapped to the migration's schema and RPC names:

- Quotations: `quotations`, `quotation_items`, `vt_create_quotation`, `vt_transition_quotation`.
- Materials and inventory: `materials`, `inventory_movements`, `vt_post_inventory_movement`.
- Production: `work_orders`, `vt_transition_work_order`, `vt_record_work_order_output`.
- Quality: `quality_inspections`, `vt_sign_quality_inspection`.
- Dispatch: `dispatches`, `vt_create_dispatch`, `vt_transition_dispatch`.
- Event history: `workflow_events`.

The browser never receives the service-role key. Inventory movements and signed quality inspections are treated as immutable evidence; corrections should be compensating transactions or superseding inspection records.

## Local verification commands (PowerShell)

From `C:\VTCL`:

```powershell
npm ci
npm run typecheck
npm run build
npm run dev
```

Then test:

1. Open `/` in a private browser window. Catalogue browsing must work without signing in.
2. Submit an enquiry: send OTP, enter the email code, and confirm a new enquiry appears in Supabase with `customer_id` set to the verified customer Auth UID.
3. Confirm anonymous `GET /api/enquiries` is rejected and anonymous `POST /api/enquiries` without a verified bearer token is rejected.
4. Sign in as a customer and confirm `/portal` shows only that customer's enquiries.
5. Sign in as staff, enrol MFA, sign out, sign in again, and confirm the authenticator challenge is required before `/manage` or `/operations` data access.
6. Test each role against the permission matrix and try direct REST writes as well as UI actions.
7. Create a draft quotation, submit it for review, then approve/send/accept or reject it as an administrator.
8. Post a material receipt, attempt an over-issue, create/release a work order, record output, sign an inspection and create/transition a dispatch.

## Asset and video notes

The archive did not contain a local MP4. The hero now tries the Pexels grinding clip at 4K, then 1080p and 540p, with a poster image. A network-restricted environment cannot guarantee a remote video stream. For a dependable production hero, obtain a licensed copy of the chosen grinding footage and place it at `public/media/hero-grinding.mp4`; then add that local source first in `app/page.tsx`. The restored public folder includes the raster ValvTech icons, manifest, photo-source manifest and PWA service worker, but the catalogue's third-party product photos remain remote references and are not ValvTech-owned product photography.

## Verification limitation

This repair environment had no usable npm registry/network access and no Supabase project credentials. The supplied source and SQL schema were inspected and the API/RPC mappings were statically aligned, but a successful `npm ci`, Next.js production build, live OTP email delivery, staff MFA session test, RLS test or commercial transaction test has **not** been claimed. Run the commands and live test cases above against your configured project before sending the client demo link.
