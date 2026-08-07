# Dodge POS shadcn dashboard

Role-aware Next.js dashboard for platform administrators and active shop accounts.

## Architecture

- Next.js App Router and the official shadcn `dashboard-01` shell.
- Browser authentication through the existing Supabase Auth project.
- Existing `posinv_get_session_context` decides platform-admin versus shop mode.
- Platform administrators read the bounded `posinv_admin_list_shops` RPC.
- Shop dashboards read tenant-scoped orders and `posinv_owner_daily_report`.
- Supabase RLS remains authoritative. No service-role key belongs in this app.
- Local development shows labelled preview data when public Supabase variables are absent. Production fails closed with a configuration message.

## Modern POS workspaces

The shadcn application contains the operational web POS as well as analytics:

- stock-aware sale and purchase carts with discounts and Kenya tax modes;
- cash, M-PESA receipt, and split tender validation;
- idempotent checkout and an IndexedDB cash-sale queue for temporary outages;
- inventory visibility and manager-controlled product creation;
- paginated orders with protected refund and void workflows;
- owner operations, shop settings, and platform shop/subscription administration.

Daraja STK Push and eTIMS submission remain credential-gated external integrations. Configure and accept them separately before enabling provider-side actions.

## Vercel

Create a separate Vercel project or change the existing web dashboard project to use `dashboard` as its root directory. Add:

```text
NEXT_PUBLIC_SUPABASE_URL
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
```

Use only the public publishable/anon key. Never add a Supabase service-role credential to Vercel frontend variables.

## Quality gates

```powershell
npm run format
npm run typecheck
npm run lint
npm run build
npm audit --audit-level=high
```

The legacy static POS remains at the parent repository root until dashboard deployment, authentication and owner/admin acceptance checks pass.
