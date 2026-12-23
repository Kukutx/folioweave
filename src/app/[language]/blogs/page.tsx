import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getBlogIndexPosts } from "@/blog";
import { createRouteMetadata } from "@/config/seo";
import BlogIndex from "@/site/template-blog-index.generated";
import { getTemplateContext } from "@/core/template-context";
import { requireLanguageRoute } from "@/site/route-guard";

export async function generateMetadata(): Promise<Metadata> {
  const { language, writing, site } = await getTemplateContext();
  // Without posts the address is a missing page, title and all.
  if (!getBlogIndexPosts(language).length) notFound();
  return createRouteMetadata({
    title: `${writing.title} | ${site.identity.name}`,
    description: writing.description,
    path: "/blogs",
    language,
  });
}

export default async function BlogsPage() {
  // A language publishes its blog when it has posts of its own.
  await requireLanguageRoute("/blogs");
  const context = await getTemplateContext();
  const posts = getBlogIndexPosts(context.language);
  if (!posts.length) notFound();
  return <BlogIndex posts={posts} context={context} />;
}
