import { useEffect, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { LeaderGate, LeaderLayout } from "@/components/leader";
import { useMe } from "@/components/me";
import { LoadingBlock, PageIntro } from "@/components/ui";
import { messageOf } from "@/lib/format";
import { leaderOverview } from "@/lib/group/people";
import { canSee } from "@/lib/group/access";

export const Route = createFileRoute("/ledelse/")({
  head: () => ({ meta: [{ title: "Ledelse · Your Group" }] }),
  component: OverviewPage,
});

function OverviewPage() {
  return (
    <LeaderGate>
      <Overview />
    </LeaderGate>
  );
}

function Overview() {
  const { me } = useMe();
  const [data, setData] = useState<Awaited<ReturnType<typeof leaderOverview>> | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancel = false;
    leaderOverview()
      .then((next) => {
        if (!cancel) setData(next);
      })
      .catch((err: unknown) => {
        if (!cancel) setError(messageOf(err));
      });
    return () => {
      cancel = true;
    };
  }, []);

  return (
    <LeaderLayout>
      <PageIntro title="Ledersiden" />
      {error ? <p className="text-sm font-semibold">{error}</p> : null}
      {!data && !error ? <LoadingBlock /> : null}
      {data ? (
        <div className="grid gap-3 sm:grid-cols-2">
          {canSee(me?.role, me?.access, "events") ? (
            <Stat to="/ledelse/arrangementer" label="Kommende arrangementer" value={data.upcoming} />
          ) : null}
          {canSee(me?.role, me?.access, "news") ? (
            <Stat to="/ledelse/nyheter" label="Kunngjøringer" value={data.announcements} />
          ) : null}
          {canSee(me?.role, me?.access, "resources") ? (
            <Stat to="/ledelse/ressurser" label="Ressurser" value={data.resources} />
          ) : null}
          {canSee(me?.role, me?.access, "chat") ? (
            <Stat to="/chat" label="Meldinger i chatten" value={data.messages} />
          ) : null}
          {canSee(me?.role, me?.access, "people") ? (
            <Stat to="/ledelse/tilgang" label="Venter på godkjenning" value={data.pending} />
          ) : null}
        </div>
      ) : null}
    </LeaderLayout>
  );
}

function Stat({ to, label, value }: { to: string; label: string; value: number }) {
  return (
    <Link to={to} className="rounded-3xl border border-ink/10 bg-card p-5 shadow-card">
      <span className="block text-3xl font-extrabold tabular-nums text-primary">{value}</span>
      <span className="mt-1 block font-bold">{label}</span>
    </Link>
  );
}
