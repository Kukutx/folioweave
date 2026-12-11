import type { StoreView } from "@/core/contracts";
import { siteLanguage, type SiteLanguage } from "@/lib/site-language";

/** A client's words from the store block. */
export type Review = NonNullable<StoreView["reviews"]>[number];
/** A review site's overall rating, as it was on the day it was read. */
export type Rating = NonNullable<StoreView["ratings"]>[number];

const COPY: Record<
  SiteLanguage,
  {
    reviews: (count: number) => string;
    asOf: (date: string) => string;
    read: (source: string) => string;
    stars: (count: number) => string;
  }
> = {
  it: {
    reviews: (count) => (count === 1 ? "1 recensione" : `${count} recensioni`),
    asOf: (date) => `aggiornato al ${date}`,
    read: (source) => `Leggi le recensioni su ${source}`,
    stars: (count) => (count === 1 ? "1 stella su 5" : `${count} stelle su 5`),
  },
  en: {
    reviews: (count) => (count === 1 ? "1 review" : `${count} reviews`),
    asOf: (date) => `as of ${date}`,
    read: (source) => `Read the reviews on ${source}`,
    stars: (count) =>
      count === 1 ? "1 star out of 5" : `${count} stars out of 5`,
  },
  zh: {
    reviews: (count) => `${count} 条评价`,
    asOf: (date) => `截至 ${date}`,
    read: (source) => `在 ${source} 上查看评价`,
    stars: (count) => `${count} 星（满分 5 星）`,
  },
};

/** A YYYY-MM-DD day in the page's language; the day is the same everywhere. */
function day(date: string, locale: string, month: "short" | "long") {
  const [year, monthIndex, dayOfMonth] = date.split("-").map(Number);
  return new Intl.DateTimeFormat(locale, {
    day: month === "short" ? "numeric" : undefined,
    month,
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(year!, monthIndex! - 1, dayOfMonth)));
}

/** A rating as a page shows it: the score on its own scale, how many
 * reviews it counts, the day it was read and a link to the reviews. */
export function ratingParts(rating: Rating, locale: string) {
  const copy = COPY[siteLanguage(locale)];
  const number = new Intl.NumberFormat(locale, { maximumFractionDigits: 1 });
  return {
    source: rating.source,
    score: `${number.format(rating.value)}/${number.format(rating.best ?? 5)}`,
    count: rating.count ? copy.reviews(rating.count) : undefined,
    // The day stays on one line: "1 dic 2026", never "1 / dic 2026".
    asOf: copy.asOf(day(rating.asOf, locale, "short").replace(/ /g, "\u00a0")),
    link: rating.href
      ? { href: rating.href, label: copy.read(rating.source) }
      : undefined,
  };
}

/** A review's stars as characters, with words for screen readers. */
export function reviewStars(rating: number, locale: string) {
  return {
    text: "★".repeat(rating) + "☆".repeat(5 - rating),
    label: COPY[siteLanguage(locale)].stars(rating),
  };
}

/** Who wrote a review, where and when: "Giulia R. · Google · marzo 2026". */
export function reviewByline(review: Review, locale: string) {
  return [
    review.author,
    review.source,
    review.date && day(review.date, locale, "long"),
  ].filter((part): part is string => Boolean(part));
}
