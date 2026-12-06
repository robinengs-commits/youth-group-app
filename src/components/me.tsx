import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { useCurrentUserState } from "@/lib/auth/use-current-user";
import { getMe } from "@/lib/group/session";
import type { Me } from "@/lib/group/types";

export const PREVIEW_LEVELS = ["guest", "pending", "leader", "guide", "helper", "admin"] as const;
export type PreviewLevel = (typeof PREVIEW_LEVELS)[number];

const STORAGE_KEY = "group-view";

type MeState = {
  /** Role the rest of the app should render. Null for a visitor, including an owner previewing as one. */
  me: Me | null;
  ready: boolean;
  reload: () => void;
  /** Real profile. Stays admin while the owner is only previewing another level. */
  account: Me | null;
  preview: PreviewLevel | null;
  setPreview: (level: PreviewLevel) => void;
};

const Ctx = createContext<MeState>({
  me: null,
  ready: false,
  reload: () => {},
  account: null,
  preview: null,
  setPreview: () => {},
});

function applyPreview(account: Me, preview: PreviewLevel | null): Me | null {
  if (account.role !== "admin") return account;
  const level = preview ?? "admin";
  if (level === "guest") return null;
  return { ...account, role: level };
}

export function MeProvider({ children }: { children: ReactNode }) {
  const { user, isPending } = useCurrentUserState();
  const userId = user?.id ?? null;
  const [account, setAccount] = useState<Me | null>(null);
  const [ready, setReady] = useState(false);
  const [preview, setPreviewState] = useState<PreviewLevel | null>(null);
  const [tick, setTick] = useState(0);
  const reload = useCallback(() => setTick((n) => n + 1), []);

  const setPreview = useCallback((level: PreviewLevel) => {
    setPreviewState(level === "admin" ? null : level);
  }, []);

  useEffect(() => {
    try {
      sessionStorage.removeItem(STORAGE_KEY);
    } catch {
      /* ignore */
    }
  }, []);

  useEffect(() => {
    if (isPending) return;
    if (!userId) {
      setAccount(null);
      setReady(true);
      return;
    }
    let cancel = false;
    setReady(false);
    getMe()
      .then((next) => {
        if (!cancel) setAccount(next);
      })
      .catch(() => {
        if (!cancel) setAccount(null);
      })
      .finally(() => {
        if (!cancel) setReady(true);
      });
    return () => {
      cancel = true;
    };
  }, [isPending, userId, tick]);

  const me = account ? applyPreview(account, preview) : null;
  const value = useMemo<MeState>(
    () => ({
      me,
      ready: !isPending && ready,
      reload,
      account: ready ? account : null,
      preview,
      setPreview,
    }),
    [me, isPending, ready, reload, account, preview, setPreview],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useMe() {
  return useContext(Ctx);
}
