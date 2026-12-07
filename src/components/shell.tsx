import { useEffect, useState } from "react";
import { Link, Outlet, useRouterState } from "@tanstack/react-router";
import { CalendarDays, Home, Megaphone, MessageCircle, Shield } from "lucide-react";
import { SignedIn, SignedOut, UserButton } from "@/lib/auth/gates";
import { useCurrentUserState } from "@/lib/auth/use-current-user";
import { useMe } from "@/components/me";
import { ViewSwitch } from "@/components/view-switch";
import { NotifyButton } from "@/components/notify-button";
import { canEnter, canSee } from "@/lib/group/access";

type Item = { to: string; label: string; icon: typeof Home; exact: boolean };

const LEDELSE_KEY = "group-ledelse-tab";
const LEDELSE_TABS = [
  "/ledelse",
  "/ledelse/arrangementer",
  "/ledelse/nyheter",
  "/ledelse/ressurser",
  "/ledelse/forside",
  "/ledelse/tilgang",
  "/ledelse/roller",
];

function ledelseTab(path: string) {
  if (path === "/ledelse" || path === "/ledelse/") return "/ledelse";
  return LEDELSE_TABS.find((tab) => tab !== "/ledelse" && (path === tab || path.startsWith(`${tab}/`))) ?? null;
}

export function Shell() {
  const { isPending, user } = useCurrentUserState();
  const { me, account, ready } = useMe();
  const path = useRouterState({ select: (s) => s.location.pathname });
  const [ledelseTo, setLedelseTo] = useState("/ledelse");

  useEffect(() => {
    const current = ledelseTab(path);
    if (current) {
      setLedelseTo(current);
      try {
        sessionStorage.setItem(LEDELSE_KEY, current);
      } catch {
        /* ignore */
      }
      return;
    }
    try {
      const stored = sessionStorage.getItem(LEDELSE_KEY);
      if (stored && LEDELSE_TABS.includes(stored)) setLedelseTo(stored);
    } catch {
      /* ignore */
    }
  }, [path]);
  const items: Item[] = [
    { to: "/", label: "Hjem", icon: Home, exact: true },
    { to: "/nyheter", label: "Nyheter", icon: Megaphone, exact: false },
    { to: "/kalender", label: "Kalender", icon: CalendarDays, exact: false },
  ];
  const currentLedelse = ledelseTab(path);
  if (me?.role === "pending") {
    items.push({
      to: "/ledelse",
      label: "Tilgang",
      icon: Shield,
      exact: false,
    });
  } else if (me && canEnter(me.role, me.access)) {
    items.push({
      to: currentLedelse ?? ledelseTo,
      label: "Ledelse",
      icon: Shield,
      exact: false,
    });
  }
  if (me && canSee(me.role, me.access, "chat")) {
    items.push({ to: "/chat", label: "Chat", icon: MessageCircle, exact: false });
  }
  const cols =
    items.length >= 5 ? "grid-cols-5" : items.length === 4 ? "grid-cols-4" : "grid-cols-3";

  return (
    <div className="flex h-dvh flex-col bg-paper text-ink">
      <header className="relative z-20 border-b border-ink/10 bg-card">
        <div className="mx-auto flex w-full max-w-6xl items-center justify-between gap-3 px-4 py-3">
          <div className="flex min-w-0 items-center gap-3">
            <span
              aria-hidden="true"
              className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-primary text-lg font-extrabold text-on-primary"
            >
              Y
            </span>
            <Link to="/" className="min-w-0">
              <span className="block text-lg font-extrabold leading-none tracking-tight">Åkerblink</span>
              <span className="font-script text-lg leading-none text-primary">Et sted å høre til</span>
            </Link>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <NotifyButton />
            {isPending || (user && !ready) ? (
              <div className="h-11 w-24 animate-pulse rounded-full bg-ink/10" />
            ) : account?.role === "admin" ? (
              <ViewSwitch />
            ) : (
              <>
                <SignedOut>
                  <Link
                    to="/login"
                    className="inline-flex min-h-11 items-center rounded-full bg-primary px-4 text-sm font-bold text-on-primary"
                  >
                    Logg inn
                  </Link>
                </SignedOut>
                <SignedIn>
                  <div className="[&_span]:inline-block [&_span]:max-w-28 [&_span]:truncate">
                    <UserButton />
                  </div>
                </SignedIn>
              </>
            )}
          </div>
        </div>
        <nav className="mx-auto hidden w-full max-w-6xl gap-1 px-4 pb-3 md:flex" aria-label="Hovedmeny">
          {items.map((item) => (
            <NavLink key={item.to} item={item} path={path} />
          ))}
        </nav>
      </header>
      <main className={`min-h-0 flex-1 overflow-y-auto ${path === "/" ? "[container-type:size]" : ""}`}>
        <Outlet />
      </main>
      <nav className="border-t border-ink/10 bg-card md:hidden" aria-label="Hovedmeny">
        <ul className={`grid ${cols}`}>
          {items.map((item) => {
            const active = item.exact ? path === item.to : path === item.to || path.startsWith(`${item.to}/`);
            const Icon = item.icon;
            return (
              <li key={item.to}>
                <Link
                  to={item.to}
                  aria-current={active ? "page" : undefined}
                  className={`flex min-h-14 flex-col items-center justify-center gap-0.5 text-xs font-bold ${active ? "text-primary" : "text-muted"}`}
                >
                  <Icon className="size-5" aria-hidden="true" />
                  {item.label}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    </div>
  );
}

function NavLink({ item, path }: { item: Item; path: string }) {
  const active = item.exact ? path === item.to : path === item.to || path.startsWith(`${item.to}/`);
  return (
    <Link
      to={item.to}
      aria-current={active ? "page" : undefined}
      className={`inline-flex min-h-11 items-center rounded-full px-4 text-sm font-bold ${active ? "bg-primary text-on-primary" : "text-ink hover:bg-paper"}`}
    >
      {item.label}
    </Link>
  );
}

