import { tagHref } from "@/blog/taxonomy.mjs";
import type { StoreView, TemplateContext } from "@/extension";
import { localizeHref } from "@/i18n/site";
import manifest from "./manifest.json";
import { scrittoioCopy, type ScrittoioCopy } from "./copy";

export type Location = StoreView["locations"][number];
export type NavItem = { href: string; label: string };

type Image = { src: string; alt: string };

/**
 * What kind of practice the site presents: its schema.org type, and whether
 * it is a health practice. Italian health practices may inform but not
 * promote (L. 145/2018, art. 1 c. 525), so their pages leave out clients'
 * reviews and ratings unless the author turns them on.
 */
export const PRACTICES = {
  law: { type: "LegalService", health: false },
  notary: { type: "Notary", health: false },
  accounting: { type: "AccountingService", health: false },
  consulting: { type: "LocalBusiness", health: false },
  clinic: { type: "MedicalClinic", health: true },
  physician: { type: "Physician", health: true },
  dentist: { type: "Dentist", health: true },
  physiotherapy: { type: "Physiotherapy", health: true },
  psychology: { type: "MedicalBusiness", health: true },
  veterinary: { type: "VeterinaryCare", health: true },
} as const;
export type Practice = keyof typeof PRACTICES;

export type ScrittoioOptions = {
  servicesPath?: string;
  practice?: Practice;
  palette?: "navy" | "forest" | "night";
  reserveHref?: string;
  reviews?: boolean;
  priceRange?: string;
  heroImage?: Image;
  servicesPreview?: number;
  steps?: { title: string; detail?: string }[];
  labels?: Partial<ScrittoioCopy>;
};

const servicesPage = manifest.pages.find((page) => page.id === "services")!;

/** Plugin actions Scrittoio names in its own words; any other action keeps the
 * title its plugin gives it. */
const ACTION_LABELS: Record<string, keyof ScrittoioCopy> = {
  book: "book",
  "contact-form": "writeToUs",
  cookies: "cookieSettings",
};

// External links open in a new tab; tel:, mailto:, hashes and site paths do not.
export { external } from "@/lib/links";

/** Everything a view needs, read once from the published profile. */
export function scrittoioOf(context: TemplateContext) {
  const options = context.options as ScrittoioOptions;
  const store = context.store;
  const locale = context.language.locale;
  const practice = PRACTICES[options.practice ?? "consulting"];
  // Links to the site's own pages stay in the page's language.
  const local = (href: string) => localizeHref(href, context.language);
  const copy = scrittoioCopy(locale, options.labels);
  const contact = store.contact ?? {};
  const chatBase = contact.whatsapp
    ? `https://wa.me/${contact.whatsapp.slice(1)}`
    : undefined;
  const whatsapp = (message?: string) =>
    chatBase &&
    (message ? `${chatBase}?text=${encodeURIComponent(message)}` : chatBase);
  const phone =
    contact.phone ?? store.locations.find((place) => place.phone)?.phone;
  const displayPhone = (contact.phone && contact.displayPhone) || phone;
  const servicesHref = store.services
    ? local(`/${options.servicesPath || servicesPage.path}`)
    : undefined;
  const actions = context.pluginLinks.filter((link) => link.kind === "action");
  const bookingAction = actions.find((link) => link.path === "book");
  // "Book an appointment": the author's own link, else the booking form, else
  // a chat with the request started, else a call.
  const reserveHref =
    (options.reserveHref && local(options.reserveHref)) ||
    bookingAction?.href ||
    whatsapp(copy.bookMessage) ||
    (phone ? `tel:${phone}` : undefined);
  const showReviews = options.reviews ?? !practice.health;

  const team = store.team ?? [];
  const blogHref = local("/blogs");
  const nav: NavItem[] = [
    ...(servicesHref ? [{ href: servicesHref, label: copy.navServices }] : []),
    ...(team.length ? [{ href: local("/#team"), label: copy.navTeam }] : []),
    ...(store.locations.length
      ? [{ href: local("/#stores"), label: copy.navVisit }]
      : []),
    { href: local("/#contact"), label: copy.navContact },
    ...(context.capabilities.writing
      ? [{ href: blogHref, label: copy.navWriting }]
      : []),
  ];

  return {
    copy,
    locale,
    name: context.site.identity.name,
    role: context.site.identity.role,
    palette: options.palette ?? "navy",
    practice,
    options,
    store,
    locations: store.locations,
    primary:
      store.locations.find((place) => place.primary) ?? store.locations[0],
    timeZone: context.site.location.timeZone,
    whatsapp,
    phone,
    displayPhone,
    email: contact.email,
    pec: store.legal?.pec,
    links: contact.links ?? [],
    home: local("/"),
    blogHref,
    /** A topic's page in the page's language. */
    topicHref: (label: string) => local(tagHref(label)),
    servicesHref,
    servicesPreview: options.servicesPreview ?? 4,
    steps: options.steps ?? [],
    team,
    faqs: store.faqs ?? [],
    reviews: showReviews ? (store.reviews ?? []) : [],
    ratings: showReviews ? (store.ratings ?? []) : [],
    reserveHref,
    /** Footer links to what the enabled plugins open, in the site's words. */
    actions: actions.map((link) => ({
      href: link.href,
      label: ACTION_LABELS[link.path]
        ? copy[ACTION_LABELS[link.path]]
        : link.title,
    })),
    nav,
  };
}

export type Scrittoio = ReturnType<typeof scrittoioOf>;

/** A person's initials, for the portrait a team member without a photo
 * gets; titles such as Avv. or Dott.ssa are left out. */
export const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter((word) => word && !word.includes("."))
    .slice(0, 2)
    .map((word) => word[0]!.toLocaleUpperCase())
    .join("");

type Segment = TemplateContext["introduction"]["summary"][number];

/** Rich hero text as plain words: brands keep their names, icons are dropped. */
export function plainText(segments: readonly Segment[]) {
  return segments
    .map((segment) => ("text" in segment ? segment.text : segment.brand.name))
    .join("")
    .trim();
}
