import { useEffect, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { LeaderGate, LeaderLayout } from "@/components/leader";
import { useMe } from "@/components/me";
import { Alert, Button, Field, fieldClass, PageIntro } from "@/components/ui";
import { messageOf } from "@/lib/format";
import { type RoleSetup, type StaffRole } from "@/lib/group/access";
import { saveRoleSetup } from "@/lib/group/people";

export const Route = createFileRoute("/ledelse/roller")({
  head: () => ({ meta: [{ title: "Roller · Your Group" }] }),
  component: () => (
    <LeaderGate perm="people">
      <RolesPage />
    </LeaderGate>
  ),
});

const ABOUT: Record<StaffRole, string> = {
  admin: "Redigerer alt, også tilgang og roller.",
  leader: "Redigerer arrangementer, nyheter og ressurser. Har chat.",
  guide: "Ser innhold merket for denne rollen og lavere. Ingen redigering.",
  helper: "Ser offentlig innhold og innhold merket for denne rollen. Ingen redigering.",
};

function RolesPage() {
  const { me, reload } = useMe();
  const [roles, setRoles] = useState<RoleSetup[]>(me?.access ?? []);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (me?.access) setRoles(me.access);
  }, [me?.access]);

  function patchRole(id: RoleSetup["id"], name: string) {
    setRoles((list) => list.map((role) => (role.id === id ? { ...role, name } : role)));
  }

  async function save() {
    setBusy(true);
    setError(null);
    try {
      const saved = await saveRoleSetup({ data: roles });
      setRoles(saved);
      reload();
    } catch (err) {
      setError(messageOf(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <LeaderLayout>
      <PageIntro title="Roller">Tilgangen for hver rolle er fast. Her kan du bare endre navnet.</PageIntro>
      {error ? <Alert>{error}</Alert> : null}
      <div className="space-y-3">
        {roles.map((role) => (
          <div key={role.id} className="rounded-3xl border border-ink/10 bg-card p-4">
            <Field label="Navn">
              <input className={fieldClass} value={role.name} onChange={(e) => patchRole(role.id, e.target.value)} />
            </Field>
            <p className="mt-3 text-sm text-muted">{ABOUT[role.id]}</p>
          </div>
        ))}
        <Button type="button" disabled={busy} onClick={() => void save()}>
          {busy ? "Lagrer…" : "Lagre roller"}
        </Button>
      </div>
    </LeaderLayout>
  );
}
