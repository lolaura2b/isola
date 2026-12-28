import { createFileRoute } from "@tanstack/react-router";
import { getResortStatus } from "@/lib/lumiplan-status";

const handle = async () => {
  const status = await getResortStatus();
  return new Response(JSON.stringify(status), {
    status: 200,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": status.stale ? "no-store" : "public, max-age=60",
    },
  });
};

export const Route = createFileRoute("/api/resort-status")({
  server: { handlers: { GET: handle } },
});
