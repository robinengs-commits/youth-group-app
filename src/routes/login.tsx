import { useState, type FormEvent } from "react";
import { createFileRoute, Navigate } from "@tanstack/react-router";
import { authClient, authEnabled, GROK_PROVIDERS, setBearerToken, signIn } from "@/lib/auth/client";
import { useCurrentUserState } from "@/lib/auth/use-current-user";
import { Alert, Button, Field, fieldClass, PageIntro } from "@/components/ui";

export const Route = createFileRoute("/login")({
  head: () => ({ meta: [{ title: "Logg inn · Your Group" }] }),
  component: LoginPage,
});

function rememberBearer(response: Response) {
  const token = response.headers.get("set-auth-token");
  if (token) setBearerToken(token);
}

function humanAuth(message: string) {
  if (/invalid email or password/i.test(message)) return "Feil e-post eller passord.";
  if (/already exists|already registered/i.test(message)) return "Det finnes allerede en konto med den e-posten.";
  if (/password/i.test(message)) return "Passordet må være minst 8 tegn.";
  if (/invalid origin/i.test(message)) return "Innloggingen ble avvist. Prøv igjen fra denne siden.";
  return message;
}

function LoginPage() {
  const { user, isPending } = useCurrentUserState();
  const [mode, setMode] = useState<"in" | "up">("in");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (isPending) {
    return <div className="mx-auto max-w-md px-4 py-16 text-muted">Laster…</div>;
  }
  if (user) return <Navigate to="/ledelse" />;

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const fetchOptions = { onSuccess(ctx: { response: Response }) { rememberBearer(ctx.response); } };
      if (mode === "up") {
        const result = await authClient.signUp.email({
          name: name.trim(),
          email: email.trim(),
          password,
          fetchOptions,
        });
        if (result.error) throw new Error(result.error.message ?? "Kunne ikke opprette konto");
      } else {
        const result = await authClient.signIn.email({
          email: email.trim(),
          password,
          fetchOptions,
        });
        if (result.error) throw new Error(result.error.message ?? "Kunne ikke logge inn");
      }
      window.location.href = "/ledelse";
    } catch (err) {
      setError(humanAuth(err instanceof Error ? err.message : "Kunne ikke logge inn"));
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto grid w-full max-w-5xl gap-0 px-4 py-6 md:py-10 lg:grid-cols-2">
      <div className="overflow-hidden rounded-t-3xl bg-ink lg:rounded-l-3xl lg:rounded-tr-none">
        <img src="/photos/hero.svg" alt="Your Group" className="h-56 w-full object-cover lg:h-full" />
      </div>
      <div className="rounded-b-3xl border border-ink/10 bg-card p-6 shadow-card lg:rounded-r-3xl lg:rounded-bl-none lg:border-l-0">
        <PageIntro title="Logg inn" />
        {!authEnabled ? <Alert>Innlogging er ikke slått på.</Alert> : null}
        <div className="space-y-2">
          {GROK_PROVIDERS.map((provider) => (
            <Button
              key={provider.providerId}
              type="button"
              variant="quiet"
              className="w-full"
              onClick={() => {
                void signIn(provider.providerId, { callbackURL: "/ledelse" }).catch((err: unknown) => {
                  setError(err instanceof Error ? err.message : "Kunne ikke logge inn");
                });
              }}
            >
              Fortsett med {provider.label}
            </Button>
          ))}
        </div>
        <p className="my-4 text-center text-sm font-bold text-muted">eller e-post</p>
        <div className="mb-4 grid grid-cols-2 gap-2">
          <button
            type="button"
            className={`min-h-11 rounded-full text-sm font-bold ${mode === "in" ? "bg-ink text-on-ink" : "bg-paper text-ink"}`}
            onClick={() => setMode("in")}
          >
            Logg inn
          </button>
          <button
            type="button"
            className={`min-h-11 rounded-full text-sm font-bold ${mode === "up" ? "bg-ink text-on-ink" : "bg-paper text-ink"}`}
            onClick={() => setMode("up")}
          >
            Ny konto
          </button>
        </div>
        <form onSubmit={onSubmit} className="space-y-3">
          {mode === "up" ? (
            <Field label="Navn">
              <input className={fieldClass} value={name} onChange={(e) => setName(e.target.value)} required autoComplete="name" />
            </Field>
          ) : null}
          <Field label="E-post">
            <input
              className={fieldClass}
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              autoComplete="email"
            />
          </Field>
          <Field label="Passord">
            <input
              className={fieldClass}
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              minLength={8}
              autoComplete={mode === "up" ? "new-password" : "current-password"}
            />
          </Field>
          {error ? <Alert>{error}</Alert> : null}
          <Button type="submit" className="w-full" disabled={busy || !authEnabled}>
            {busy ? "Vent…" : mode === "up" ? "Opprett konto" : "Logg inn"}
          </Button>
        </form>
      </div>
    </div>
  );
}
