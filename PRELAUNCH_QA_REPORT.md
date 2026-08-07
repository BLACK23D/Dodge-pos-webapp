# Dodge POS pre-launch QA report

Review date: 2026-08-07  
Scope: responsive POS PWA, shadcn dashboard, Supabase database and Edge Functions  
Release recommendation: **NO-GO until the two blockers below are closed.**

## Blockers

| Severity | Location | Description | Suggested fix | Status |
|---|---|---|---|---|
| Blocker | Production release configuration | `RELEASE_VERSION`, `SUPPORT_URL`, `PRIVACY_URL`, and `TERMS_URL` are unset. The automated release gate fails and the legal/support destinations cannot be invented safely. | Supply the production version and published support, privacy, and terms URLs in the Vercel environment, then rerun `node release-check.mjs`. | Open — owner input required |
| Blocker | Authenticated POS and admin workflows | The available saved login was rejected. Login failure and password-recovery UI were tested, but checkout, shifts, inventory, orders, shop provisioning, subscription actions, receipt output, and role-specific screens could not be re-run end-to-end against production data. | Provide a dedicated staging Owner/Manager/Staff account or create an isolated test shop, then execute the E2E matrix before launch. | Open — test credentials required |

## Major issues

| Severity | Location | Description | Suggested fix | Status |
|---|---|---|---|---|
| Major | Supabase Auth | Leaked-password protection is unavailable on the current Free plan. Strong password rules, email confirmation, secure email change, and current-password verification are enabled, but known-compromised-password screening remains absent. | Upgrade Supabase and enable leaked-password protection before accepting broad public usage. | Open — plan upgrade required |
| Major | `posinv_reconcile_mpesa_order` and `posinv_confirm_external_reversal` | A Manager-supplied reference is still accepted as proof of M-PESA settlement or reversal. Tenant, role, format, state, and uniqueness checks exist, but provider authenticity does not. | When enabling Daraja, move confirmation to a provider-verified service-role path or require independent approval with immutable evidence. | Open — Daraja owner scope |
| Major | Staging capacity test | The load harness correctly refuses to target an unconfirmed environment. No authenticated staging URL/token was available, so concurrent checkout/catalog behavior was not load-tested in this review. | Set the documented staging-only variables, run the staged load workflow, and retain p95/error-rate evidence before go-live. Never run it against production. | Open — staging access required |

## Minor issues

| Severity | Location | Description | Suggested fix | Status |
|---|---|---|---|---|
| Minor | Product image URLs | Legacy arbitrary HTTPS product image URLs can disclose staff IP address, user agent, and request timing to the image host. No credentials or referrer are sent. | Migrate remaining products to the private `product-images` bucket and eventually restrict client images to signed project storage URLs. | Open — compatibility-preserving migration needed |
| Minor | Supabase Security Advisor | Nineteen warnings remain: eighteen authenticated `SECURITY DEFINER` RPC warnings plus leaked-password protection. Static review found explicit authentication, role, tenant, subscription, search-path, and grant controls on the intended RPCs. | Keep the RPC warnings documented and re-audit them on every migration; resolve the password warning through the plan upgrade above. | Accepted with controls |
| Minor | Supabase Performance Advisor | After the foreign-key index migration, the advisor reports zero errors and zero warnings. Its remaining info items are unused-index observations on a low-traffic database, including newly deployed indexes. Removing them now would undermine planned high-traffic paths. | Reassess index usage only after representative production traffic and query-statistics retention. | Accepted |

## Resolved during this review

| Severity | Location | Description | Suggested fix | Status |
|---|---|---|---|---|
| Major | Checkout discounts | Staff and Trainee accounts could previously submit discounts up to 100%, allowing zero-value paid sales that reduced inventory. | Enforce Manager authorization in a database trigger and remove discount controls for non-managers. | Fixed and deployed |
| Major | eTIMS submission | Failed submissions had no cooldown or attempt ceiling, and the adapter URL could use plaintext HTTP. | Add a five-minute cooldown, eight-attempt ceiling, HTTPS-only URL validation, stable public errors, and deploy the Edge Function. | Fixed and deployed |
| Major | Client telemetry | Authenticated users could insert unbounded error rows and the stated 30-day retention was not implemented. | Revoke direct inserts; apply serialized user/shop quotas and enforce opportunistic 30-day deletion. | Fixed and deployed |
| Major | Owner WhatsApp reports | Concurrent/repeated daily report requests could call the paid provider more than once. | Add a tenant/day claim lease, terminal sent state, cooldown, attempt cap, and correlation-safe errors. | Fixed and deployed |
| Major | Foreign-key performance | Twelve live foreign keys lacked covering indexes, increasing full-scan and lock risk under load. | Add the exact twelve covering indexes and rerun Performance Advisor. | Fixed and deployed |
| Minor | Offline sale queue | Queued orders survived normal sign-out without tenant binding. | Bind records to user and shop, filter/sync by both, and block sign-out until queued sales sync. | Fixed |
| Minor | Product image upload | Client preview accepted unsupported and oversized files. | Match the server's JPEG/PNG/WebP/HEIC/HEIF and 5 MB limits and revoke preview object URLs. | Fixed |
| Minor | Service worker | A successful same-origin non-HTML navigation could replace the cached offline document. | Cache navigation responses as the offline shell only when the response is HTML. | Fixed |
| Minor | Error handling | Several POS and dashboard paths displayed raw Supabase errors. | Map failures to safe actionable messages and log bounded diagnostic details separately. | Fixed |
| Minor | Voice input | An unbounded spoken numeric quantity could freeze the POS tab. | Validate safe integers and cap one voice command at 50 items. | Fixed |

## Verification evidence

- Responsive login shell: 423 px viewport, 423 px document width, no horizontal overflow.
- Brand palette retained and sampled WCAG AA contrast passes: lime/black 15.51:1, off-white/black 18.69:1, muted/black 8.19:1, destructive/error 6.60:1, and disabled text/background 7.39:1.
- Static POS checks: 202 DOM IDs and 8 local assets verified; JavaScript syntax valid; five focused core tests pass.
- Dashboard: TypeScript and ESLint pass; Next.js 16 production build completes with `/`, `/dashboard`, `/_not-found`, and `/icon.png` statically generated.
- Backend: repository verifier passes with 33 migrations and 6 Edge Functions; SQL diff checks pass.
- Supabase after deployment: Security Advisor 0 errors; Performance Advisor 0 errors and 0 warnings.
- Security scans: client scan completed with six low findings; backend scan completed with one high and four medium findings on its original snapshot. All except the Daraja/manual-payment finding were remediated after that snapshot.

## Excluded from this web/app review

Texture and physical-material inspection were excluded because this is a web application, not a 3D, game, or physical product.
