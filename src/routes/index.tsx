import { createFileRoute } from "@tanstack/react-router";
import { SkiApp } from "@/components/ski-app";

export const Route = createFileRoute("/")({ component: Home });

function Home() {
  return <SkiApp />;
}
