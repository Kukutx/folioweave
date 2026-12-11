import { notFound } from "next/navigation";
import { getBlogIndexPosts } from "@/blog";
import { blogMetadata } from "@/config/seo";
import BlogIndex from "@/portfolio/template-blog-index.generated";
import { getTemplateContext } from "@/core/template-context";
import { requireLanguageRoute } from "@/portfolio/route-guard";
export const metadata = blogMetadata;
export default async function BlogsPage() {
  // Articles are written in the default language.
  await requireLanguageRoute("/blogs");
  const posts = getBlogIndexPosts();
  if (!posts.length) notFound();
  return <BlogIndex posts={posts} context={await getTemplateContext()} />;
}
