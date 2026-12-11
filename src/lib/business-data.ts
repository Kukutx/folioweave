import type { StoreView, TemplateContext } from "@/core/contracts";
import { DAYS, SCHEMA_DAYS } from "@/lib/opening-hours/days";
import { mapsUrl } from "@/lib/places";

type Location = StoreView["locations"][number];
export type Faq = NonNullable<StoreView["faqs"]>[number];

/** A site path as a full address; full addresses stay as they are. */
export const absoluteUrl = (origin: string, href: string) =>
  href.startsWith("/") ? `${origin}${href}` : href;

const httpsLinks = (links: readonly { href: string }[] = []) =>
  links.map((link) => link.href).filter((href) => href.startsWith("https://"));

/** The opening hours as schema.org OpeningHoursSpecification entries. */
function openingHours(location: Location) {
  return (location.openingHours ?? []).map((entry) => ({
    "@type": "OpeningHoursSpecification",
    dayOfWeek: DAYS.filter((day) => entry.days.includes(day)).map(
      (day) => SCHEMA_DAYS[DAYS.indexOf(day)],
    ),
    opens: entry.opens,
    closes: entry.closes,
  }));
}

/**
 * One location of the store block as a schema.org local business, the same
 * way in every store template: name, address, hours, phone, email, map,
 * profiles elsewhere and the registered name and VAT number. A template
 * names the schema.org type and adds what only it knows (`extra`), such as
 * a restaurant's cuisine or a lodging's rooms.
 */
export function businessPlace(
  context: TemplateContext,
  location: Location,
  {
    type,
    image,
    extra = {},
  }: { type: string; image?: string; extra?: Record<string, unknown> },
) {
  const { site, store } = context;
  const origin = site.origin;
  const contact = store.contact ?? {};
  const telephone = location.phone ?? contact.phone ?? contact.whatsapp;
  const map = mapsUrl(location);
  const sameAs = [
    ...new Set([...httpsLinks(contact.links), ...httpsLinks(location.links)]),
  ];
  const hours = openingHours(location);
  const legal = store.legal;
  return {
    "@type": type,
    name: location.name,
    ...(location.mapName ? { alternateName: location.mapName } : {}),
    url: origin,
    image: absoluteUrl(
      origin,
      location.image ?? image ?? site.assets.socialPreview,
    ),
    ...(telephone ? { telephone } : {}),
    ...(contact.email ? { email: contact.email } : {}),
    ...(legal?.name ? { legalName: legal.name } : {}),
    ...(legal?.vat ? { vatID: legal.vat } : {}),
    ...extra,
    ...(map ? { hasMap: map } : {}),
    ...(sameAs.length ? { sameAs } : {}),
    ...(hours.length ? { openingHoursSpecification: hours } : {}),
    address: {
      "@type": "PostalAddress",
      ...(location.street ? { streetAddress: location.street } : {}),
      ...(location.postalCode ? { postalCode: location.postalCode } : {}),
      addressLocality: location.city,
      ...(location.region ? { addressRegion: location.region } : {}),
      ...(location.country ? { addressCountry: location.country } : {}),
    },
  };
}

/** Questions and answers as schema.org FAQPage data. Google no longer shows
 * them as rich results, but other search engines and assistants read them. */
export function faqPage(faqs: readonly Faq[]) {
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: faqs.map((item) => ({
      "@type": "Question",
      name: item.question,
      acceptedAnswer: { "@type": "Answer", text: item.answer },
    })),
  };
}
