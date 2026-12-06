import { useEffect, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { LeaderGate, LeaderLayout } from "@/components/leader";
import { useMe } from "@/components/me";
import { Alert, Button, Empty, PageIntro } from "@/components/ui";
import { messageOf } from "@/lib/format";
import { roleName } from "@/lib/group/access";
import { listPeople, setRole } from "@/lib/group/people";
import type { Person, Role } from "@/lib/group/types";

export const Route = createFileRoute("/ledelse/tilgang")({
  head: () => ({ meta: [{ title: "Tilgang · Your Group" }] }),
  component: () => (
    <LeaderGate perm="people">
      <AccessPage />
    </LeaderGate>
  ),
});

function AccessPage() {
  const { me, reload: reloadMe } = useMe();
  const [people, setPeople] = useState<Person[]>([]);
  const [error, setError] = useState<string | null>(null);

  async function reload() {
    setPeople(await listPeople());
  }

  useEffect(() => {
    reload().catch((err: unknown) => setError(messageOf(err)));
  }, []);

  async function change(userId: string, role: Role) {
    setError(null);
    try {
      await setRole({ data: { userId, role } });
      await reload();
      if (userId === me?.userId) reloadMe();
    } catch (err) {
      setError(messageOf(err));
    }
  }

  const pending = people.filter((person) => person.role === "pending");
  const assignable: Role[] = ["leader", "guide", "helper", "admin", "pending"];

  return (
    <LeaderLayout>
      <PageIntro title="Tilgang" />
      {error ? <Alert>{error}</Alert> : null}
      {pending.length > 0 ? (
        <p className="mb-4 rounded-2xl bg-primary/10 px-4 py-3 text-sm font-bold text-ink">
          {pending.length} {pending.length === 1 ? "person venter" : "personer venter"} på godkjenning.
        </p>
      ) : null}
      <ul className="space-y-3">
        {people.map((person) => (
          <li key={person.userId} className="rounded-3xl border border-ink/10 bg-card p-4">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <h2 className="font-extrabold">{person.name}</h2>
                <p className="text-sm text-muted">{person.email}</p>
              </div>
              <span className="rounded-full bg-paper px-3 py-1 text-xs font-bold uppercase tracking-wide">
                {roleName(person.role, me?.access)}
              </span>
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              {assignable
                .filter((role) => role !== person.role)
                .map((role) => (
                  <Button key={role} type="button" variant={role === "pending" ? "quiet" : "primary"} onClick={() => change(person.userId, role)}>
                    {role === "pending" ? "Fjern tilgang" : roleName(role, me?.access)}
                  </Button>
                ))}
            </div>
          </li>
        ))}
      </ul>
      {people.length === 0 ? (
        <div className="mt-4">
          <Empty title="Ingen kontoer ennå" />
        </div>
      ) : null}
    </LeaderLayout>
  );
}
