import { createFileRoute } from "@tanstack/react-router";
import { getResortStatus, RESORT_STATUS_FORCE_MIN_AGE_MS } from "@/lib/lumiplan-status";

const handle = async ({ request }: { request: Request }) => {
  const fresh = new URL(request.url).searchParams.get("fresh") === "1";
  const status = await getResortStatus(
    fresh ? { force: true, forceMaxAgeMs: RESORT_STATUS_FORCE_MIN_AGE_MS } : {},
  );
  return new Response(JSON.stringify(status), {
    status: 200,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": fresh || status.stale ? "no-store" : "public, max-age=60",
    },
  });
};

export const Route = createFileRoute("/api/resort-status")({
  server: { handlers: { GET: handle } },
});
