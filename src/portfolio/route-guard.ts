import "server-only";
import { notFound } from "next/navigation";
import routes from "./routes.json";

// Typed here because a project without hand-authored pages registers none.
const routeDefinitions: { path: string }[] = routes;

/** Each hand-authored route declares its identity; policy decides publication. */
export function requirePublishedRoute(path: string) {
  const route = routeDefinitions.find((item) => item.path === path);
  if (!route) notFound();
}
