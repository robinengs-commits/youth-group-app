import { useState, type FormEvent } from "react";
import { createFileRoute, Navigate } from "@tanstack/react-router";
import { RedirectToSignIn } from "@/lib/auth/gates";
import { useCurrentUserState } from "@/lib/auth/use-current-user";
import { Alert, Button, Field, fieldClass, PageIntro } from "@/components/ui";
import { claimFirstAdmin, setupAvailability } from "@/lib/group/setup-claim";

export const Route = createFileRoute("/oppsett")({
  head: () => ({ meta: [{ title: "Førstegangsoppsett · Your Group" }] }),
  loader: () => setupAvailability(),
  component: SetupPage,
});

function SetupPage() {
  const status = Route.useLoaderData();
  const { user, isPending } = useCurrentUserState();
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (isPending) {
    return <div className="mx-auto max-w-md px-4 py-16 text-muted">Laster…</div>;
  }
  if (!user) return <RedirectToSignIn />;
  if (!status.open) return <Navigate to="/ledelse" />;

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const result = await claimFirstAdmin({ data: { code } });
      if (result.ok) {
        window.location.href = "/ledelse";
        return;
      }
      if (result.reason === "locked" || result.reason === "limited") {
        setError("For mange forsøk. Prøv igjen senere.");
        setBusy(false);
        return;
      }
      if (result.reason === "wrong") {
        setError("Feil kode.");
        setBusy(false);
        return;
      }
      window.location.href = "/ledelse";
    } catch {
      setError("Feil kode.");
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto w-full max-w-md px-4 py-8 md:py-12">
      <PageIntro title="Førstegangsoppsett">
        Dette er bare for den første administratoren. Du trenger oppsettskoden som ble valgt da nettstedet ble installert.
      </PageIntro>
      <form onSubmit={onSubmit} className="space-y-3">
        <Field label="Oppsettskode">
          <input
            className={fieldClass}
            type="password"
            value={code}
            onChange={(e) => setCode(e.target.value)}
            required
            autoComplete="off"
          />
        </Field>
        {error ? <Alert>{error}</Alert> : null}
        <Button type="submit" className="w-full" disabled={busy}>
          {busy ? "Vent…" : "Fullfør oppsett"}
        </Button>
      </form>
    </div>
  );
}
