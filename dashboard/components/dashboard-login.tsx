"use client"

import * as React from "react"
import Image from "next/image"
import { ArrowRightIcon, LockKeyholeIcon } from "lucide-react"

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import {
  Field,
  FieldError,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field"
import { Input } from "@/components/ui/input"

export function DashboardLogin({
  onSignIn,
  error,
  pending,
}: {
  onSignIn: (email: string, password: string) => Promise<void>
  error: string | null
  pending: boolean
}) {
  const [email, setEmail] = React.useState("")
  const [password, setPassword] = React.useState("")

  return (
    <main className="relative grid min-h-svh place-items-center overflow-hidden bg-background p-4">
      <div className="pointer-events-none absolute -top-32 right-[-10%] size-[32rem] rounded-full bg-primary/15 blur-3xl" />
      <div className="grid w-full max-w-5xl items-center gap-12 lg:grid-cols-[1.1fr_.9fr]">
        <section className="hidden lg:block">
          <p className="mb-5 text-xs font-semibold tracking-[0.2em] text-primary uppercase">
            Dodge POS control room
          </p>
          <h1 className="max-w-2xl text-6xl font-semibold tracking-[-0.06em]">
            Know the counter. Control the business.
          </h1>
          <p className="mt-6 max-w-xl text-lg text-muted-foreground">
            One protected dashboard for sales movement, stock pressure,
            payments, subscriptions and shop operations.
          </p>
        </section>
        <Card className="shadow-2xl shadow-black/50">
          <CardHeader>
            <Image
              src="/dodge-pos-icon.png"
              width={52}
              height={52}
              alt="Dodge POS"
              className="mb-3 size-13 rounded-2xl"
              priority
            />
            <CardTitle className="text-2xl">Sign in to Dodge POS</CardTitle>
            <CardDescription>
              Use the same credentials as your POS account. Your role decides
              what you can see.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form
              onSubmit={(event) => {
                event.preventDefault()
                void onSignIn(email.trim(), password)
              }}
            >
              <FieldGroup>
                {error ? (
                  <Alert variant="destructive">
                    <LockKeyholeIcon />
                    <AlertTitle>Sign-in failed</AlertTitle>
                    <AlertDescription>{error}</AlertDescription>
                  </Alert>
                ) : null}
                <Field data-invalid={Boolean(error)}>
                  <FieldLabel htmlFor="email">Email address</FieldLabel>
                  <Input
                    id="email"
                    type="email"
                    autoComplete="email"
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                    aria-invalid={Boolean(error)}
                    required
                  />
                </Field>
                <Field data-invalid={Boolean(error)}>
                  <FieldLabel htmlFor="password">Password</FieldLabel>
                  <Input
                    id="password"
                    type="password"
                    autoComplete="current-password"
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    aria-invalid={Boolean(error)}
                    required
                    minLength={8}
                  />
                  {error ? <FieldError>{error}</FieldError> : null}
                </Field>
                <Button type="submit" size="lg" disabled={pending}>
                  {pending ? "Signing in…" : "Open dashboard"}
                  <ArrowRightIcon data-icon="inline-end" />
                </Button>
              </FieldGroup>
            </form>
          </CardContent>
        </Card>
      </div>
    </main>
  )
}
