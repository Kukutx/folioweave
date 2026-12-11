import type { MetadataRoute } from "next";
import { getBlogIndexPosts, getBlogTags } from "@/blog";
import { siteConfig } from "@/config/site";
import { resolvePublishedRoutes } from "@/site/publication-policy.mjs";
import { pluginPageLinks } from "@/site/plugin-page-links.generated";
import { templatePageLinks } from "@/site/template.generated";
import {
  exclusiveRoutes,
  isMultilingual,
  languageAlternates,
  siteLanguages,
} from "@/i18n/site";

/** Built once from the profile, so static hosts can serve it as a file. */
export const dynamic = "force-static";

export default function sitemap(): MetadataRoute.Sitemap {
  // A post changes on its date; a tag page changes with its newest post.
  // Keyed by address, since each language has its own posts and tags.
  const modified = new Map(
    siteLanguages.flatMap((language) => [
      ...getBlogIndexPosts(language).map(
        (post) => [post.href, post.date] as const,
      ),
      ...getBlogTags(language).map(
        (tag) => [tag.href, tag.posts[0].date] as const,
      ),
    ]),
  );
  const blogRoutes = [...getBlogIndexPosts(), ...getBlogTags()].map(
    (item) => item.href,
  );
  return [
    ...resolvePublishedRoutes({
      blogRoutes,
      pluginRoutes: [
        ...pluginPageLinks
          .filter((link) => link.kind === "page")
          .map((page) => page.href),
        ...templatePageLinks.map((page) => page.href),
      ],
    }),
    // Posts and tags only additional languages publish.
    ...exclusiveRoutes,
  ].flatMap((route): MetadataRoute.Sitemap => {
    // Each language that has the page lists it, and names the others.
    const alternates = isMultilingual ? languageAlternates(route) : [];
    const languages =
      alternates.length > 1
        ? {
            alternates: {
              languages: Object.fromEntries(
                alternates.map(({ language, href }) => [
                  language.locale,
                  absolute(href),
                ]),
              ),
            },
          }
        : {};
    return (alternates.length ? alternates : [{ href: route }]).map(
      ({ href }) => ({
        url: absolute(href),
        changeFrequency: route.includes("privacy") ? "yearly" : "monthly",
        priority: route === "/" ? 1 : route.includes("privacy") ? 0.2 : 0.7,
        ...(modified.has(href) ? { lastModified: modified.get(href) } : {}),
        ...languages,
      }),
    );
  });
}

// Tag slugs may be written in any script.
const absolute = (href: string) =>
  `${siteConfig.origin}${href === "/" ? "" : encodeURI(href)}`;
