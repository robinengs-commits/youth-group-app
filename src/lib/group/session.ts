import { createMiddleware, createServerFn } from "@tanstack/react-start";
import { authMiddleware } from "@/lib/auth/middleware";

export const optionalAuth = createMiddleware({ type: "function" }).client(async ({ next }) => {
  const { getBearerToken } = await import("@/lib/auth/client");
  return next({ sendContext: { bearerToken: getBearerToken() ?? undefined } });
});

export const getMe = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .handler(async ({ context }) => {
    const { actor } = await import("@/lib/group/session.server");
    return actor(context.userId);
  });
