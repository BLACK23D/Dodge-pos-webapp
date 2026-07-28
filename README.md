# Dodge POS web app

Installable mobile-first point-of-sale PWA for Vercel. It connects directly to
the separately deployed Supabase backend for authentication, inventory,
checkout, storage, and Edge Functions.

## Deploy to Vercel

1. Import `BLACK23D/Dodge-pos-webapp`.
2. Leave Framework Preset as **Other**.
3. Leave Build Command empty.
4. Leave Output Directory empty.
5. Deploy.

`vercel.json` supplies production security and cache headers. Before processing
real transactions, add the final Vercel URL to Supabase Auth redirect settings
and complete the staging checks documented in the backend repository.

The Supabase publishable key in `config.js` is a client identifier. Never place
a service-role key, payment credential, signing key, or provider secret in this
repository.
