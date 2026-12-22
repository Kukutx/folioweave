import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { languageParams } from "@/lib/static-params.mjs";
import { getMarkdownBlogPost, getMarkdownBlogPosts } from "@/blog";
import BlogPost from "@/site/template-blog-post.generated";
import ArticlePlugins from "@/site/plugins-article-after.generated";
import { BlogPostingJsonLd } from "@/components/blog/blog-json-ld";
import { pluginContext } from "@/core/plugin-context";
import { getTemplateContext } from "@/core/template-context";
import { requireLanguageRoute } from "@/site/route-guard";
import { createBlogMetadata } from "@/blog/metadata";
import { languageByPath, siteLanguages } from "@/i18n/site";

export const dynamicParams = false;

// Each language lists its own posts.
export function generateStaticParams({
  params,
}: {
  params: { language: string };
}) {
  const language = languageByPath(params.language);
  return languageParams(
    (language ? getMarkdownBlogPosts(language) : []).map((post) => ({
      slug: post.slug,
    })),
    "slug",
    siteLanguages.some((item) => getMarkdownBlogPosts(item).length > 0),
  );
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const { language } = await getTemplateContext();
  const post = getMarkdownBlogPost(slug, language);
  if (!post) return {};

  return createBlogMetadata(post, language);
}

export default async function BlogPostRoute({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const templateContext = await getTemplateContext();
  const post = getMarkdownBlogPost(slug, templateContext.language);
  if (!post) notFound();
  await requireLanguageRoute(`/blogs/${post.slug}`);
  const context = pluginContext(templateContext.language, {
    article: { id: post.id ?? post.slug, title: post.title, href: post.href },
  });
  return (
    <>
      <BlogPostingJsonLd post={post} />
      <BlogPost
        post={post}
        context={templateContext}
        afterArticle={<ArticlePlugins context={context} />}
      />
    </>
  );
}
