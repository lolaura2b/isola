import { createFileRoute } from "@tanstack/react-router";
import { getSql } from "@/lib/db";
import { handleSessionsRequest } from "@/lib/sessions.server";

const handle = ({ request }: { request: Request }) => handleSessionsRequest(request, getSql);

export const Route = createFileRoute("/api/sessions")({
  server: { handlers: { GET: handle, POST: handle } },
});
