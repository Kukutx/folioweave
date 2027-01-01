import type { CSSProperties } from "react";
import type { TemplateContext, TemplateModule } from "@/extension";
import { PluginFont } from "@/components/system/plugin-font";
import { serializeJsonLd } from "@/lib/json-ld";
import styles from "./bottega.module.css";
import { sans, sansExtended, serif, serifExtended } from "./fonts";
import { absoluteUrl, businessPlace } from "@/lib/business-data";
import { HomeFooter, SubFooter } from "./parts";
import { external, shopOf } from "./shop";
import "./host.css";

const https = (links: readonly { href: string }[] = []) =>
  links.map((link) => link.href).filter((href) => href.startsWith("https://"));

/** The shop and each location as schema.org data, as the original publishes it. */
function structuredData(context: TemplateContext) {
  const { site, store } = context;
  const origin = site.origin;
  const contact = store.contact ?? {};
  // Every language the site is published in, the same on each of its pages.
  const names = new Intl.DisplayNames(["en"], { type: "language" });
  const languages = [
    ...new Set(
      context.languages.flatMap(({ locale }) => {
        try {
          return names.of(new Intl.Locale(locale).language) ?? [];
        } catch {
          return [];
        }
      }),
    ),
  ];
  const sameAs = https(contact.links);
  const telephone = contact.phone ?? contact.whatsapp;
  return {
    "@context": "https://schema.org",
    "@type": "Organization",
    name: site.identity.name,
    url: origin,
    logo: absoluteUrl(origin, site.assets.icon),
    ...(store.legal?.name ? { legalName: store.legal.name } : {}),
    ...(store.legal?.vat ? { vatID: store.legal.vat } : {}),
    ...(sameAs.length ? { sameAs } : {}),
    ...(telephone || contact.email
      ? {
          contactPoint: {
            "@type": "ContactPoint",
            ...(telephone ? { telephone } : {}),
            ...(contact.email ? { email: contact.email } : {}),
            contactType: "customer service",
            ...(languages.length ? { availableLanguage: languages } : {}),
          },
        }
      : {}),
    subOrganization: store.locations.map((location) =>
      businessPlace(context, location, { type: "LocalBusiness" }),
    ),
  };
}

const Layout: TemplateModule["Layout"] = ({ children, context, slots }) => {
  const shop = shopOf(context);
  const whatsapp = shop.whatsapp();
  const bar = [
    whatsapp && { href: whatsapp, label: shop.copy.whatsapp },
    shop.phone && { href: `tel:${shop.phone}`, label: shop.copy.call },
  ].filter((item): item is { href: string; label: string } => Boolean(item));
  return (
    <>
      <div
        className={`${sans.variable} ${serif.variable} ${sansExtended.variable} ${serifExtended.variable} ${styles.shell}`}
        data-bar={bar.length ? "" : undefined}
      >
        <PluginFont template="bottega" family={sans.style.fontFamily} />
        <a href="#content" className={styles.skip}>
          {shop.copy.skipToContent}
        </a>
        {context.store.locations.length > 0 && (
          <script
            type="application/ld+json"
            dangerouslySetInnerHTML={{
              __html: serializeJsonLd(structuredData(context)),
            }}
          />
        )}
        {slots.top}
        {children}
        {slots.languages}
        {slots.footer}
        {/* The stylesheet keeps the one that belongs to the page; the 404
            page has neither. */}
        <HomeFooter context={context} />
        <SubFooter context={context} />
        {bar.length > 0 && (
          <nav
            aria-label={shop.copy.quickContact}
            className={styles.bar}
            data-bottega-bar=""
            style={{ "--bar-columns": bar.length } as CSSProperties}
          >
            {bar.map((item) => (
              <a
                key={item.href}
                href={item.href}
                {...external(item.href)}
                className={styles.barLink}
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
