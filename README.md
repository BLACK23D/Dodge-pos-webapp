# Dodge POS web app

## Modern web dashboard

The production-oriented shadcn/Next.js dashboard is in [`dashboard/`](dashboard/README.md). It provides separate platform-admin and shop-owner views, accessible sales/payment graphs, subscription state, action alerts, and recent activity while reusing the existing Supabase Auth and tenant RLS boundaries.

Keep the legacy static POS deployed until the dashboard Vercel preview has been tested with real admin and shop accounts. Configure the Vercel project root as `dashboard` only when that acceptance check is complete.

Installable mobile-first point-of-sale PWA for Vercel. It connects directly to
the separately deployed Supabase backend for authentication, inventory,
checkout, storage, and Edge Functions.

The same application has role-aware entry points:

- Platform administrators provision shops and manage weekly, monthly, or
  annual access.
- Active shop owners and staff enter their isolated POS and inventory.
- Expired or suspended shops see a renewal screen while their data remains
  stored.

Shop owners receive one-time password-setup invitations. The platform does not
generate or expose customer passwords. Invitation links force the owner to
choose a password before entering the shop. Afterward, the same email and
password work from the normal sign-in screen; **Forgot password?** provides
recovery if the password is lost.

## Deploy to Vercel

1. Import `BLACK23D/Dodge-pos-webapp`.
2. Leave Framework Preset as **Other**.
3. Leave Build Command empty.
4. Leave Output Directory empty.
5. Deploy.

`vercel.json` supplies production security and cache headers. Before processing
real transactions, add the final Vercel URL to Supabase Auth redirect settings
and complete migration `17_saas_tenancy_subscriptions.sql`, deploy
`admin-provision-shop`, set its `POS_APP_URL`, and complete the staging checks
documented in the backend repository.

Run `node verify.mjs` before release. GitHub Actions enforces the same
repository, security-header, asset, syntax, and size checks on every pull
request and push to `main`.

The application deliberately ships with M-PESA, eTIMS, and automatic WhatsApp
disabled. Enable a provider only after its credentials, sandbox acceptance
evidence, reconciliation path, and operational owner exist. Before a real
go-live, set `RELEASE_VERSION`, `SUPPORT_URL`, `PRIVACY_URL`, and `TERMS_URL` in
`config.js`, then run `node release-check.mjs`. This second command is the
business release gate and is expected to fail while those fields are blank.

The browser code is split into `index.html`, `app.css`, and `app.js` so the
production Content Security Policy can reject inline scripts, inline styles,
and event handlers.

## Redis catalog cache

The optional Redis cache is server-side only. Deploy backend migration 26 and
the `catalog-read` Supabase Edge Function, set its
`UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` secrets, verify cache
HIT/MISS/STALE/BYPASS behavior in staging, and only then set
`ENABLE_CATALOG_CACHE: true` in `config.js`. Run the production gate with
`CATALOG_CACHE_DEPLOYMENT_VERIFIED=true`; set `REQUIRE_CATALOG_CACHE=true` when
the release must refuse a cache-disabled configuration.

Migration 27 moves catalog search, filtering, inventory joins, and low-stock
alerts to tenant-scoped keyset-paginated reads. The browser requests at most 80
catalog products at a time and limits image-signing concurrency, so large shops
do not download or render the entire catalog. A rolling-deployment fallback
keeps the previous bounded direct reads working until migration 27 is present.
Platform shop accounts use server-side 50-row paging.

The cache contains only tenant-scoped product metadata for 30 seconds, with a
five-minute stale recovery copy. Customer/vendor names, inventory,
subscriptions, settings, payments, shifts, orders, and checkout are never
cached. If Redis or the Edge Function fails, the client falls back to direct
RLS-protected Supabase reads.

The Supabase publishable key in `config.js` is a client identifier. Never place
a service-role key, payment credential, signing key, or provider secret in this
repository.

GitHub Actions are pinned to immutable commit SHAs. For upgrades, resolve the
official major tag with `git ls-remote`, review the release and changelog, keep
the major-version comment beside the replacement SHA, and require the complete
CI workflow to pass before merging.
