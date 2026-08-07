# Dodge POS pre-launch QA report

Review date: 2026-08-07  
Scope: responsive POS PWA, shadcn dashboard, Supabase database and Edge Functions  
Release recommendation: **NO-GO until the four owner/external gates below are closed.**

## Blockers

| Severity | Location | Description | Suggested fix | Status |
|---|---|---|---|---|
| Blocker | Production release configuration | `RELEASE_VERSION`, `SUPPORT_URL`, `PRIVACY_URL`, and `TERMS_URL` are unset. The automated release gate fails and legal/support destinations cannot be invented safely. | Supply the production version and published support, privacy, and terms URLs in Vercel, then rerun `node release-check.mjs`. | Open — owner input required |
| Blocker | Authenticated POS and admin workflows | The available saved login was rejected. Login failure and password recovery were tested, but checkout, shifts, inventory, orders, shop provisioning, subscriptions, receipt output, and role-specific screens could not be re-run end-to-end. | Provide dedicated staging Owner, Manager, and Staff accounts or an isolated test shop, then execute the E2E matrix. | Open — test credentials required |
| Blocker | Staging capacity test | The load harness correctly refuses to target an unconfirmed environment. No authenticated staging URL/token was available, so concurrent checkout and catalog behavior was not load-tested. | Configure the documented staging-only variables, run the load workflow, and retain p95 and error-rate evidence. Never run it against production. | Open — staging access required |
| Blocker | Supabase Auth protection | Leaked-password protection is unavailable on the current Free plan. Strong password rules, email confirmation, secure email change, and current-password verification are enabled. | Upgrade Supabase and enable leaked-password protection before broad public usage. | Open — plan upgrade required |

## Major issues

| Severity | Location | Description | Suggested fix | Status |
|---|---|---|---|---|
| Major | Daraja settlement integration | Manual settlement and reversal functions are inaccessible to public, anonymous, and authenticated roles, and the client feature remains disabled. Provider-confirmed M-PESA settlement is not implemented. | Keep Daraja disabled until a server-side callback verifies provider authenticity and transaction state before a service-role-only state change. | Safely disabled — external integration required |

## Minor issues

| Severity | Location | Description | Suggested fix | Status |
|---|---|---|---|---|
| Minor | Supabase Security Advisor | Seventeen warnings remain after revoking the two manual M-PESA functions: guarded authenticated `SECURITY DEFINER` RPC warnings plus leaked-password protection. Static review found explicit authentication, role, tenant, subscription, search-path, and grant controls on intended RPCs. | Re-audit intended RPCs on every migration; resolve the password warning through the plan upgrade above. | Accepted with controls |
| Minor | Supabase Performance Advisor | The last completed review reported zero errors and zero warnings. Remaining info items were unused-index observations on a low-traffic database, including newly deployed indexes. Removing them now would undermine planned high-traffic paths. | Reassess index usage after representative production traffic and query-statistics retention. | Accepted |

## Resolved during this review

| Severity | Location | Description | Suggested fix | Status |
|---|---|---|---|---|
| Major | Checkout discounts | Staff and Trainee accounts could submit discounts up to 100%, allowing zero-value paid sales that reduced inventory. | Enforce Manager authorization in a database trigger and remove discount controls for non-managers. | Fixed and deployed |
| Major | eTIMS submission | Failed submissions lacked a cooldown and attempt ceiling, and the adapter URL could use plaintext HTTP. | Add a five-minute cooldown, eight-attempt ceiling, HTTPS-only validation, stable public errors, and deploy the Edge Function. | Fixed and deployed |
| Major | Client telemetry | Authenticated users could insert unbounded error rows and the stated 30-day retention was not implemented. | Revoke direct inserts, apply serialized user/shop quotas, and enforce opportunistic 30-day deletion. | Fixed and deployed |
| Major | Owner WhatsApp reports | Concurrent or repeated daily report requests could call the paid provider more than once. | Add a tenant/day claim lease, terminal sent state, cooldown, attempt cap, and correlation-safe errors. | Fixed and deployed |
| Major | Foreign-key performance | Twelve live foreign keys lacked covering indexes, increasing full-scan and lock risk under load. | Add the exact twelve covering indexes and rerun Performance Advisor. | Fixed and deployed |
| Major | Manual M-PESA confirmation | A Manager-supplied reference could act as proof of settlement or reversal without provider verification. | Revoke both manual RPCs from public, anonymous, and authenticated roles and keep the integration disabled until Daraja verification exists. | Fixed and deployed |
| Minor | Offline sale queue | Queued orders survived normal sign-out without tenant binding. | Bind records to user and shop, filter and sync by both, and block sign-out until queued sales sync. | Fixed |
| Minor | Product image upload | Client preview accepted unsupported and oversized files. | Match server JPEG/PNG/WebP/HEIC/HEIF and 5 MB limits and revoke preview object URLs. | Fixed |
| Minor | Product image URLs | Arbitrary HTTPS image URLs could disclose staff network metadata to a tracking host. | Allow only the app origin, project Supabase origin, Open Food Facts, and local blob previews in runtime validation and CSP. | Fixed |
| Minor | Service worker | A successful same-origin non-HTML navigation could replace the cached offline document. | Cache navigation responses as the offline shell only when the response is HTML. | Fixed |
| Minor | Error handling | Several POS and dashboard paths displayed raw Supabase errors. | Map failures to safe actionable messages and log bounded diagnostics separately. | Fixed |
| Minor | Voice input | An unbounded spoken numeric quantity could freeze the POS tab. | Validate safe integers and cap one voice command at 50 items. | Fixed |

## Verification evidence

- Responsive login shell: 423 px viewport, 423 px document width, no horizontal overflow.
- Brand palette retained and sampled WCAG AA contrast passes: lime/black 15.51:1, off-white/black 18.69:1, muted/black 8.19:1, error 6.60:1, and disabled text/background 7.39:1.
- Static POS checks: 202 DOM IDs and 8 local assets verified; JavaScript syntax valid; six focused core tests pass.
- Dashboard: TypeScript and ESLint pass; Next.js 16 production build completes with `/`, `/dashboard`, `/_not-found`, and `/icon.png` statically generated.
- Backend: repository verifier passes with 34 migrations and 6 Edge Functions; SQL diff checks pass.
- Supabase after deployment: Security Advisor 0 errors and 17 warnings; Performance Advisor's last completed review reported 0 errors and 0 warnings.
- Production image-host inventory: all 22 external product images use the retained `images.openfoodfacts.org` host.
- Every code-controlled security finding from the completed client and backend scan snapshots is remediated or safely disabled.

## Excluded from this web/app review

Texture and physical-material inspection were excluded because this is a web application, not a 3D, game, or physical product.
