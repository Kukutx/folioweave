import type { BadgeSettings } from "./settings.ts";

/* What the browser adds to the settings the server worked out. */

/** The template's own colours, as #rrggbb. */
export type SiteColors = { accent: string; text: string; surface: string };

/** The colours the template sets on the page (`--fw-…`), or null where they
 * cannot be read. */
export function siteColors(): SiteColors | null {
  const context = document.createElement("canvas").getContext("2d", {
    willReadFrequently: true,
  });
  if (!context) return null;
  const style = getComputedStyle(document.body);
  const read = (token: string, fallback: string) => {
    context.clearRect(0, 0, 1, 1);
    context.fillStyle = fallback;
    context.fillStyle = style.getPropertyValue(token).trim() || fallback;
    context.fillRect(0, 0, 1, 1);
    const [r, g, b] = context.getImageData(0, 0, 1, 1).data;
    return `#${((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1)}`;
  };
  return {
    surface: read("--fw-page-shade", read("--fw-surface", "#ffffff")),
    text: read("--fw-text", "#15161a"),
    accent: read("--fw-accent", "#6d6d6d"),
  };
}

/** The settings in the site's colours, where they follow them. */
export function inSiteColors(
  settings: BadgeSettings,
  site: SiteColors | null,
): BadgeSettings {
  const { follows, scene, backdrop } = settings;
  if (!site || !follows) return settings;
  return {
    ...settings,
    scene: {
      ...scene,
      ...(follows.strap && { strapColor: site.accent }),
      ...(follows.outline && { outlineColor: site.text }),
    },
    backdrop: follows.backdrop ? { ...backdrop, color: site.surface } : backdrop,
  };
}

/** Whether the small badge shows on a page. */
export function showsTrigger(
  show: BadgeSettings["trigger"]["show"],
  pathname: string,
) {
  return show === "all" || (show === "home" && pathname === "/");
}
