import { useEffect, useState, type ReactNode } from "react";
import { Link, useRouterState } from "@tanstack/react-router";
import { RedirectToSignIn } from "@/lib/auth/gates";
import { useCurrentUserState } from "@/lib/auth/use-current-user";
import { useMe } from "@/components/me";
import { Button, LoadingBlock } from "@/components/ui";
import { canEnter, canSee, type Perm } from "@/lib/group/access";
import { setupAvailability } from "@/lib/group/setup.server";
import type { Me } from "@/lib/group/types";

const LINKS: { to: string; label: string; exact: boolean; perm: Perm }[] = [
  { to: "/ledelse", label: "Oversikt", exact: true, perm: "events" },
  { to: "/ledelse/arrangementer", label: "Arrangementer", exact: false, perm: "events" },
  { to: "/ledelse/nyheter", label: "Nyheter", exact: false, perm: "news" },
  { to: "/ledelse/ressurser", label: "Ressurser", exact: false, perm: "resources" },
  { to: "/ledelse/forside", label: "Forside", exact: false, perm: "front" },
];

export function LeaderLayout({ children }: { children: ReactNode }) {
  const path = useRouterState({ select: (s) => s.location.pathname });
  const { me } = useMe();
  const links = LINKS.filter((link) => link.to === "/ledelse" || canSee(me?.role, me?.access, link.perm));
  if (canSee(me?.role, me?.access, "people")) {
    links.push({ to: "/ledelse/tilgang", label: "Tilgang", exact: false, perm: "people" });
    links.push({ to: "/ledelse/roller", label: "Roller", exact: false, perm: "people" });
  }
  return (
    <div className="mx-auto grid w-full max-w-6xl gap-6 px-4 py-6 lg:grid-cols-[14rem_minmax(0,1fr)] lg:py-8">
      <nav className="flex gap-2 overflow-x-auto pb-1 lg:flex-col lg:overflow-visible" aria-label="Ledermeny">
        {links.map((link) => {
          const active = link.exact ? path === link.to : path === link.to || path.startsWith(`${link.to}/`);
          return (
            <Link
              key={link.to}
              to={link.to}
              aria-current={active ? "page" : undefined}
              className={`inline-flex min-h-11 shrink-0 items-center rounded-full px-4 text-sm font-bold lg:w-full ${active ? "bg-ink text-on-ink" : "bg-card text-ink"}`}
            >
              {link.label}
            </Link>
          );
        })}
      </nav>
      <div className="min-w-0">{children}</div>
    </div>
  );
}

export function LeaderGate({ children, perm }: { children: ReactNode; perm?: Perm }) {
  const { user, isPending } = useCurrentUserState();
  const { me, ready, preview, account } = useMe();
  if (isPending || !ready) return <div className="mx-auto max-w-3xl px-4 py-8"><LoadingBlock /></div>;
  if (preview === "guest" && account?.role === "admin") return <GuestPreview />;
  if (!user) return <RedirectToSignIn />;
  if (!me) {
    return (
      <div className="mx-auto max-w-xl px-4 py-10">
        <h1 className="text-2xl font-extrabold">Kunne ikke hente profilen</h1>
        <p className="mt-2 text-muted">Last siden på nytt. Hvis det fortsetter, logg ut og inn igjen.</p>
      </div>
    );
  }
  if (me.role === "pending") return <WaitScreen me={me} blocked={false} />;
  const allowed = perm ? canSee(me.role, me.access, perm) : canEnter(me.role, me.access);
  if (!allowed) return <WaitScreen me={me} blocked />;
  return <>{children}</>;
}

function GuestPreview() {
  const { setPreview } = useMe();
  return (
    <div className="mx-auto max-w-xl px-4 py-10">
      <p className="font-script text-3xl text-primary">ditt slagord her</p>
      <h1 className="mt-1 text-3xl font-extrabold">Besøkende kommer ikke inn hit</h1>
      <p className="mt-3 text-muted">
        Dette er forhåndsvisning. En besøkende blir bedt om å logge inn, men den ekte innloggingen er fortsatt din.
      </p>
      <Button type="button" className="mt-6" onClick={() => setPreview("admin")}>
        Tilbake som administrator
      </Button>
    </div>
  );
}

function WaitScreen({ me, blocked }: { me: Me; blocked: boolean }) {
  const [setupOpen, setSetupOpen] = useState(false);
  useEffect(() => {
    if (blocked) return;
    setupAvailability()
      .then((status) => setSetupOpen(status.open))
      .catch(() => setSetupOpen(false));
  }, [blocked]);
  return (
    <div className="mx-auto max-w-xl px-4 py-10">
      <p className="font-script text-3xl text-primary">ditt slagord her</p>
      <h1 className="mt-1 text-3xl font-extrabold">{blocked ? "Ikke for denne rollen" : "Venter på godkjenning"}</h1>
      <p className="mt-3 text-muted">
        {blocked
          ? "Rollen din har ikke tilgang til denne siden."
          : "Du er logget inn, men denne siden er bare for godkjente roller."}
      </p>
      <p className="mt-4 rounded-3xl bg-card p-4 text-sm">
        <span className="block font-bold text-ink">{me.name}</span>
        <span className="text-muted">{me.email}</span>
      </p>
      {!blocked && setupOpen ? (
        <p className="mt-4">
          <Link to="/oppsett" className="font-bold text-primary underline">
            Har du en oppsettskode? Fullfør førstegangsoppsettet.
          </Link>
        </p>
      ) : null}
    </div>
  );
}
