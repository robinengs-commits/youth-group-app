import { createServerFn } from "@tanstack/react-start";
import { authMiddleware } from "@/lib/auth/middleware";

type Queryable = {
  query<T = Record<string, unknown>>(text: string, params?: unknown[]): Promise<T[]>;
};

function asDb(sql: Queryable): Queryable {
  return {
    query(text, params) {
      return sql.query(text, params);
    },
  };
}

/** Whether the setup page should be offered. Does not reveal the code. */
export const setupAvailability = createServerFn({ method: "GET" }).handler(async () => {
  const { getSql } = await import("@/lib/db");
  const { isSetupOpen } = await import("@/lib/group/setup");
  const sql = await getSql();
  return { open: await isSetupOpen(asDb(sql)) };
});

/** Signed-in claim. Pending accounts are allowed; leaders-only gates are not. */
export const claimFirstAdmin = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: unknown) => {
    if (!input || typeof input !== "object" || Array.isArray(input)) return { code: "" };
    const code = (input as { code?: unknown }).code;
    if (typeof code !== "string") return { code: "" };
    return { code: code.trim().slice(0, 200) };
  })
  .handler(async ({ context, data }) => {
    const { getSql } = await import("@/lib/db");
    const { claimSetup } = await import("@/lib/group/setup");
    const sql = await getSql();
    return claimSetup(asDb(sql), context.userId, data.code);
  });
