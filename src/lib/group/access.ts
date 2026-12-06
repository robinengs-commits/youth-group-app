export const PERMS = [
  { id: "events", label: "Arrangementer" },
  { id: "news", label: "Nyheter" },
  { id: "resources", label: "Ressurser" },
  { id: "front", label: "Forside" },
  { id: "chat", label: "Chat" },
  { id: "people", label: "Tilgang og roller" },
] as const;

export type Perm = (typeof PERMS)[number]["id"];
export type StaffRole = "leader" | "guide" | "helper" | "admin";
export type FeedLevel = "alle" | "helper" | "guide" | "leader" | "skjult";

export type RoleSetup = {
  id: StaffRole;
  name: string;
  see: Perm[];
};

const ALL: Perm[] = PERMS.map((item) => item.id);

const FIXED: Record<StaffRole, Perm[]> = {
  leader: ["events", "news", "resources", "chat"],
  guide: [],
  helper: [],
  admin: ALL,
};

export const DEFAULT_ACCESS: RoleSetup[] = [
  { id: "leader", name: "Leder", see: FIXED.leader },
  { id: "guide", name: "Ung leder", see: FIXED.guide },
  { id: "helper", name: "Medhjelper", see: FIXED.helper },
  { id: "admin", name: "Administrator", see: FIXED.admin },
];

export function normalizeAccess(input: unknown): RoleSetup[] {
  const list = Array.isArray(input) ? input : [];
  return DEFAULT_ACCESS.map((fallback) => {
    const found = list.find((row) => row && typeof row === "object" && (row as { id?: string }).id === fallback.id) as
      | { name?: unknown }
      | undefined;
    const name = typeof found?.name === "string" && found.name.trim() ? found.name.trim().slice(0, 40) : fallback.name;
    return { id: fallback.id, name, see: FIXED[fallback.id] };
  });
}

export function canSee(role: string | undefined, access: RoleSetup[] | undefined, perm: Perm) {
  if (!role || role === "pending") return false;
  if (role === "admin") return true;
  const row = access?.find((item) => item.id === role);
  return (row?.see ?? FIXED[role as StaffRole] ?? []).includes(perm);
}

export function canEnter(role: string | undefined, access: RoleSetup[] | undefined) {
  return (["events", "news", "resources", "front"] as Perm[]).some((perm) => canSee(role, access, perm));
}

export function roleName(role: string | undefined, access: RoleSetup[] | undefined) {
  if (role === "pending") return "Venter";
  if (role === "guest") return "Besøkende";
  return access?.find((row) => row.id === role)?.name ?? DEFAULT_ACCESS.find((row) => row.id === role)?.name ?? "Ukjent";
}

export function roleRank(role: string | undefined) {
  if (role === "admin" || role === "leader") return 3;
  if (role === "guide") return 2;
  if (role === "helper") return 1;
  return 0;
}

/** Audiences this role can see. Hidden posts are never included. */
export function visibleAudiences(role: string | undefined): FeedLevel[] {
  const rank = roleRank(role);
  const visible: FeedLevel[] = ["alle"];
  if (rank >= 1) visible.push("helper");
  if (rank >= 2) visible.push("guide");
  if (rank >= 3) visible.push("leader");
  return visible;
}

export function parseFeed(value: unknown): FeedLevel {
  if (value === "ledere" || value === "leader") return "leader";
  if (value === "helper" || value === "guide" || value === "skjult" || value === "alle") return value;
  return "alle";
}

export function seesFeed(role: string | undefined, level: string) {
  return visibleAudiences(role).includes(parseFeed(level));
}

export function feedChoices(access?: RoleSetup[]) {
  return [
    { id: "skjult" as const, label: "Upublisert" },
    { id: "alle" as const, label: "Offentlig" },
    { id: "helper" as const, label: `${roleName("helper", access)} og opp` },
    { id: "guide" as const, label: `${roleName("guide", access)} og opp` },
    { id: "leader" as const, label: `${roleName("leader", access)} og administrator` },
  ];
}
