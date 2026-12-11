import type { CSSProperties } from "react";
import { PluginFont } from "@/components/system/plugin-font";
import type { TemplateContext, TemplateModule } from "@/extension";
import { serializeJsonLd } from "@/lib/json-ld";
import { businessPlace } from "@/lib/business-data";
import { sans, sansExtended, serif, serifExtended } from "./fonts";
import { contactLinks, Footer, Header } from "./parts";
import styles from "./scrittoio.module.css";
import { scrittoioOf, external } from "./scrittoio";
import "./host.css";

/** Each location as a schema.org business of the practice's type, with its
 * address, hours, services and professionals. The home page adds its
 * questions. */
function structuredData(context: TemplateContext) {
  const scrittoio = scrittoioOf(context);
  const { priceRange, heroImage } = scrittoio.options;
  const services = scrittoio.store.services;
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
  const people = scrittoio.team.map((person) => ({
    "@type": "Person",
    name: person.name,
    ...(person.role ? { jobTitle: person.role } : {}),
  }));
  return {
    "@context": "https://schema.org",
    "@graph": scrittoio.locations.map((location) =>
      businessPlace(context, location, {
        type: scrittoio.practice.type,
        image: heroImage?.src,
        extra: {
          ...(priceRange ? { priceRange } : {}),
          ...(catalog ? { hasOfferCatalog: catalog } : {}),
          ...(people.length ? { employee: people } : {}),
        },
      }),
    ),
  };
}

const Layout: TemplateModule["Layout"] = ({ children, context, slots }) => {
  const scrittoio = scrittoioOf(context);
  const call = contactLinks(scrittoio).find(
    (link) => !link.href.startsWith("mailto:"),
  );
  const bar = [
    scrittoio.reserveHref && {
      href: scrittoio.reserveHref,
      label: scrittoio.copy.bookShort,
    },
    call &&
      call.href !== scrittoio.reserveHref && {
        href: call.href,
        label: call.short,
      },
  ].filter((item): item is { href: string; label: string } => Boolean(item));
  return (
    <>
      <div
        className={`${sans.variable} ${serif.variable} ${sansExtended.variable} ${serifExtended.variable} ${styles.shell}`}
        data-scrittoio-palette={scrittoio.palette}
        data-bar={bar.length ? "" : undefined}
      >
        <PluginFont
          template="scrittoio"
          family={sans.style.fontFamily}
          heading={serif.style.fontFamily}
        />
        <a href="#content" className={styles.skip}>
          {scrittoio.copy.skipToContent}
        </a>
        {scrittoio.locations.length > 0 && (
          <script
            type="application/ld+json"
            dangerouslySetInnerHTML={{
              __html: serializeJsonLd(structuredData(context)),
            }}
          />
        )}
        {slots.top}
        <Header scrittoio={scrittoio} />
        {children}
        {slots.languages}
        {slots.footer}
        <Footer scrittoio={scrittoio} />
        {bar.length > 0 && (
          <nav
            aria-label={scrittoio.copy.quickContact}
            className={styles.bar}
            data-scrittoio-bar=""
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

/** The night palette's paper (scrittoio.module.css) in both colour schemes;
 * the light palettes keep the author's colour. */
export const browserColors: TemplateModule["browserColors"] = (context) =>
  scrittoioOf(context).options.palette === "night"
    ? { light: "#10161c", dark: "#10161c" }
    : {};
