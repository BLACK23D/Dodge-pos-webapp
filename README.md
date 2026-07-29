# Dodge POS web app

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
generate or expose customer passwords.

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

The Supabase publishable key in `config.js` is a client identifier. Never place
a service-role key, payment credential, signing key, or provider secret in this
repository.
