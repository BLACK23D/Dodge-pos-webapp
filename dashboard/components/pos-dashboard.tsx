"use client"

import * as React from "react"
import type { Session } from "@supabase/supabase-js"
import {
  AlertTriangleIcon,
  LoaderCircleIcon,
  Settings2Icon,
} from "lucide-react"

import type { DashboardData, SessionContext } from "@/lib/dashboard-types"
import {
  createDashboardClient,
  createPreviewDashboard,
  isSupabaseConfigured,
  loadDashboardData,
} from "@/lib/supabase-dashboard"
import { AppSidebar } from "@/components/app-sidebar"
import type { DashboardView } from "@/components/app-sidebar"
import { AdminWorkspace } from "@/components/admin-workspace"
import { DashboardLogin } from "@/components/dashboard-login"
import { PosActivity } from "@/components/pos-activity"
import { PosCharts } from "@/components/pos-charts"
import { PosSummary } from "@/components/pos-summary"
import { PosWorkspace, type PosView } from "@/components/pos-workspace"
import { SiteHeader } from "@/components/site-header"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Skeleton } from "@/components/ui/skeleton"
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar"

type InactiveAccess = SessionContext | null

const humanError = (error: unknown) => {
  const message =
    error instanceof Error
      ? error.message
      : "The dashboard could not be loaded."
  if (/invalid login credentials/i.test(message))
    return "The email or password is incorrect."
  if (/email not confirmed/i.test(message))
    return "Confirm your email before signing in."
  if (/failed to fetch|network/i.test(message))
    return "The dashboard cannot reach Supabase. Check your connection and try again."
  return message.replace(/^Error:\s*/i, "")
}

function DashboardLoading() {
  return (
    <main className="min-h-svh bg-background p-4 md:p-8">
      <div className="mx-auto flex max-w-7xl flex-col gap-6">
        <div className="flex items-center gap-3">
          <Skeleton className="size-10 rounded-xl" />
          <div className="flex flex-col gap-2">
            <Skeleton className="h-5 w-44" />
            <Skeleton className="h-4 w-72" />
          </div>
        </div>
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          {Array.from({ length: 4 }, (_, index) => (
            <Skeleton key={index} className="h-36 rounded-xl" />
          ))}
        </div>
        <div className="grid gap-4 lg:grid-cols-[1.6fr_1fr]">
          <Skeleton className="h-96 rounded-xl" />
          <Skeleton className="h-96 rounded-xl" />
        </div>
      </div>
    </main>
  )
}

function ConfigurationRequired() {
  return (
    <main className="grid min-h-svh place-items-center bg-muted/30 p-4">
      <Card className="w-full max-w-xl">
        <CardHeader>
          <CardTitle>Dashboard connection required</CardTitle>
        </CardHeader>
        <CardContent>
          <Alert>
            <Settings2Icon />
            <AlertTitle>
              Public Supabase environment variables are missing
            </AlertTitle>
            <AlertDescription>
              Set `NEXT_PUBLIC_SUPABASE_URL` and
              `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` in Vercel. Never place the
              service-role key in this dashboard.
            </AlertDescription>
          </Alert>
        </CardContent>
      </Card>
    </main>
  )
}

function AccessGate({
  context,
  onSignOut,
}: {
  context: InactiveAccess
  onSignOut: () => void
}) {
  return (
    <main className="grid min-h-svh place-items-center bg-muted/30 p-4">
      <Card className="w-full max-w-xl">
        <CardHeader>
          <CardTitle>Shop access needs renewal</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-5">
          <Alert variant="destructive">
            <AlertTriangleIcon />
            <AlertTitle>Your subscription is inactive or expired</AlertTitle>
            <AlertDescription>
              {context?.shop_name || "This shop"} cannot load operational data
              until a platform administrator renews its access.
            </AlertDescription>
          </Alert>
          <div className="grid grid-cols-2 gap-3 rounded-lg border p-4 text-sm">
            <span className="text-muted-foreground">Plan</span>
            <span className="text-right font-medium">
              {context?.subscription_plan || "No active plan"}
            </span>
            <span className="text-muted-foreground">Access ended</span>
            <span className="text-right font-medium">
              {context?.subscription_ends_at
                ? new Date(context.subscription_ends_at).toLocaleDateString(
                    "en-KE",
                    { dateStyle: "medium" }
                  )
                : "Not available"}
            </span>
          </div>
          <Button variant="outline" onClick={onSignOut}>
            Sign out
          </Button>
        </CardContent>
      </Card>
    </main>
  )
}

function DashboardShell({
  data,
  preview,
  refreshing,
  onRefresh,
  onSignOut,
  client,
  session,
}: {
  data: DashboardData
  preview: boolean
  refreshing: boolean
  onRefresh: () => void
  onSignOut: () => void
  client: ReturnType<typeof createDashboardClient>
  session: Session | null
}) {
  const [activeView, setActiveView] = React.useState<DashboardView>("overview")
  const viewTitle =
    activeView === "overview"
      ? data.shopName
      : activeView.replace(/^./, (character) => character.toUpperCase())
  return (
    <SidebarProvider
      style={
        {
          "--sidebar-width": "calc(var(--spacing) * 72)",
          "--header-height": "calc(var(--spacing) * 14)",
        } as React.CSSProperties
      }
    >
      <AppSidebar
        variant="inset"
        data={data}
        activeView={activeView}
        onNavigate={setActiveView}
        onSignOut={onSignOut}
      />
      <SidebarInset>
        <SiteHeader
          title={viewTitle}
          preview={preview}
          refreshing={refreshing}
          onRefresh={onRefresh}
        />
        {activeView === "overview" ? (
          <main className="flex flex-1 flex-col">
            <div className="@container/main flex flex-1 flex-col gap-2">
              <section className="flex flex-col gap-5 py-4 md:gap-6 md:py-6">
                <div className="px-4 lg:px-6">
                  <p className="text-xs font-semibold tracking-[0.16em] text-primary uppercase">
                    {data.role}
                  </p>
                  <div className="mt-2 flex flex-col gap-2 md:flex-row md:items-end md:justify-between">
                    <div>
                      <h2 className="text-3xl font-semibold tracking-tight md:text-4xl">
                        {data.title}
                      </h2>
                      <p className="mt-2 max-w-2xl text-sm text-muted-foreground md:text-base">
                        {data.subtitle}
                      </p>
                    </div>
                    <p className="text-sm text-muted-foreground">
                      Updated{" "}
                      {new Date().toLocaleTimeString("en-KE", {
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </p>
                  </div>
                </div>
                <PosSummary data={data} />
                <PosCharts data={data} />
                <PosActivity data={data} />
                <div id="security" className="px-4 lg:px-6">
                  <Alert>
                    <LoaderCircleIcon />
                    <AlertTitle>Live data boundary</AlertTitle>
                    <AlertDescription>
                      {preview
                        ? "This local preview uses clearly labelled sample data."
                        : "Every dashboard request uses the current authenticated Supabase session; database RLS remains authoritative."}
                    </AlertDescription>
                  </Alert>
                </div>
              </section>
            </div>
          </main>
        ) : data.mode === "admin" && client ? (
          <main className="flex flex-1 flex-col">
            <AdminWorkspace client={client} />
          </main>
        ) : client && session ? (
          <main className="flex flex-1 flex-col">
            <PosWorkspace
              client={client}
              userId={session.user.id}
              role={data.role}
              view={activeView as PosView}
            />
          </main>
        ) : (
          <main className="p-4 lg:p-6">
            <Alert>
              <Settings2Icon />
              <AlertTitle>Connect Supabase to open this workspace</AlertTitle>
              <AlertDescription>
                The local dashboard preview protects operational actions from
                running without an authenticated shop session.
              </AlertDescription>
            </Alert>
          </main>
        )}
      </SidebarInset>
    </SidebarProvider>
  )
}

export function PosDashboard() {
  const client = React.useMemo(() => createDashboardClient(), [])
  const preview =
    process.env.NODE_ENV === "development" && !isSupabaseConfigured
  const [session, setSession] = React.useState<Session | null>(null)
  const [data, setData] = React.useState<DashboardData | null>(
    preview ? createPreviewDashboard() : null
  )
  const [loading, setLoading] = React.useState(!preview && isSupabaseConfigured)
  const [refreshing, setRefreshing] = React.useState(false)
  const [authError, setAuthError] = React.useState<string | null>(null)
  const [inactive, setInactive] = React.useState<InactiveAccess>(null)

  const refresh = React.useCallback(
    async (activeSession?: Session | null) => {
      const current = activeSession ?? session
      if (!client || !current) return
      setRefreshing(true)
      setAuthError(null)
      try {
        setData(await loadDashboardData(client, current.user))
        setInactive(null)
      } catch (error) {
        if (
          error instanceof Error &&
          error.message === "SUBSCRIPTION_INACTIVE"
        ) {
          setInactive(
            (error as Error & { context?: SessionContext }).context ?? null
          )
          setData(null)
        } else setAuthError(humanError(error))
      } finally {
        setRefreshing(false)
        setLoading(false)
      }
    },
    [client, session]
  )

  React.useEffect(() => {
    if (!client || preview) return
    let active = true
    void client.auth.getSession().then(({ data: result }) => {
      if (!active) return
      setSession(result.session)
      if (result.session) void refresh(result.session)
      else setLoading(false)
    })
    const { data: subscription } = client.auth.onAuthStateChange(
      (_event, nextSession) => {
        if (!active) return
        setSession(nextSession)
        if (!nextSession) {
          setData(null)
          setInactive(null)
        }
      }
    )
    return () => {
      active = false
      subscription.subscription.unsubscribe()
    }
  }, [client, preview, refresh])

  const signIn = async (email: string, password: string) => {
    if (!client) return
    setLoading(true)
    setAuthError(null)
    const { data: result, error } = await client.auth.signInWithPassword({
      email,
      password,
    })
    if (error || !result.session) {
      setLoading(false)
      setAuthError(humanError(error))
      return
    }
    setSession(result.session)
    await refresh(result.session)
  }

  const signOut = async () => {
    if (preview) return
    await client?.auth.signOut()
    setSession(null)
    setData(null)
    setInactive(null)
  }

  if (!isSupabaseConfigured && !preview) return <ConfigurationRequired />
  if (loading) return <DashboardLoading />
  if (inactive)
    return <AccessGate context={inactive} onSignOut={() => void signOut()} />
  if (!preview && !session)
    return (
      <DashboardLogin onSignIn={signIn} error={authError} pending={loading} />
    )
  if (!data)
    return (
      <DashboardLogin
        onSignIn={signIn}
        error={authError || "The dashboard data is unavailable."}
        pending={loading}
      />
    )
  return (
    <DashboardShell
      data={data}
      preview={preview}
      refreshing={refreshing}
      onRefresh={() =>
        preview ? setData(createPreviewDashboard()) : void refresh()
      }
      onSignOut={() => void signOut()}
      client={client}
      session={session}
    />
  )
}
