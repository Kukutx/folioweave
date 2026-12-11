import { MarkdownBlogPostPage } from "@/components/blog/markdown-blog-post";
import { BlogBackToTop } from "@/components/blog/blog-back-to-top";
import { blogMessages } from "@/components/blog/messages";
import type { TemplateModule } from "@/core/contracts";

const BlogPost: TemplateModule["BlogPost"] = ({
  post,
  afterArticle,
  context,
}) => (
  <>
    <MarkdownBlogPostPage
      post={post}
      afterArticle={afterArticle}
      context={context}
    />
    <BlogBackToTop label={blogMessages(context.language.locale).backToTop} />
  </>
);
export default BlogPost;
