VALVTECH — PROFESSIONAL SOURCE PACKAGE
======================================

This package is a consolidated Next.js + Supabase source project. Extract the ZIP, open
PowerShell in the extracted VTCL folder, and run the setup sequence below.

BRAND AND PUBLIC EXPERIENCE
- Brand spelling: ValvTech.
- Text-only ValvTech wordmark; no V–T monogram is used.
- Industrial machinery/grinding video hero, product catalogue, search and family filters.
- Product detail viewer supports zoom, pan and fullscreen. True AR placement is not claimed;
  it requires approved product CAD assets (GLB/USDZ).
- Product descriptions distinguish catalogue references from verified ValvTech specifications.
- Public product enquiry form, Valson technical assistant and light/dark appearance.
- Text-only wordmark with restrained gold accent.

AUTHENTICATION AND OPERATIONS
- Supabase email/password authentication, password recovery and TOTP MFA routes.
- Staff workspace and customer portal routes.
- Role-guarded product/enquiry APIs and staff-only operational API.
- Operations modules currently implemented in the UI: quotations, materials, inventory ledger,
  work orders, quality sign-offs and dispatches.
- Staff invitation endpoint requires server-side service-role credentials and administrator MFA.
- Database workflow SQL includes audit events and guarded workflow functions.

SETUP (WINDOWS POWERSHELL)
1. Install Node.js 20.9 or later.
2. Copy .env.example to .env.local and fill in the Supabase values.
3. Run npm install.
4. Back up the Supabase project and review the SQL against its current schema.
5. Apply supabase/202611150002_valvtech_production_compatibility.sql, then
   supabase/role-access-patch.sql, then supabase/enterprise-workflows.sql.
   Do not run migrations on production without reviewing the schema and taking a backup.
6. Run npm run typecheck and npm run build.
7. Complete TEST-PLAN.txt against a staging Supabase project before deployment.

CLOUDFLARE
- next.config.mjs uses ESM, matching package.json type=module.
- wrangler.jsonc targets the OpenNext Cloudflare worker output.
- Run npm run preview only after npm install and a successful local build.
- Configure the same Supabase variables as Cloudflare secrets; service-role key must remain
  server-only. Set the production Supabase Auth Site URL and redirect allow-list to HTTPS URLs.

IMPORTANT LIMITATIONS / HONEST STATUS
- This ZIP was assembled from the uploaded Dec 2 source archive plus its embedded complete-code
  reference. Missing browser client, auth/manage/portal styles and pages, PWA registration,
  TypeScript config and Cloudflare config were restored or added during packaging.
- The package has NOT been freshly compiled in this environment: npm registry access failed
  (DNS/network EAI_AGAIN) while attempting dependency installation. The earlier successful
  Dec 4 build reported by the project owner was from their local working tree, not this ZIP.
- No connection to the owner's private Supabase project was available. Auth, MFA, RLS, SQL,
  invitation email, Valson database reads and operational workflows still require staging tests.
- The product and process photographs are third-party remote image URLs from the supplied source
  project. Their availability, exact model match, resolution and reuse rights are not certified.
  Product imagery must be checked before commercial publication. The selected hero video is a third-party Pexels grinding / metalworking clip whose asset filename
  identifies UHD 3840 × 2160 at 30 fps. It is not ValvTech-owned footage; confirm current availability
  and licence terms before commercial use.
- Public market price references are third-party listing examples, not ValvTech prices. They are
  labelled as indicative and linked to their supplied sources. Prices may change and should be
  rechecked before publication or quotation.
- This package is a complete source handoff, not a certified production release. Do not enter live
  customer, financial or operational data until the staging acceptance tests pass.

SECURITY
- No .env.local, service-role key, API secret, node_modules or production data is included.
- Never commit .env.local or expose SUPABASE_SERVICE_ROLE_KEY through NEXT_PUBLIC_ variables.
- Keep RLS enabled and test every role using separate accounts.
