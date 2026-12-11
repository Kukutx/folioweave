import type { CSSProperties } from "react";
import { PluginFont } from "@/components/system/plugin-font";
import type { TemplateContext, TemplateModule } from "@/core/contracts";
import { serializeJsonLd } from "@/lib/json-ld";
import { businessPlace } from "@/lib/business-data";
import { sans, sansExtended, serif, serifExtended } from "./fonts";
import { contactLinks, Footer, Header } from "./parts";
import styles from "./atelier.module.css";
import { atelierOf, external } from "./atelier";
import "./host.css";

/** Each location as a schema.org business of the chosen type, with its
 * address, hours and services. The home page adds its questions. */
function structuredData(context: TemplateContext) {
  const atelier = atelierOf(context);
  const { businessType, priceRange, heroImage } = atelier.options;
  const services = atelier.store.services;
  const catalog = services && {
    "@type": "OfferCatalog",
    name: services.title,
    itemListElement: services.groups.map((group) => ({
      "@type": "OfferCatalog",
      name: group.name,
      itemListElement: group.items.map((item) => ({
        "@type": "Offer",
        itemOffered: { "@type": "Service", name: item.name },
      })),
    })),
  };
  return {
    "@context": "https://schema.org",
    "@graph": atelier.locations.map((location) =>
      businessPlace(context, location, {
        type: businessType ?? "HealthAndBeautyBusiness",
        image: heroImage?.src,
        extra: {
          ...(priceRange ? { priceRange } : {}),
          ...(catalog ? { hasOfferCatalog: catalog } : {}),
        },
      }),
    ),
  };
}

const Layout: TemplateModule["Layout"] = ({ children, context, slots }) => {
  const atelier = atelierOf(context);
  const call = contactLinks(atelier).find(
    (link) => !link.href.startsWith("mailto:"),
  );
  const bar = [
    atelier.reserveHref && {
      href: atelier.reserveHref,
      label: atelier.copy.bookShort,
    },
    call &&
      call.href !== atelier.reserveHref && {
        href: call.href,
        label: call.short,
      },
  ].filter((item): item is { href: string; label: string } => Boolean(item));
  return (
    <>
      <div
        className={`${sans.variable} ${serif.variable} ${sansExtended.variable} ${serifExtended.variable} ${styles.shell}`}
        data-atelier-palette={atelier.palette}
        data-bar={bar.length ? "" : undefined}
      >
        <PluginFont
          template="atelier"
          family={sans.style.fontFamily}
          heading={serif.style.fontFamily}
        />
        <a href="#content" className={styles.skip}>
          {atelier.copy.skipToContent}
        </a>
        {atelier.locations.length > 0 && (
          <script
            type="application/ld+json"
            dangerouslySetInnerHTML={{
              __html: serializeJsonLd(structuredData(context)),
            }}
          />
        )}
        {slots.top}
        <Header atelier={atelier} />
        {children}
        {slots.languages}
        {slots.footer}
        <Footer atelier={atelier} />
        {bar.length > 0 && (
          <nav
            aria-label={atelier.copy.quickContact}
            className={styles.bar}
            data-atelier-bar=""
            style={{ "--bar-columns": bar.length } as CSSProperties}
          >
            {bar.map((item, index) => (
              <a
                key={item.href}
                href={item.href}
                {...external(item.href)}
                className={styles.barLink}
                data-primary={index === 0 ? "" : undefined}
              >
                {item.label}
              </a>
            ))}
          </nav>
        )}
      </div>
      {slots.floating}
    </>
  );
};
export default Layout;

/** The ink palette's paper (atelier.module.css) in both colour schemes; the
 * light palettes keep the author's colour. */
export const browserColors: TemplateModule["browserColors"] = (context) =>
  atelierOf(context).options.palette === "ink"
    ? { light: "#121110", dark: "#121110" }
    : {};
