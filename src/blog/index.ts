import "server-only";
import { resolvePublishedRoutes } from "@/site/publication-policy.mjs";
import {
  defaultLanguage,
  isDefaultLanguage,
  localizeHref,
  type SiteLanguage,
} from "@/i18n/site";
import { markdownPosts, translatedPosts } from "./posts.generated";
import { buildTagIndex } from "./taxonomy.mjs";
import { customBlogPosts } from "./custom-posts.generated";
import type { BlogPostSummary, CustomBlogPost, MarkdownBlogPost } from "./types";

/**
 * A language's posts: the default language's from `content/blogs/`, another
 * language's from `content/blogs/<locale>/`, with addresses in that language.
 * Every getter below takes the page's language and defaults to the default
 * language.
 */
export function getMarkdownBlogPosts(
  language: SiteLanguage = defaultLanguage,
): MarkdownBlogPost[] {
  return isDefaultLanguage(language)
    ? markdownPosts
    : (translatedPosts[language.locale] ?? []);
}

export function getMarkdownBlogPost(
  slug: string,
  language: SiteLanguage = defaultLanguage,
): MarkdownBlogPost | undefined {
  return getMarkdownBlogPosts(language).find((post) => post.slug === slug);
}

/**
 * The content build already writes only published custom posts. Filtering by
 * the route registry here as well keeps an unregistered page out when the
 * generated index and the registry disagree, as in the QA profile sandbox,
 * without importing the Markdown build pipeline into every blog route.
 */
function getPublishedCustomBlogPosts(
  language: SiteLanguage = defaultLanguage,
): CustomBlogPost[] {
  // Registered articles are hand-written pages in the default language.
  if (!isDefaultLanguage(language)) return [];
  const routes = new Set(resolvePublishedRoutes());
  // Typed here because a profile without custom posts generates an empty list.
  const posts: CustomBlogPost[] = customBlogPosts;
  return posts.filter((post) => routes.has(post.href));
}

export function getCustomBlogPost(slug: string): CustomBlogPost | undefined {
  return getPublishedCustomBlogPosts().find((post) => post.slug === slug);
}

export function getBlogIndexPosts(
  language: SiteLanguage = defaultLanguage,
): BlogPostSummary[] {
  return [
    ...getMarkdownBlogPosts(language),
    ...getPublishedCustomBlogPosts(language),
  ].sort((a, b) => b.date.localeCompare(a.date));
}

/**
 * The posts a page in a language lists and links to: the language's own, or
 * the default language's while it has none of its own, just as its links to
 * the blog fall back to the default language's.
 */
export function getListedBlogPosts(
  language: SiteLanguage = defaultLanguage,
): BlogPostSummary[] {
  const own = getBlogIndexPosts(language);
  return own.length || isDefaultLanguage(language) ? own : getBlogIndexPosts();
}

/**
 * Tags of a language's published posts, each with its posts, newest first,
 * and its page's address in that language.
 */
export function getBlogTags(language: SiteLanguage = defaultLanguage) {
  return buildTagIndex(getBlogIndexPosts(language)).map((tag) => ({
    ...tag,
    href: localizeHref(tag.href, language),
  }));
}

export function getBlogTag(
  slug: string,
  language: SiteLanguage = defaultLanguage,
) {
  return getBlogTags(language).find((tag) => tag.slug === slug);
}

export { formatBlogDate } from "./format";
export type {
  BlogHeading,
  BlogPostSummary,
  CustomBlogPost,
  MarkdownBlogPost,
} from "./types";
