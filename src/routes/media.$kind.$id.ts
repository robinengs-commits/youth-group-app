import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/media/$kind/$id")({
  server: {
    handlers: {
      GET: async ({ params }) => {
        const { serveMedia } = await import("@/lib/group/media.server");
        return serveMedia(params.kind, params.id);
      },
    },
  },
});
