// Helpers that place the page's wording. They hold no dictionary, so the
// banner and the preferences dialog can use them in the browser.
import type { ConsentCategory } from "@/extension/consent";
import { listOf } from "@/lib/site-language";
import type { ConsentCopy } from "./copy";

export function categoryTitle(text: ConsentCopy, category: ConsentCategory) {
  return text[`${category}Title`];
}

export function categoryText(text: ConsentCopy, category: ConsentCategory) {
  return text[`${category}Text`];
}

/** The banner's sentence with the category names in the site's language. */
export function bannerText(
  text: ConsentCopy,
  categories: readonly ConsentCategory[],
  locale: string,
) {
  const names = categories.map((category) =>
    categoryTitle(text, category).toLocaleLowerCase(locale),
  );
  return text.text.replace("{categories}", listOf(names, locale));
}
