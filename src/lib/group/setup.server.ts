import { createServerFn } from "@tanstack/react-start";
import { getSql, type Sql } from "@/lib/db";
import { authMiddleware } from "@/lib/auth/middleware";
import { claimSetup, isSetupOpen, type SetupDb } from "@/lib/group/setup";

function asDb(sql: Sql): SetupDb {
  return {
    query(text, params) {
      return sql.query(text, params);
    },
  };
}

/** Whether the setup page should be offered. Does not reveal the code. */
export const setupAvailability = createServerFn({ method: "GET" }).handler(async () => {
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
    const sql = await getSql();
    return claimSetup(asDb(sql), context.userId, data.code);
  });
