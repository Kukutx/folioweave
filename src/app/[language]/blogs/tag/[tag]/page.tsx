import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { languageParams } from "@/lib/static-params.mjs";
import { getBlogTag, getBlogTags } from "@/blog";
import { createRouteMetadata } from "@/config/seo";
import {
  languageByPath,
  siteLanguages,
  type SiteLanguage,
} from "@/i18n/site";
import BlogTag from "@/site/template-blog-tag.generated";
import { getTemplateContext } from "@/core/template-context";
import { requireLanguageRoute } from "@/site/route-guard";
import { tagHref } from "@/blog/taxonomy.mjs";
import { format } from "@/i18n/format";
import { blogMessages } from "@/components/blog/messages";

export const dynamicParams = false;

// Each language lists the tags of its own posts.
export function generateStaticParams({
  params,
}: {
  params: { language: string };
}) {
  const language = languageByPath(params.language);
  return languageParams(
    (language ? getBlogTags(language) : []).map((tag) => ({ tag: tag.slug })),
    "tag",
    siteLanguages.some((item) => getBlogTags(item).length > 0),
  );
}

/** A tag written in a non-Latin script may arrive percent-encoded. */
function findTag(segment: string, language: SiteLanguage) {
  try {
    return getBlogTag(decodeURIComponent(segment), language);
  } catch {
    return getBlogTag(segment, language);
  }
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ tag: string }>;
}): Promise<Metadata> {
  const { language, writing, site } = await getTemplateContext();
  const tag = findTag((await params).tag, language);
  if (!tag) return {};
  return createRouteMetadata({
    title: `${tag.label} | ${writing.title} | ${site.identity.name}`,
    description: format(
      blogMessages(language.locale)[
        tag.posts.length === 1 ? "taggedOne" : "taggedMany"
      ],
      { count: tag.posts.length, tag: tag.label },
    ),
    path: tagHref(tag.label),
    language,
  });
}

export default async function BlogTagRoute({
  params,
}: {
  params: Promise<{ tag: string }>;
}) {
  const context = await getTemplateContext();
  const tag = findTag((await params).tag, context.language);
  if (!tag) notFound();
  await requireLanguageRoute(tagHref(tag.label));

  return (
    <BlogTag
      tag={{
        ...tag,
        labels: getBlogTags(context.language).map((item) => item.label),
      }}
      context={context}
    />
  );
}
