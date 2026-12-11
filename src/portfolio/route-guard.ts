import "server-only";
import { notFound } from "next/navigation";
import { siteConfig } from "@/config/site";
import { currentLanguage } from "@/i18n/server";
import { hasRoute } from "@/i18n/site";
import routeDefinitions from "./routes.json";

/**
 * Each hand-authored route declares its identity; policy decides publication.
 * Hand-authored pages are written in the default language, so they exist only
 * there. Await it as the page's first statement.
 */
export async function requirePublishedRoute(path: string) {
  const route = routeDefinitions.find((item) => item.path === path);
  if (!route || (route.demoOnly && !siteConfig.features.demoRoutes)) notFound();
  await requireLanguageRoute(path);
}

/** Ends the page as not found when the current language does not publish it. */
export async function requireLanguageRoute(path: string) {
  if (!hasRoute(await currentLanguage(), path)) notFound();
}
