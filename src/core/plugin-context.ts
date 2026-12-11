import "server-only";
import { portfolio, siteConfig } from "@/portfolio";
import { pluginCapabilities } from "@/portfolio/plugin-capabilities.generated";
import type { PluginContext, PluginLocation, PluginSite } from "./contracts";

const store = portfolio.store;

/** The site facts every plugin may read, built once from the profile. The
 * store block is the one source of a business's contacts, places and hours;
 * a personal site has its email address and no locations. */
export const pluginSite: PluginSite = {
  name: siteConfig.identity.name,
  origin: siteConfig.origin,
  locale: siteConfig.identity.locale,
  timeZone: siteConfig.location.timeZone,
  contact: {
    email: store?.contact?.email ?? siteConfig.contact?.email,
    phone: store?.contact?.phone,
    displayPhone: store?.contact?.displayPhone,
    whatsapp: store?.contact?.whatsapp,
  },
  locations: (store?.locations ?? []).map((location): PluginLocation => ({
    id: location.id,
    name: location.name,
    mapName: location.mapName,
    street: location.street || undefined,
    postalCode: location.postalCode,
    city: location.city,
    region: location.region,
    country: location.country,
    phone: location.phone,
    primary: location.primary,
    hours: location.hours,
    openingHours: location.openingHours,
  })),
};

/** The context the core hands a plugin slot or page; callers add what only
 * they know, such as the article or the menu pages. */
export function pluginContext(
  extra: Omit<PluginContext, "locale" | "site" | "capabilities"> = {},
): PluginContext {
  return {
    locale: siteConfig.identity.locale,
    site: pluginSite,
    capabilities: pluginCapabilities,
    ...extra,
  };
}
