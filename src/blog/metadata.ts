import type { Metadata } from "next";
import { alternateLanguages, openGraphLocale } from "@/config/seo";
import { profileFor } from "@/i18n/server";
import {
  defaultLanguage,
  isMultilingual,
  splitPathname,
  type SiteLanguage,
} from "@/i18n/site";
import type { BlogPostSummary } from "./types";

/**
 * An article's metadata. Its `hreflang` links name the same post in the other
 * languages that publish it (a translation shares its file name), and its Open
 * Graph locale is the article's own, which the page's Open Graph block would
 * otherwise drop.
 */
export function createBlogMetadata(
  post: BlogPostSummary,
  language: SiteLanguage = defaultLanguage,
): Metadata {
  const { identity, assets } = profileFor(language).site;
  const title = `${post.title}${post.subtitle ? ` ${post.subtitle}` : ""} | ${identity.name}`;
  const image = post.cover ?? assets.socialPreview;
  const languages = alternateLanguages(splitPathname(post.href).pathname);
  return {
    title,
    description: post.description,
    alternates: { canonical: post.href, ...(languages ? { languages } : {}) },
    openGraph: {
      type: "article",
      url: post.href,
      title,
      description: post.description,
      publishedTime: `${post.date}T00:00:00.000Z`,
      tags: [...post.tags],
      images: [image],
      ...(isMultilingual ? { locale: openGraphLocale(language.locale) } : {}),
    },
    twitter: {
      card: "summary_large_image",
      title,
      description: post.description,
      images: [image],
    },
  };
}
