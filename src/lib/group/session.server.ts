import { getSql } from "@/lib/db";
import { canSee, normalizeAccess, type Perm } from "@/lib/group/access";
import { promoteFirstAccount } from "@/lib/group/authz.server";
import type { Me } from "@/lib/group/types";
import { isRole } from "@/lib/group/validation";

export async function actor(userId: string): Promise<Me> {
  const db = await getSql();
  const users = await db<{ id: string; name: string; email: string; image: string | null }>`
    select id, name, email, image from "user" where id = ${userId}
  `;
  const user = users[0];
  if (!user) throw new Error("Fant ikke brukeren");
  const rows = await db<{ role: string }>`
    select role from profiles where user_id = ${user.id}
  `;
  let role = rows[0]?.role;
  if (role === "pending") {
    await promoteFirstAccount(db);
    const again = await db<{ role: string }>`select role from profiles where user_id = ${user.id}`;
    role = again[0]?.role;
  }
  if (!role || !isRole(role)) throw new Error("Fant ikke profilen");
  const access = await readAccess(db);
  return {
    userId: user.id,
    name: user.name,
    email: user.email,
    image: user.image,
    role,
    access,
  };
}

async function readAccess(db: Awaited<ReturnType<typeof getSql>>) {
  const rows = await db<{ value: string }>`select value from settings where key = 'roles'`;
  if (!rows[0]) return normalizeAccess(null);
  try {
    return normalizeAccess(JSON.parse(rows[0].value));
  } catch {
    return normalizeAccess(null);
  }
}

export async function requireLeader(userId: string, perm?: Perm) {
  const me = await actor(userId);
  if (me.role === "admin") return me;
  if (me.role !== "leader" && me.role !== "guide" && me.role !== "helper") {
    throw new Error("Kun ledere har tilgang til dette.");
  }
  if (perm && !canSee(me.role, me.access, perm)) throw new Error("Du har ikke tilgang til dette.");
  return me;
}

export async function requireAdmin(userId: string) {
  const me = await actor(userId);
  if (me.role !== "admin") throw new Error("Kun administrator kan gjøre dette.");
  return me;
}

export async function viewerRole(context: { bearerToken?: string }) {
  const { getSessionUser } = await import("@/lib/auth/verify.server");
  const user = await getSessionUser(context.bearerToken);
  if (!user) return undefined;
  const me = await actor(user.id);
  return me.role;
}
